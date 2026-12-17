package dev.deal.embedding

import android.content.Context
import androidx.javascriptengine.JavaScriptSandbox
import org.json.JSONObject
import org.json.JSONArray
import dev.deal.embedding.capabilities.*
import java.io.File
import java.util.UUID

internal data class RuntimeConfig(val sourceName: String, var contracts: List<CapabilityContract>, val storageName: String, val generationAssets: String = "generation", val retainState: Boolean = false, val execution: ExecutionLimits = ExecutionLimits(), val target: String, val clockIntervalMs: Long = 1_000, val clockToleranceMs: Long = 2_000, val questions: QuestionProvider? = null, val generationHeapBytes: Long = 192L * 1024 * 1024) {
}
internal data class ExperienceSource(val deal: String, val ui: String)
internal data class SavedWorkspace(val id: String, val title: String, val origin: WorkspaceOrigin, val attempts: Int, val target: String?)

/** A saved pair admitted for restore: the source bytes beside the original request they were consumed for. */
internal class RestoredSource(val source: ExperienceSource, val request: FrozenRequest?) {
    var provenance: SavedProvenance? = null
    var composition: String? = null
    var metadata: String? = null
    var coverage: String? = null
    var admission: String? = null
}

/** Issued metadata only; suppressed preparation isolates are discarded before retention. */
internal class PreparedWorkspace(val token:String, val id:String, val title:String, val session:String, val candidate:CheckedCandidate, val trace:String, var persisted:Boolean=false)
internal class LiveWorkspace internal constructor(val id: String, val title: String, internal val session: UiSession, internal val output: File, internal val source: ExperienceSource, val origin: WorkspaceOrigin, var attempts: Int, val frozen: FrozenRequest? = null)

/** One prepared accepted-source replacement for a live Session: the checked replacement pair, the
 * authoritative record copied from the replaced store, and the artifact the compiled refinement checked.
 * Only a commit mounts it and disposes the replaced store; an abort reclaims its staging only. */
internal class PreparedRefinement(val token:String, val id:String, val session:String, val source:ExperienceSource, val output:File, val record:String, val metadata:String, val checks:Int, var committed:Boolean=false, val coverage:String?=null, val admission:String?=null)

/** The compiled refinement's own verdict: a prepared replacement to commit, or the refusal's located
 * diagnostics with the candidate checks the route performed, which the caller counts as attempts. */
internal class RefinementPreparation(val prepared:PreparedRefinement?, val verdict:JSONObject)

/**
 * Serialized by embedding mechanisms. Owns compilation, atomic mounting, live workspaces and the shared engine.
 * Several workspaces stay mounted at once; each keeps its own isolate and its own capability session.
 */
internal class ExperienceRuntime(private val context: Context, private val capabilities: CapabilityHost, private val config: RuntimeConfig) : AutoCloseable {
    private var engine: JavaScriptSandbox? = null
    private val workspaces = linkedMapOf<String, LiveWorkspace>()
    private val storage = ExperienceStorage(context, config.storageName)
    internal fun sandbox(): JavaScriptSandbox = engine ?: SandboxEngine.acquire(context).also { engine = it }
    private fun <T> guarded(live: Boolean = true, operation: () -> T): T = try { operation() } catch (error: Exception) {
        if (generateSequence<Throwable>(error) { it.cause }.any { it is androidx.javascriptengine.SandboxDeadException || it is androidx.javascriptengine.MemoryLimitExceededException || (live && (it is java.util.concurrent.TimeoutException || it is androidx.javascriptengine.IsolateTerminatedException || it is ClosedSandboxProgram)) }) {
            val sandboxDead = generateSequence<Throwable>(error) { it.cause }.any { it is androidx.javascriptengine.SandboxDeadException || it is androidx.javascriptengine.MemoryLimitExceededException }
            val active=engine;engine=null
            runCatching{active?.let { SandboxEngine.release(it, dead = sandboxDead) }}.onFailure{error.addSuppressed(it)}
            runCatching{close()}.onFailure{error.addSuppressed(it)}
        }
        throw error
    }

    /** Check saved or host-supplied source without inference; activation remains a separate decision. */
    /** The Experience origin is a Session fact compiled admission reads; it is never inferred from source. */
    private fun originName(origin: WorkspaceOrigin): String = when (origin) { WorkspaceOrigin.AI_SOURCE -> "generated"; WorkspaceOrigin.CATALOGUE -> "catalogue"; WorkspaceOrigin.SAVED_SOURCE -> "supplied" }
    private var pendingRestore: RestoredSource? = null
    /** Provenance is trusted host metadata, never an assertion from application source. */
    fun check(source: ExperienceSource, origin: WorkspaceOrigin = WorkspaceOrigin.SAVED_SOURCE, attempts: Int = 0, request: FrozenRequest? = null): CheckedCandidate = guarded(live = false) {
        val log = EmbeddingLog(context, config.execution)
        val identity = UUID.randomUUID().toString()
        log.event("route", "saved", candidate = identity)
        val revision = catalogRevision(config)
        val restored = pendingRestore?.takeIf { it.source.deal == source.deal && it.source.ui == source.ui }
        if (restored != null) pendingRestore = null
        val output = log.operation("check", candidate = identity) { child -> CandidateChecks(context,config,sandbox(),child).use { it.check(source, restored?.metadata ?: "") } }
        CheckedCandidate(context,source, output, revision, attempts, log, identity, origin, request, savedIdentity(output, contractsIdentity(config.contracts)), restored?.provenance, restored?.composition, restored?.metadata ?: compositionMetadata(output), restored?.coverage, restored?.admission)
    }
    /**
     * The shipped build's own identity, immutable per build: the compiler imports exactly one pack, so the
     * pack versions and digests it records for a pair are the shipped pack's. The contract identity is
     * read per restore, because accepted contracts change without a new build.
     */
    private val shippedPackIdentity: Pair<String, String> by lazy {
        val text = context.assets.open("embedding/platform.dealui-pack").bufferedReader().use { it.readText() }
        val pack = deal.ui.UiParser.parsePack(java.nio.file.Path.of("/embedding/platform.dealui-pack"), text)
        pack.version() to pack.digest()
    }
    private fun shippedIdentity(): SavedIdentity = shippedPackIdentity.let { (version, digest) ->
        SavedIdentity(version, digest, listOf(version), listOf(digest), contractsIdentity(config.contracts))
    }
    /**
     * Restore a saved Experience: the recorded compiler, pack and contract identity is compared with the
     * shipped build before the saved bytes are decoded, compiled or mounted. A mismatch is reported and
     * nothing is compiled, mounted, rewritten or migrated; the record and its source stay as they are.
     */
    internal fun restoreSaved(id: String): RestoredSource {
        val record = storage.record(id) ?: throw ProtocolFailure("INCOMPATIBLE_SOURCE",
            "Saved source is incompatible: the record carries no compiler, pack and contract identity")
        record.incompatibility(shippedIdentity())?.let { reason ->
            throw ProtocolFailure("INCOMPATIBLE_SOURCE", "Saved source is incompatible: $reason")
        }
        val source = storage.source(id) ?: throw ProtocolFailure("INVALID_HANDLE", "Saved source missing")
        val restored = RestoredSource(source, record.request?.frozen())
        // An incompatible text edit invalidates the composition projection, not the original
        // requirements: stale composition metadata is ignored while provenance remains authoritative.
        val currentDigest = sourceDigest(source.deal,source.ui)
        restored.provenance = record.provenance
        restored.composition = restoredComposition(record,currentDigest)
        restored.metadata = restoredMetadata(record,currentDigest)
        restored.coverage = record.coverage
        restored.admission = record.admission
        pendingRestore = restored
        return restored
    }
    fun savedWorkspaces(): List<SavedWorkspace> = storage.savedWorkspaces()
    fun forgetWorkspace(id: String) { closeWorkspace(id); storage.forgetWorkspace(id); ExperienceScopedStorage.forget(context, config.storageName, id); EmbeddingLog(context, config.execution).event("storage", "deleted", workspace = id) }
    private val prepared = mutableMapOf<String,PreparedWorkspace>()
    internal fun prepareWorkspace(id:String,title:String,candidate:CheckedCandidate,session:String):PreparedWorkspace = guarded(live = false) {
        check(!candidate.consumed && candidate.revision == catalogRevision(config)) { "Capability catalog changed; regenerate" }
        val restored=if(config.retainState)storage.state(id,candidate.source)else null
        CandidateChecks(context,config,sandbox(),candidate.log.bind(id,session)).use{it.prepare(candidate.source,candidate.output,restored)}
        // The preparation isolate is gone. Activation initializes independently.
        PreparedWorkspace(UUID.randomUUID().toString(),id,title,session,candidate,candidate.log.bind(id,session).run).also{prepared[it.token]=it}
    }
    internal fun persistPrepared(token:String) {
        val store=prepared[token] ?: throw ProtocolFailure("INVALID_HANDLE","Unknown prepared store")
        val candidate=store.candidate
        val record = SavedRecord(candidate.frozen?.let(SavedRequest::of), candidate.compiled)
        record.provenance = candidate.provenance
        record.composition = candidate.composition
        record.metadata = candidate.metadata
        record.coverage = candidate.coverage
        record.admission = candidate.admission
        if (record.composition != null || record.metadata != null) record.compositionSource = sourceDigest(candidate.source.deal,candidate.source.ui)
        storage.saveWorkspace(store.id,store.title,candidate.source,candidate.origin,candidate.attempts,config.target, record)
        store.persisted=true
    }
    internal fun activatePrepared(token:String):Pair<LiveWorkspace,JSONObject> {
        val store=prepared[token] ?: throw ProtocolFailure("INVALID_HANDLE","Unknown prepared store")
        check(store.persisted){"Prepared store has not been persisted"}
        check(!workspaces.containsKey(store.id)){"Workspace already active"}
        val candidate=store.candidate
        val live=LiveWorkspace(store.id,store.title,UiSession(context,capabilities,sandbox(),config,candidate.log.bind(store.id,store.session),candidate.identity,store.id,originName(candidate.origin),candidate.frozen),candidate.output,candidate.source,candidate.origin,candidate.attempts,candidate.frozen)
        val snapshot=try {
            val restored=if(config.retainState)storage.state(store.id,candidate.source)else null
            live.session.mount(candidate.output,restored)
        }catch(error:Throwable){runCatching{live.session.close()}.onFailure(error::addSuppressed);throw error}
        candidate.consumed=true
        workspaces[store.id]=live
        prepared.remove(token)
        return live to snapshot
    }
    internal fun abortPrepared(token:String) {
        prepared.remove(token)
    }
    private val refinements = mutableMapOf<String,PreparedRefinement>()
    /** The compiled state roles of a live pair: its declaring class and per-field resolved types. */
    private fun stateRoles(live:LiveWorkspace):String = DealSessionBindings.stateRoles(context,config,sandbox(),live.output)
    /**
     * Prepare an accepted-source replacement for a live Session without mounting it (docs/spec-v0.9.md#source-edits).
     * The replaced store's latest authoritative record and both pairs'
     * compiled state roles are the compiled refinement's inputs, so the copy, the compatibility rejection,
     * the revision-bound atomic edit and the check of the replacement view all run in compiled DEAL over a
     * suppressed store. A refusal returns its diagnostics and leaves the live store, its source and its
     * data exactly as they were; nothing is mounted or disposed, and only the refused attempt's count is
     * recorded against the Experience.
     */
    /** Whether every authoritative field identity and exact type the old pair declared still exists. */
    private fun schemaCompatible(before:String,after:String):Boolean {
        val prior=runCatching{JSONArray(before)}.getOrNull() ?: return false
        val next=runCatching{JSONArray(after)}.getOrNull() ?: return false
        for(i in 0 until prior.length()) {
            val field=prior.getJSONObject(i); var found=false
            for(j in 0 until next.length()) {
                val candidate=next.getJSONObject(j)
                if(candidate.optString("owner")==field.optString("owner") && candidate.optString("name")==field.optString("name") && candidate.optString("type")==field.optString("type") && candidate.optString("role")==field.optString("role") && candidate.optString("key")==field.optString("key")) { found=true }
            }
            if(!found) return false
        }
        return true
    }
    internal fun refinePrepare(id:String,session:String,source:ExperienceSource):RefinementPreparation = guarded(live = false) {
        val live=workspaces[id] ?: throw ProtocolFailure("INVALID_HANDLE","No live Session to refine")
        // The Session trace is issued once for the Session identity and survives a refinement, so the
        // replacement's events correlate with the evidence of the Session they replace the store of.
        val log=EmbeddingLog.traced(context,live.session.logTrace(),config.execution).bind(id,session)
        // A store that issues no authoritative record has nothing to copy, so the refinement is refused
        // instead of mounting a replacement over invented state.
        val record=live.session.authoritativeRecord() ?: throw ProtocolFailure("PERSISTENCE_ROLES","The live store issues no authoritative state roles")
        val previous=storage.record(id)
        val before=stateRoles(live)
        // The replacement source is staged once to read the roles the copy compares. A source the
        // compiler refuses is the candidate check the compiled route would have performed first: the
        // route would have counted that one check and refused, so the refusal carries the compiler's own
        // located diagnostics and that check instead of escaping as a compiler failure the mechanism
        // never answered.
        val staging=try {
            log.operation("refine",operation="refine",target=config.target){child->
                ExperienceCompiler(context,config,child).compile(source.deal,source.ui,config.target,"",true)
            }
        } catch (rejected: CandidateRejected) {
            return@guarded refusedRefinement(live,log,rejected.diagnostics,1)
        }
        try {
            // The replacement's own compiled roles are read from a suppressed staging compile: they are
            // the types the copy compares, never a field table a caller supplies.
            val after=DealSessionBindings.stateRoles(context,config,sandbox(),staging)
            // An incompatible text edit invalidates the composition projection, never the persisted
            // requirements: the old composition metadata is offered only while every retained field
            // identity and exact type still agrees with the replacement.
            val metadataForCheck=if(previous?.metadata!=null && schemaCompatible(before,after)) previous?.metadata!! else ""
            val outcome=ExperienceGenerator(context,config,sandbox(),capabilities).refine(config.target,live.source,source,metadataForCheck,before,after,record,log,previous?.provenance?.provenance ?: "",previous?.coverage ?: "")
            // A refused check is still a check, and the mechanism's reply is the declared Refinement in
            // full: a refusal names the pair the Experience still runs, never the replacement it refused,
            // so the compiled controller counts the check and raises the located reason without a
            // transport failure.
            if(!outcome.accepted) return@guarded refusedRefinement(live,log,outcome.diagnostics,outcome.checks)
            val checkedSource=outcome.source ?: throw ProtocolFailure("REFINEMENT_REFUSED","The compiled refinement issued no replacement source")
            val checkedOutput=outcome.output ?: throw ProtocolFailure("REFINEMENT_REFUSED","The compiled refinement issued no checked artifact")
            // The compiled copy is what mounts: the replaced store's record is only the policy's input.
            val prepared=PreparedRefinement(UUID.randomUUID().toString(),id,session,checkedSource,checkedOutput,outcome.record,outcome.metadata ?: metadataForCheck,outcome.checks,false,outcome.coverage,outcome.admission)
            refinements[prepared.token]=prepared
            return@guarded RefinementPreparation(prepared,JSONObject().put("accepted",true).put("diagnostics","").put("checks",outcome.checks).put("deal",checkedSource.deal).put("dealui",checkedSource.ui))
        } finally {
            // The staging compile is evidence of the replacement's state roles only: the checked artifact
            // is a different candidate, so the tree is reclaimed on every exit, accepted or refused.
            runCatching{StagingReclamation.remove(context,staging.parentFile)}.onFailure{error->
                log.event("session","failed",candidate=id,workspace=id,code="CLEANUP_FAILED",detail=error.message ?: error.javaClass.simpleName)
            }
        }
    }
    /**
     * The compiled refinement's refusal as the mechanism's declaration expects it: the located reason and
     * the candidate checks the route performed, naming the pair the Experience still runs. A refused check
     * is still a check, so it counts against this Experience's attempts - the count the caller keeps and
     * the count this workspace reports never diverge - while the live store, its source and its data stay
     * exactly as they were.
     */
    private fun refusedRefinement(live:LiveWorkspace,log:EmbeddingLog,diagnostics:String,checks:Int):RefinementPreparation {
        live.attempts = live.attempts + checks
        // The count is Experience metadata, not store data: the saved record keeps the same source, request
        // and compiled identity and takes the new count in one commit. The record beside the pair is written
        // at first run for every host, so the refused check is counted for every host too - retention
        // decides the state blob, never whether the Experience's own attempt count is recorded. A failed
        // write is reported and never turns the refusal into a different verdict.
        val saved=storage.record(live.id)
        if(saved!=null) runCatching{storage.saveWorkspace(live.id,live.title,live.source,live.origin,live.attempts,config.target,saved)}.onFailure{error->
            log.event("storage","failed",candidate=live.id,workspace=live.id,code="ATTEMPTS_FAILED",detail=error.message ?: error.javaClass.simpleName)
        }
        return RefinementPreparation(null,JSONObject().put("accepted",false).put("diagnostics",diagnostics).put("checks",checks).put("deal",live.source.deal).put("dealui",live.source.ui))
    }
    /**
     * The replacement becomes this Session's store, source and display together. The replacement is
     * mounted with the copied authoritative record the compiled refinement checked, the live workspace
     * takes its place, and only then is the replaced store disposed - its calls and completions are
     * invalidated by the close and no external work is replayed. Physical cleanup that still fails is
     * recorded, never a reason to keep the replaced store displayed.
     */
    internal fun refineCommit(token:String):JSONObject {
        val prepared=refinements.remove(token) ?: throw ProtocolFailure("INVALID_HANDLE","Unknown prepared refinement")
        val live=workspaces[prepared.id] ?: throw ProtocolFailure("INVALID_HANDLE","No live Session to refine")
        check(!prepared.committed){"Prepared refinement already committed"}
        val log=EmbeddingLog.traced(context,live.session.logTrace(),config.execution).bind(prepared.id,prepared.session)
        val replacement=UiSession(context,capabilities,sandbox(),config,log,prepared.id,prepared.id,originName(live.origin),live.frozen)
        val snapshot=try {
            replacement.mount(prepared.output,null,prepared.record)
        }catch(error:Throwable){
            // The replacement never became a store, so the live Session, its source and its data stay; the
            // unactivated staging is reclaimed and the failure is the refinement's own.
            runCatching{replacement.close()}.onFailure(error::addSuppressed)
            runCatching{StagingReclamation.remove(context,prepared.output.parentFile)}.onFailure(error::addSuppressed)
            throw error
        }
        // The Experience's attempts counts this candidate check, accepted or not, and the accepted pair and
        // the state it names are committed together before the live workspace is replaced. The saved record
        // is the Experience's accepted pair for every host - it is written at first run whatever the host
        // retains - so the replacement is committed for every host too and stays the pair a close plus run or
        // a cold reopen starts; retention decides only the state blob beside it. A failed write leaves the
        // Session, its source and its saved data exactly as they were.
        val attempts=live.attempts+prepared.checks
        try {
            // The saved record keeps the original request, requirements, evidence, answers and provenance
            // independently of the composition projection, and commits the replacement source, coverage
            // and state together. Only an unchanged source preserves the old composition record.
            val previous=storage.record(prepared.id)
            val unchanged=prepared.source.deal==live.source.deal && prepared.source.ui==live.source.ui
            val nextRecord=SavedRecord(previous?.request,shippedIdentity())
            nextRecord.provenance=previous?.provenance
            nextRecord.composition=if(unchanged)previous?.composition else null
            nextRecord.metadata=prepared.metadata.takeIf{it.isNotBlank()} ?: if(unchanged)previous?.metadata else null
            nextRecord.coverage=prepared.coverage ?: if(unchanged)previous?.coverage else null
            nextRecord.admission=prepared.admission ?: if(unchanged)previous?.admission else null
            if (nextRecord.composition != null || nextRecord.metadata != null) nextRecord.compositionSource = sourceDigest(prepared.source.deal,prepared.source.ui)
            val state=if(config.retainState) replacement.persistedState() else null
            storage.saveWorkspace(prepared.id,live.title,prepared.source,live.origin,attempts,config.target,nextRecord,state)
            if(state===null)retainedStates.remove(prepared.id) else retainedStates[prepared.id]=state
        }catch(error:Throwable){
            // The replacement never became this Session: the live Session, its source and its data stay
            // and the unactivated replacement is reclaimed.
            runCatching{replacement.close()}.onFailure(error::addSuppressed)
            runCatching{StagingReclamation.remove(context,prepared.output.parentFile)}.onFailure(error::addSuppressed)
            throw error
        }
        val refined=LiveWorkspace(prepared.id,live.title,replacement,prepared.output,prepared.source,live.origin,attempts,live.frozen)
        prepared.committed=true
        workspaces[prepared.id]=refined
        var cleanup:Throwable?=null
        try{live.session.close()}catch(error:Throwable){cleanup=error}
        try{StagingReclamation.remove(context,live.output.parentFile)}catch(error:Throwable){if(cleanup==null)cleanup=error else cleanup!!.addSuppressed(error)}
        cleanup?.let{error->log.event("session","failed",candidate=prepared.id,workspace=prepared.id,code="CLEANUP_FAILED",detail=error.message ?: error.javaClass.simpleName)}
        log.event("session","refined",candidate=prepared.id,workspace=prepared.id)
        return snapshot
    }
    /** Discard an uncommitted replacement store: the live Session, its source and its data stay. */
    internal fun refineAbort(token:String) {
        val prepared=refinements.remove(token) ?: return
        if(!prepared.committed)runCatching{StagingReclamation.remove(context,prepared.output.parentFile)}
    }
    /** Native host acknowledges publication separately from runtime snapshot production. */
    internal fun frameVisibility(id:String,visible:Boolean){workspaces[id]?.session?.frameVisibility(visible)}
    fun published(id: String, version: Int) {
        val live = workspaces[id] ?: return
        live.session.published(version)
    }
    fun workspace(id: String): LiveWorkspace? = workspaces[id]
    private fun checkpoint(live: LiveWorkspace) {
        if (config.retainState) live.session.persistedState()?.let { state ->
            if (retainedStates[live.id] != state) { storage.saveState(live.id,live.source,state); retainedStates[live.id] = state }
        }
    }
    private val retainedStates = mutableMapOf<String,String>()
    fun dispatch(id: String, slot: Int, payload: String?) { val live = workspaces[id] ?: error("Closed session"); live.session.dispatch(slot, payload); checkpoint(live) }
    fun advance(id: String): JSONObject? = try { workspaces[id]?.let { live -> live.session.advance().also { checkpoint(live) } } } catch(error:Exception) {
        val dead=generateSequence<Throwable>(error){it.cause}.any{it is androidx.javascriptengine.SandboxDeadException}
        if(dead){
            val active=engine;engine=null
            runCatching{active?.let{SandboxEngine.release(it,dead=true)}}.onFailure{error.addSuppressed(it)}
            runCatching{close()}.onFailure{error.addSuppressed(it)}
        }else runCatching{closeWorkspace(id)}.onFailure{error.addSuppressed(it)}
        throw error
    }
    fun closeWorkspace(id: String) {
        val live = workspaces.remove(id) ?: return
        EmbeddingLog(context, config.execution).event("session", "closed", workspace = id)
        var failure:Throwable?=null
        try{checkpoint(live)}catch(error:Throwable){failure=error}
        retainedStates.remove(id)
        try{live.session.close()}catch(error:Throwable){if(failure==null)failure=error else failure.addSuppressed(error)}
        try{StagingReclamation.remove(context,live.output.parentFile)}catch(error:Throwable){if(failure==null)failure=error else failure.addSuppressed(error)}
        failure?.let{throw it}
    }

    override fun close() {
        var failure:Throwable?=null
        prepared.keys.toList().forEach { try{abortPrepared(it)}catch(error:Throwable){if(failure==null)failure=error else failure!!.addSuppressed(error)} }
        workspaces.values.toList().forEach { try{closeWorkspace(it.id)}catch(error:Throwable){if(failure==null)failure=error else failure!!.addSuppressed(error)} }
        val active=engine;engine=null
        try{active?.let{SandboxEngine.release(it)}}catch(error:Throwable){if(failure==null)failure=error else failure!!.addSuppressed(error)}
        failure?.let{throw it}
    }
}

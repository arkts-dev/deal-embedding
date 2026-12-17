package dev.deal.embedding

import android.content.Context
import dev.deal.embedding.capabilities.*
import org.json.*
import java.io.File
import java.util.UUID

/** Android bootstrap for the protocol. No generated experience receives this authority surface. */
class Embedding internal constructor(private val context: Context, internal val registry: CapabilityRegistry, private val model: ModelClient, bootstrap: RuntimeConfig) {
    companion object {
        fun open(context: Context, config: EmbeddingConfig, capabilities: List<NativeCapabilities> = emptyList(), trustProvider: (Int) -> Boolean = { false }): ApplicationProtocol {
            val application = context.applicationContext
            val registry = CapabilityRegistry(application, CapabilityDiscovery(application,trustProvider,config.execution),capabilities,config.execution,config.authority)
            val model = config.inference?.let { provider -> object : ModelClient {
                override fun complete(request: InferenceRequest, cancellation: GenerationCancellation, log: EmbeddingLog) =
                    provider.complete(request,cancellation)
            } } ?: GatewayModelClient(config.generation)
            var mechanisms: Embedding? = null
            try {
                require(config.generationHeapBytes in 1..(Int.MAX_VALUE.toLong() - 1)){ "Generation heap must be a positive finite isolate heap " }
                val owner = Embedding(application,registry,model,RuntimeConfig("experience",emptyList(),config.storageName,
                    retainState=config.retainState,execution=config.execution,target=config.hostTarget,
                    clockIntervalMs=config.clockIntervalMs,clockToleranceMs=config.clockToleranceMs,questions=config.questions,generationHeapBytes=config.generationHeapBytes))
                mechanisms = owner
                return ApplicationProtocol(application,owner,config.discovery,config.updateWaits)
            } catch (error: Throwable) {
                runCatching { mechanisms?.shutdown() ?: registry.close() }.onFailure(error::addSuppressed)
                throw error
            }
        }
    }
    internal val executionLimits get() = config.execution
    internal val presentationTarget get() = config.target
    private val config=bootstrap.copy(contracts=bootstrap.contracts.map{CapabilityContract.parse(it.json().toString())})
    private data class RequestState(val title:String,val intent:String,val context:GenerationContext,val contracts:List<CapabilityContract>,val cancellation:GenerationCancellation,val log:EmbeddingLog,var used:Boolean=false)
    private val contexts=mutableMapOf<String,Pair<WireType,String>>()
    private val requests=mutableMapOf<String,RequestState>()
    private val experiences=mutableMapOf<String,Experience>()
    private val candidates=mutableMapOf<String,CheckedCandidate>()
    private val sessions=mutableMapOf<String,String>()
    private val runtime=ExperienceRuntime(context,registry,config)
    private var stopped=false
    private data class Delivery(var snapshot:UiSnapshot, val cursors:UpdateCursor=UpdateCursor(), var revision:Long=0, var failure:Throwable?=null, val waiters:MutableList<Pair<Long,java.util.concurrent.CompletableFuture<SessionUpdate>>> = mutableListOf()) {
        val cursor get()=cursors.issue(revision)
    }
    private val deliveries=mutableMapOf<String,Delivery>()
    private val driver=java.util.concurrent.Executors.newSingleThreadScheduledExecutor()
    init { StagingReclamation.retry(context);driver.scheduleWithFixedDelay({synchronized(this){if(!stopped)for((key,workspace) in sessions.toMap())try{
        val snapshot=UiSnapshot.parse(runtime.advance(workspace) ?: error("Closed session"));val d=deliveries.getValue(key)
        if(snapshot.json().toString()!=d.snapshot.json().toString()) {d.snapshot=snapshot;d.revision++;deliver(d)}
    }catch(error:Throwable){deliveries[key]?.let{d->d.failure=error;d.revision++;d.snapshot=UiSnapshot(d.snapshot.tree,d.snapshot.version,error.message ?: "Session failed");deliver(d)};sessions.remove(key)}}},10,10,java.util.concurrent.TimeUnit.MILLISECONDS) }
    private fun deliver(d:Delivery){val update=SessionUpdate(UiSnapshot.parse(d.snapshot.json()),d.cursor);val ready=d.waiters.filter{it.first<d.revision};d.waiters.removeAll(ready.toSet());ready.forEach{it.second.complete(update)}}
    @Synchronized internal fun nextAsync(session:Session,cursor:String):java.util.concurrent.CompletableFuture<SessionUpdate> {
        val d=deliveries[session.id] ?: throw ProtocolFailure("INVALID_HANDLE","Unissued or closed session")
        val revision=if(cursor.isEmpty())-1L else d.cursors.revision(cursor,d.revision)
        val result=java.util.concurrent.CompletableFuture<SessionUpdate>()
        if(revision<d.revision)result.complete(SessionUpdate(UiSnapshot.parse(d.snapshot.json()),d.cursor))else if(d.failure!=null)result.completeExceptionally(ProtocolFailure("SESSION_FAILED",d.snapshot.fault))else {
            d.waiters.add(revision to result)
            result.whenComplete{_,_->synchronized(this){d.waiters.removeAll{it.second===result}}}
        }
        return result
    }
    fun next(session:Session,cursor:String):SessionUpdate=try{nextAsync(session,cursor).get()}catch(e:java.util.concurrent.ExecutionException){throw e.cause!!}
    private fun endDelivery(key:String){deliveries.remove(key)?.let{d->val waits=d.waiters.toList();d.waiters.clear();waits.forEach{it.second.completeExceptionally(ProtocolFailure("CLOSED","Session closed"))}}}
    private fun id()=UUID.randomUUID().toString()
    @Synchronized fun contextSchema(context:GenerationContext)=WireType.parse((contexts[context.id] ?: error("Invalid context")).first.json())
    @Synchronized fun contextJson(context:GenerationContext)=(contexts[context.id] ?: error("Invalid context")).second
    /** The context mechanism validated and normalized this pair; store the issued data without a second validator. */
    @Synchronized private fun storeContext(schema:WireType,json:String):GenerationContext = GenerationContext(id()).also{contexts[it.id]=schema to json}
    @Synchronized fun request(title:String,intent:String,context:GenerationContext):GenerationRequest {
        check(!stopped);require(title.isNotBlank()&&intent.isNotBlank());contextJson(context)
        return GenerationRequest(id()).also{requests[it.id]=RequestState(title,intent,context,config.contracts.map{CapabilityContract.parse(it.json().toString())},GenerationCancellation(),EmbeddingLog(this.context,executionLimits))}
    }
    /** Controller-to-mechanism admission preserves the controller's frozen catalogue and trace. */
    @Synchronized internal fun protocolRequest(title:String,intent:String,schema:WireType,json:String,contracts:JSONArray,trace:String):GenerationRequest {
        val facts=storeContext(schema,json);val request=request(title,intent,facts)
        val state=requests.getValue(request.id)
        requests[request.id]=state.copy(contracts=(0 until contracts.length()).map{CapabilityContract.parse(contracts.getJSONObject(it).toString())},log=EmbeddingLog.traced(context,trace,executionLimits))
        return request
    }
    fun generate(request:GenerationRequest):Experience {
        val state=synchronized(this){val s=requests[request.id] ?: error("Invalid request");check(!s.used&&!stopped);s.used=true;s}
        state.cancellation.check()
        val frozen=config.copy(contracts=state.contracts)
        val engine=synchronized(this){check(!stopped);runtime.sandbox()}
        val contextBytes=contextJson(state.context);val schema=contextSchema(state.context).json()
        val candidate=ExperienceGenerator(context,frozen,engine,registry).generate(state.intent,contextBytes,model,state.cancellation,{},state.log,state.context.id,schema,FrozenRequest(state.title,state.intent,contextBytes,schema.toString()))
        try { return synchronized(this){state.cancellation.check();check(!stopped);issue(state.title,candidate)} }catch(e:Throwable){runCatching{candidate.close()}.onFailure{e.addSuppressed(it)};throw e}
    }
    @Synchronized fun cancel(request:GenerationRequest){(requests[request.id] ?: error("Invalid request")).cancellation.cancel()}
    @Synchronized private fun issue(title:String,candidate:CheckedCandidate):Experience {
        val experience=Experience(candidate.identity,title,when(candidate.origin){WorkspaceOrigin.CATALOGUE->"catalogue";WorkspaceOrigin.AI_SOURCE->"generated";else->"supplied"},candidate.attempts)
        experiences[experience.id]=experience;candidates[experience.id]=candidate;return experience
    }
    @Synchronized fun load(title:String,source:Source):Experience {check(!stopped);require(title.isNotBlank());return issue(title,runtime.check(ExperienceSource(source.deal,source.dealui)))}
    @Synchronized private fun trusted(experience:Experience)=experiences[experience.id] ?: error("Invalid experience")
    @Synchronized fun source(experience:Experience):Source {
        trusted(experience);val source=candidates[experience.id]?.source ?: runtime.workspace(experience.id)?.source ?: ExperienceStorage(context,config.storageName).source(experience.id) ?: error("Source unavailable")
        return Source(source.deal,source.ui)
    }
    @Synchronized fun release(experience:Experience){
        if(!experiences.containsKey(experience.id))return // Idempotent deferred reclamation only; public handles remain checked in DEAL.
        trusted(experience);check(sessions.values.none{it==experience.id})
        candidates[experience.id]?.close();candidates.remove(experience.id)
        if(runtime.savedWorkspaces().none{it.id==experience.id})experiences.remove(experience.id)
    }
    private val preparedStarts=mutableMapOf<String,Pair<String,String>>()
    /** The one validator for a prepared token: it names a registered Experience and its Session. */
    @Synchronized private fun preparedStart(token:String):Pair<String,String> {
        val owner=preparedStarts[token] ?: throw ProtocolFailure("INVALID_HANDLE","Unknown prepared start")
        if(!experiences.containsKey(owner.first))throw ProtocolFailure("INVALID_HANDLE","Prepared store for a deleted Experience")
        return owner
    }
    @Synchronized internal fun prepareStart(experience:Experience,session:String):JSONObject {
        check(!stopped);val e=trusted(experience)
        check(!sessions.containsKey(session)){"Session token already active"}
        val candidate=candidates[e.id] ?: run {
            val saved=runtime.savedWorkspaces().firstOrNull{it.id==e.id} ?: throw ProtocolFailure("INVALID_HANDLE","Saved Experience missing")
            if(saved.target != config.target)throw ProtocolFailure("ADMISSION_TARGET","Saved target is missing or differs from host configuration")
            // The recorded identity is compared, and the original request restored, before the saved
            // bytes are decided on: an incompatible pair is reported without being compiled or mounted.
            val restored=runtime.restoreSaved(e.id)
            runtime.check(restored.source,saved.origin,saved.attempts,restored.request).also{candidates[e.id]=it}
        }
        val store=runtime.prepareWorkspace(e.id,e.title,candidate,session)
        preparedStarts[store.token]=e.id to session
        return JSONObject().put("id",store.token).put("session",session).put("trace",store.trace)
    }
    @Synchronized internal fun persistStart(token:String) { preparedStart(token);runtime.persistPrepared(token) }
    @Synchronized internal fun activateStart(token:String) {
        val (experience,session)=preparedStart(token)
        val mounted=runtime.activatePrepared(token)
        deliveries[session]=Delivery(UiSnapshot.parse(mounted.second));sessions[session]=experience
        candidates.remove(experience);preparedStarts.remove(token)
    }
    @Synchronized internal fun abortStart(token:String) { runtime.abortPrepared(token);preparedStarts.remove(token) }
    /**
     * The accepted-source replacement of a live Session (docs/spec-v0.9.md#source-edits).
     * The compiled controller admits it on the serialized Session lane; this mechanism supplies the live
     * store's authoritative record and both pairs' compiled state roles, runs the compiled refinement and
     * mounts only what it accepted. On success the replacement's source, store and display replace the
     * replaced ones together and the replaced store is disposed; a refusal leaves the Session, its source
     * and its data exactly as they were.
     */
    @Synchronized internal fun refine(experience:Experience,deal:String,dealui:String):JSONObject {
        check(!stopped);val e=trusted(experience)
        val session=sessions.entries.firstOrNull{it.value==e.id}?.key ?: throw ProtocolFailure("INVALID_HANDLE","Experience has no live Session")
        val preparation=runtime.refinePrepare(e.id,session,ExperienceSource(deal,dealui))
        // A refused check returns its count with its located reason: the compiled controller counts it as
        // an attempt and then raises the refusal, so the host never sees a source the refinement refused.
        val prepared=preparation.prepared ?: return preparation.verdict
        val snapshot=try { runtime.refineCommit(prepared.token) } catch(error:Throwable){ runtime.refineAbort(prepared.token);throw error }
        // Display: the replacement's first tree is published to this same Session identity, so subscribers
        // swap to the refined store without a new Session, a new Experience or a replayed effect.
        deliveries[session]?.let{delivery->delivery.snapshot=UiSnapshot.parse(snapshot);delivery.revision++;deliver(delivery)}
        // Both verdicts are the declared Refinement in full: the accepted branch names the checked
        // replacement pair the Session now runs, and a refusal returned above names the pair it retained.
        return preparation.verdict
    }
    @Synchronized fun experience(session:Session):Experience=experiences[sessions[session.id] ?: error("Invalid session")] ?: error("Invalid experience")
    @Synchronized fun dispatch(session:Session,actionSlot:Int,payload:String?){runtime.dispatch(experience(session).id,actionSlot,payload)}
    @Synchronized internal fun frameVisibility(session:Session,visible:Boolean){runtime.frameVisibility(experience(session).id,visible)}
    @Synchronized fun published(session:Session,version:Int){runtime.published(experience(session).id,version)}
    @Synchronized fun close(session:Session){
        if(deliveries[session.id]?.failure!=null){StagingReclamation.retry(context);endDelivery(session.id);return}
        val e=experience(session);runtime.closeWorkspace(e.id);StagingReclamation.retry(context)
        sessions.remove(session.id);endDelivery(session.id)
    }
    @Synchronized fun saved():List<Experience> = runtime.savedWorkspaces().map{saved -> experiences.getOrPut(saved.id){Experience(saved.id,saved.title,when(saved.origin){WorkspaceOrigin.CATALOGUE->"catalogue";WorkspaceOrigin.AI_SOURCE->"generated";else->"supplied"},saved.attempts)} }
    @Synchronized fun forget(experience:Experience){trusted(experience);preparedStarts.entries.removeAll{it.value.first==experience.id};sessions.entries.filter{it.value==experience.id}.map{it.key}.forEach{close(Session(it))};candidates[experience.id]?.close();candidates.remove(experience.id);runtime.forgetWorkspace(experience.id);experiences.remove(experience.id)}
    @Synchronized fun refresh():List<CapabilityContract>{check(!stopped);return registry.refresh().map{CapabilityContract.parse(it.json().toString())}.also{config.contracts=it.map{c->CapabilityContract.parse(c.json().toString())}}}
    /** The host's own decision about one mutation of one exact target and validated argument snapshot.
     * An approval dispatches that call once; a denial is final for it; an approval taken under a grant
     * epoch that has since changed is stale. Never a provider invocation and never a grant. */
    @Synchronized fun confirm(module:String,function:String,argumentsJson:String,status:String){check(!stopped);registry.confirm(module,function,argumentsJson,status)}
    @Synchronized fun liveSessions():List<Session> {sessions.entries.removeAll{runtime.workspace(it.value)==null};return sessions.keys.map{Session(it)}}    @Synchronized fun requestTrace(request:GenerationRequest)=(requests[request.id] ?: error("Invalid request")).log.run
    @Synchronized fun sessionTrace(session:Session):String {val e=experience(session);return runtime.workspace(e.id)!!.session.logTrace()}
    private val observation by lazy{Observation(context)}
    internal fun controlFailure(operation:String,error:Throwable){EmbeddingLog(context,executionLimits).event("control","failed",operation=operation,code="CONTROL_FAILED")}
    fun events(trace:String,cursor:String,limit:Int)=observation.events(trace,cursor,limit)
    fun artifact(id:String)=observation.artifact(id)
    fun health()=observation.health()
    fun capture(enabled:Boolean)=EmbeddingLog.capture(context,enabled)
    fun capturesContent():Boolean=runCatching{context.getSharedPreferences("embedding-logging",0).getBoolean("content",false)}.getOrDefault(false)
    fun clearObservation(){EmbeddingLog.clear(context);EmbeddingLog.flush(context);observation.clear()}
    @Synchronized fun shutdown(){
        stopped=true;driver.shutdownNow();deliveries.keys.toList().forEach(::endDelivery)
        requests.values.forEach{it.cancellation.cancel()}
        var failure:Throwable?=null
        fun attempt(block:()->Unit){try{block()}catch(error:Throwable){if(failure==null)failure=error else failure!!.addSuppressed(error)}}
        for((id,candidate) in candidates.toMap())attempt{candidate.close();candidates.remove(id)}
        attempt{runtime.close()};attempt{registry.close()};attempt{StagingReclamation.retry(context)}
        contexts.clear();requests.clear();sessions.clear()
        if(failure==null)experiences.clear()
        failure?.let{throw it}
    }
}

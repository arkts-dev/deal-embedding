package dev.deal.embedding

import android.content.Context
import androidx.javascriptengine.*
import dev.deal.embedding.FrozenRequest
import org.json.*
import java.io.File
import java.security.MessageDigest
import java.util.UUID

/** Host-facing facts, never inferred from generated source or its title. */
enum class WorkspaceOrigin { AI_SOURCE, CATALOGUE, SAVED_SOURCE }
class GenerationRejected(val attempts: Int, val reason: Reason, val diagnostics: String) : IllegalStateException("Generation rejected ($reason, attempts=$attempts): ${diagnostics.take(4000)}") {
    enum class Reason { NOT_BUILT }
}
/** The compiler's issued composition metadata from an admitted pair's manifest, when it carries one. */
internal fun compositionMetadata(output: File): String? {
    val manifest = runCatching { JSONObject(File(output, "admission.json").readText()) }.getOrNull() ?: return null
    if (!manifest.has("composition") || manifest.isNull("composition")) return null
    val value = manifest.opt("composition")
    return when (value) {
        is JSONObject -> value.takeIf { it.length() > 0 }?.toString()
        is String -> value.takeIf { it.isNotBlank() && it.trim() != "{}" }
        else -> null
    }
}

internal class CheckedCandidate internal constructor(private val context:Context, internal val source: ExperienceSource, internal val output: File, internal val revision: String, val attempts: Int, internal val log: EmbeddingLog, internal val identity: String = UUID.randomUUID().toString(), val origin: WorkspaceOrigin = WorkspaceOrigin.SAVED_SOURCE, internal val frozen: FrozenRequest? = null, internal val compiled: SavedIdentity, internal var provenance: SavedProvenance? = null, internal var composition: String? = null, internal var metadata: String? = null, internal var coverage: String? = null, internal var admission: String? = null) : AutoCloseable {
    internal var consumed = false
    override fun close() { if (!consumed) StagingReclamation.remove(context,output.parentFile) }
}
internal fun canonicalCatalog(config: RuntimeConfig): String = canonicalJson(JSONArray(config.contracts.map { it.json() }))
internal fun catalogRevision(config: RuntimeConfig): String = MessageDigest.getInstance("SHA-256").digest(canonicalCatalog(config).toByteArray()).joinToString("") { "%02x".format(it) }

/** Transport/compiler mechanisms for the sole compiled DEAL generation entry. No retries or composition policy. */
internal class ExperienceGenerator(private val context: Context, private val config: RuntimeConfig, private val engine: JavaScriptSandbox, private val capabilityHost: dev.deal.embedding.capabilities.CapabilityHost) {
    /** Stage and generation use the same host contracts; report which packaged asset is absent. */
    private fun contract(asset: String): String {
        val bytes=try{context.assets.open(asset).bufferedReader().use{it.readText()}}
        catch(error:java.io.IOException){throw ProtocolFailure("UNPACKAGED_GENERATION_ASSET","$asset: ${error.message}").also{it.initCause(error)}}
        check(bytes.isNotBlank()){"Empty packaged generation asset: $asset"}
        return bytes
    }
    fun generate(intent: String, disclosedContext: String, model: ModelClient, cancellation: GenerationCancellation, progress: (String) -> Unit, log: EmbeddingLog = EmbeddingLog(context, config.execution), contextId: String = UUID.randomUUID().toString(), contextSchema: JSONObject = WireType("record").json(), request: FrozenRequest? = null): CheckedCandidate {
        require(intent.isNotBlank())
        val revision=catalogRevision(config)
        val checked=CandidateChecks(context,config,engine,log)
        val syntaxModules=linkedMapOf<String,String>()
        for ((module,asset) in mapOf("embedding/graphics" to "protocol/graphics.d.deal", "embedding/day" to "protocol/day.d.deal", "embedding/probe" to "protocol/probe.d.deal", "embedding/session" to "generation/session.d.deal", "embedding/policy" to "distribution/embedding/policy.deal", "host/storage" to "distribution/ui/host/storage.d.deal")) {
            syntaxModules[module + (if (module == "embedding/policy") ".deal" else ".d.deal")]=contract(asset)
        }
        for (contract in config.contracts) syntaxModules["${contract.module}.d.deal"]=dev.deal.embedding.capabilities.CapabilityBindings.declaration(contract)
        val syntax=FragmentMechanisms.Session(syntaxModules)
        // The checked generation entry loads its compiled modules in one isolate. This host-chosen
        // ceiling is separate from per-Session and checking budgets; evaluation, input, transfer and
        // timeout bounds below remain enforced for every generation call.
        val program=SandboxProgram(engine,512*1024,config.execution.copy(heapBytes=config.generationHeapBytes))
        var failure:Throwable?=null; var accepted:CheckedCandidate?=null
        fun deliver(request:JSONObject,value:Any)=program.evaluate("dealCapabilities.deliver(${JSONArray().put(JSONObject().put("id",request.getInt("id")).put("ok",true).put("value",value))})")
        fun reject(request:JSONObject,code:String,message:String)=program.evaluate("dealCapabilities.deliver(${JSONArray().put(JSONObject().put("id",request.getInt("id")).put("ok",false).put("error",JSONObject().put("code",code).put("message",message)))})")
        try {
            // Request details are built only for a content capture: the full context and catalogue are large
            // and a default run keeps only the event record, not a duplicate of its payload.
            log.event("request","started",detail=if(log.capturesContent)JSONObject().put("intent",intent).put("context",disclosedContext).put("catalog",canonicalCatalog(config)).toString() else "")
            val input=JSONObject().put("intent",intent).put("target",config.target).put("context",JSONObject().put("id",contextId)).put("capabilities",JSONArray(config.contracts.map{it.json()}))
                .put("clockIntervalMs",config.clockIntervalMs).put("clockToleranceMs",config.clockToleranceMs)
            val configure="protocolContexts[${JSONObject.quote(contextId)}]={value:${JSONObject.quote(disclosedContext)},schema:$contextSchema};"
            val bundle=log.stage("generation-bundle"){SandboxBundle.build(context,listOf("generation-contracts.js","protocol-contracts.js","protocol-host.js","generation-session.js"),configure,"runGeneration(factories, $input)",assetRoot=config.generationAssets)}
            log.stage("generation-initialize"){program.evaluate(bundle)}
            while(true){
                cancellation.check()
                val snapshot=JSONObject(program.evaluateString("generationSnapshot()"))
                if(snapshot.getBoolean("done")){
                    snapshot.optJSONObject("error")?.let{throw ProtocolFailure(it.getString("code"),it.getString("message"))}
                    val result=snapshot.getJSONObject("result"); val id=result.getString("candidateId")
                    cancellation.check()
                    if(id.isEmpty())throw GenerationRejected(result.getInt("attempts"),GenerationRejected.Reason.NOT_BUILT,result.getString("diagnostics"))
                    val candidate=checked.take(id)
                    log.event("request","completed",candidate=id)
                    val requirements = optionalArrayText(result,"requirements")
                    val evidence = optionalObjectText(result,"evidence")
                    val answers = optionalArrayText(result,"answers")
                    val provenance = optionalObjectText(result,"provenance")
                    val stored = SavedProvenance(requirements,evidence,answers,provenance)
                    val composed = optionalStringText(result,"composition")
                    val coverage = optionalObjectText(result,"coverage")
                    val admission = optionalObjectText(result,"admission")
                    return CheckedCandidate(context,candidate.first,candidate.second,revision,result.getInt("attempts"),log,id,WorkspaceOrigin.AI_SOURCE,request,savedIdentity(candidate.second, contractsIdentity(config.contracts)),stored.takeUnless{stored.isEmpty()},composed,compositionMetadata(candidate.second),coverage,admission).also{accepted=it}
                }
                val requests=JSONArray(program.evaluateString("dealCapabilities.take()"))
                for(i in 0 until requests.length()){
                    cancellation.check()
                    val request=requests.getJSONObject(i);val args=request.getJSONArray("args");val function=request.getString("function")
                    val value:Any=when(request.getString("module")){
                        "embedding/construction-identity"->{check(function=="issue");UUID.randomUUID().toString()}
                        "embedding/inference"->{
                            check(function=="dispatch");val raw=args.getJSONObject(0)
                            val inference=InferenceRequest(raw.getString("input"),raw.getString("previous"),raw.getString("diagnostics"),raw.getString("operation"),raw.getString("stage"),raw.getInt("ask"),raw.getInt("maxTokens"),raw.getBoolean("thinking"),raw.getString("questions"))
                            progress("Constructing tool · ${inference.stage}")
                            val response=log.operation("inference",operation=inference.operation,target=inference.stage,detail=if(log.capturesContent)raw.toString() else ""){child->model.dispatch(inference,cancellation,child)}
                            JSONObject().put("content",response.content).put("finish",response.finish).put("refusal",response.refusal)
                        }
                        "embedding/fragment-syntax"->{
                            // The mechanism evidences who a failure is attributable to. Only a diagnostic it
                            // reports about the supplied fragment source is source repair feedback; a fault of
                            // the mechanism, the compiler context it was given or the transport keeps its own
                            // classification and never reaches the writer as a diagnostic to repair.
                            try{syntax.invoke(function,args.getString(0))}
                            catch(error:FragmentSyntax.Diagnostic){reject(request,"FRAGMENT_SYNTAX",error.message ?: "Invalid fragment syntax");continue}
                            catch(error:deal.ui.UiDiagnostic){reject(request,"FRAGMENT_SYNTAX",error.message ?: "Invalid fragment view syntax");continue}
                            catch(error:RuntimeException){reject(request,"FRAGMENT_FAULT",error.message ?: error.javaClass.simpleName);continue}
                        }
                        "embedding/lookup"->{
                            // One mechanism call carries an issued batch; the host performs the concurrent
                            // lookups and returns each raw reply with its provider finish and refusal. Stage,
                            // budget, reasoning, admission and any retained reply stay in compiled DEAL.
                            check(function=="find");val batch=args.getJSONObject(0);val needs=batch.getJSONArray("needs");val results=JSONArray()
                            val stage=batch.getString("stage");val maxTokens=batch.getInt("maxTokens");val thinking=batch.getBoolean("thinking")
                            val pool=java.util.concurrent.Executors.newFixedThreadPool(minOf(needs.length().coerceAtLeast(1),4))
                            try{
                                val futures=(0 until needs.length()).map{index->val item=needs.getJSONObject(index);pool.submit(java.util.concurrent.Callable{
                                    val inference=InferenceRequest(item.getString("input"),"","",batch.getString("operation"),stage,batch.getInt("asks")+index,maxTokens,thinking,"")
                                    cancellation.check();progress("Looking up missing behavior")
                                    val detail=if(log.capturesContent)JSONObject(item.toString()).put("stage",stage).put("ask",inference.ask).put("maxTokens",maxTokens).put("thinking",thinking).put("diagnostics","").toString() else ""
                                    try{
                                        val reply=log.operation("inference",operation=inference.operation,target=inference.stage,detail=detail){child->model.dispatch(inference,cancellation,child)}
                                        JSONObject().put("need",item.getString("id")).put("content",reply.content).put("finish",reply.finish).put("refusal",reply.refusal)
                                    }catch(error:Exception){
                                        // A lookup that cannot be answered is data for the writer, not a failed
                                        // request: the reason travels as the need's unavailable result and the
                                        // operation stays recorded in the log with its outcome. Cancellation
                                        // still ends the whole batch.
                                        if(error is java.util.concurrent.CancellationException)throw error
                                        cancellation.check()
                                        val reason=error.message ?: error.javaClass.simpleName
                                        log.event("lookup","unavailable",operation=inference.operation,target=inference.stage,detail=JSONObject().put("need",item.getString("id")).put("code",if(error is ProtocolFailure)error.code else error.javaClass.simpleName).put("message",reason).toString())
                                        JSONObject().put("need",item.getString("id")).put("content","").put("finish","").put("refusal","").put("unavailable",reason)
                                    }
                                })}
                                // A failed lookup keeps its own classification: a worker's cancellation is the
                                // generation's cancellation, never an execution failure of the batch.
                                for(future in futures){
                                    cancellation.check()
                                    try{results.put(future.get())}
                                    catch(error:java.util.concurrent.ExecutionException){val cause=error.cause;if(cause is java.util.concurrent.CancellationException)throw cause;throw (cause ?: error)}
                                }
                            }finally{pool.shutdownNow()}
                            JSONObject().put("results",results).toString()
                        }
                        "embedding/questions"->{
                            check(function=="ask")
                            // The application's adapter answers; without one the compiled policy resolves
                            // the issued default. Admission and the answered replan stay compiled.
                            val answer=config.questions?.ask(args.getString(0),args.getString(1)) ?: QuestionAnswer(null,null,false)
                            JSONObject().put("optionId",answer.optionId ?: JSONObject.NULL).put("text",answer.text ?: JSONObject.NULL).put("cancelled",answer.cancelled)
                        }
                        "embedding/policy-data"->when(function){
                            "catalogJson"->args.getJSONArray(0).toString()
                            "capabilityDeclarations"->{val modules=args.getJSONArray(0);dev.deal.embedding.capabilities.CapabilityBindings.declarations((0 until modules.length()).map{index->CapabilityContract.parse(modules.getJSONObject(index).toString())})}
                            "sha256"->MessageDigest.getInstance("SHA-256").digest(args.getString(0).toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it)}
                            else->error("Unissued generation data mechanism: $function")
                        }
                        "embedding/checker"->{
                            when(function) {
                                "discard"->{checked.discard(args.getString(0));JSONObject.NULL}
                                "finish"->{checked.finish(args.getString(0));JSONObject.NULL}
                                "step"->checked.step(args.getString(0),args.getString(1),args.getInt(2),args.getString(3))
                                "compile"->{
                                    progress("Checking constructed source")
                                    checked.compile(ExperienceSource(args.getString(0),args.getString(1)),args.getString(2),args.getBoolean(3),if(args.length()>4)args.getString(4) else "")
                                }
                                else->error("Unissued checking mechanism")
                            }
                        }
                        else->error("Unissued generation mechanism: ${request.getString("module")}/$function")
                    }
                    cancellation.check();deliver(request,value)
                }
                if(requests.length()==0)Thread.sleep(10)
            }
        }catch(error:Throwable){failure=error;throw error}
        finally{
            var cleanup:Throwable?=null
            fun clean(block:()->Unit){try{block()}catch(error:Throwable){if(cleanup==null)cleanup=error else cleanup!!.addSuppressed(error)}}
            log.event("generation-bridge","completed",target=program.metrics().toString());clean{program.close()}
            clean{checked.close()}
            cleanup?.let{error->accepted?.let{clean{it.close()}};if(failure!=null)failure!!.addSuppressed(error)else throw error}
        }
    }

    /**
     * Run the compiled accepted-source-replacement route for one live Session: the accepted pair the
     * Session runs, the replacement pair the host supplied, the latest authoritative record of the live
     * store and both pairs' compiled state roles. Only the compiled route's acceptance yields the checked
     * replacement's own staged artifact, which the caller mounts and then disposes the replaced store
     * for; every refusal returns no artifact and the live store stays untouched. Inference, questions,
     * lookup and fragment syntax are absent: a refinement replays no external work.
     */
    fun refine(target:String,accepted:ExperienceSource,replacement:ExperienceSource,metadata:String,before:String,after:String,record:String,log:EmbeddingLog,requirements:String="",coverage:String="",coverageContext:String=""):RefinementOutcome {
        val checked=CandidateChecks(context,config,engine,log)
        val program=SandboxProgram(engine,512*1024,config.execution)
        var failure:Throwable?=null;var acceptedOutcome:RefinementOutcome?=null
        fun deliver(request:JSONObject,value:Any)=program.evaluate("dealCapabilities.deliver(${JSONArray().put(JSONObject().put("id",request.getInt("id")).put("ok",true).put("value",value))})")
        fun reject(request:JSONObject,code:String,message:String)=program.evaluate("dealCapabilities.deliver(${JSONArray().put(JSONObject().put("id",request.getInt("id")).put("ok",false).put("error",JSONObject().put("code",code).put("message",message)))})")
        val input=JSONObject().put("target",target).put("accepted",accepted.deal).put("acceptedUi",accepted.ui)
            .put("deal",replacement.deal).put("dealui",replacement.ui).put("metadata",metadata)
            .put("before",before).put("after",after).put("record",record)
            .put("requirements",requirements).put("coverage",coverage).put("context",coverageContext)
        try {
            val bundle=log.stage("refinement-bundle"){SandboxBundle.build(context,listOf("generation-contracts.js","protocol-contracts.js","protocol-host.js","generation-session.js"),"","runRefinement(factories, $input)",assetRoot=config.generationAssets)}
            log.stage("refinement-initialize"){program.evaluate(bundle)}
            while(true) {
                val snapshot=JSONObject(program.evaluateString("refinementSnapshot()"))
                if(snapshot.getBoolean("done")) {
                    snapshot.optJSONObject("error")?.let{throw ProtocolFailure(it.getString("code"),it.getString("message"))}
                    val result=snapshot.getJSONObject("result")
                    val checks=result.getInt("checks")
                    val identity=result.getString("candidateId")
                    // The compiled edit result declares its located reason in `reason`; `diagnostics` is the
                    // mechanism's own name for it, so the refusal carries the route's own reason.
                    if(!result.getBoolean("accepted"))return RefinementOutcome(false,result.getString("reason"),checks,"",null,null)
                    val taken=checked.take(identity)
                    // The compiled copy, not the replaced store's raw record: a removed field is gone and an
                    // introduced one keeps its initializer, so the mounted replacement holds exactly the
                    // state the compiled refinement decided and the checked candidate was validated with.
                    return RefinementOutcome(true,"",checks,result.getString("record"),taken.first,taken.second,optionalObjectText(result,"coverage"),optionalObjectText(result,"admission"),compositionMetadata(taken.second)).also{acceptedOutcome=it}
                }
                val requests=JSONArray(program.evaluateString("dealCapabilities.take()"))
                for(i in 0 until requests.length()) {
                    val request=requests.getJSONObject(i);val args=request.getJSONArray("args");val function=request.getString("function")
                    val value:Any=when(request.getString("module")) {
                        "embedding/construction-identity"->{check(function=="issue");UUID.randomUUID().toString()}
                        "embedding/policy-data"->when(function) {
                            "sha256"->MessageDigest.getInstance("SHA-256").digest(args.getString(0).toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it)}
                            else->error("Unissued refinement data mechanism: $function")
                        }
                        "embedding/checker"->when(function) {
                            "discard"->{checked.discard(args.getString(0));JSONObject.NULL}
                            "finish"->{checked.finish(args.getString(0));JSONObject.NULL}
                            "step"->checked.step(args.getString(0),args.getString(1),args.getInt(2),args.getString(3))
                            "compile"->checked.compile(ExperienceSource(args.getString(0),args.getString(1)),args.getString(2),args.getBoolean(3),if(args.length()>4)args.getString(4) else "")
                            else->error("Unissued checking mechanism")
                        }
                        else->error("Unissued refinement mechanism: ${request.getString("module")}/$function")
                    }
                    deliver(request,value)
                }
                if(requests.length()==0)Thread.sleep(10)
            }
        }catch(error:Throwable){failure=error;throw error}
        finally{
            var cleanup:Throwable?=null
            fun clean(block:()->Unit){try{block()}catch(error:Throwable){if(cleanup==null)cleanup=error else cleanup!!.addSuppressed(error)}}
            clean{program.close()}
            clean{checked.close()}
            cleanup?.let{error->if(failure!=null)failure!!.addSuppressed(error)else throw error}
        }
    }
}

/** One accepted-source-replacement verdict: the checked replacement's staged pair and artifact when the
 * compiled refinement accepted, and its diagnostics with the candidate checks it performed otherwise. */
internal class RefinementOutcome(val accepted:Boolean,val diagnostics:String,val checks:Int,val record:String,val source:ExperienceSource?,val output:File?,val coverage:String?=null,val admission:String?=null,val metadata:String?=null)

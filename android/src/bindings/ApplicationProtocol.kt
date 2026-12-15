package dev.deal.embedding

import android.content.Context
import org.json.*
import java.util.concurrent.Executors

/** Rendering/lifecycle adapter to the compiled DEAL consumer. It never drives sessions. */
class ApplicationProtocol internal constructor(private val context:Context, private val mechanisms:Embedding, private val discoveryGateway: GenerationGatewayConfig?, updateWaits: Int):AutoCloseable {
    internal val presentationTarget = mechanisms.presentationTarget
    /** Host-configured containment bounds carried to renderer resources; never public API. */
    internal val resourceLimits = mechanisms.executionLimits
    private val controller=ProtocolController(context,mechanisms,"protocol-application","application.js",updateWaits)
    internal fun startupTimings()=JSONObject(controller.startupTimings.toString())
    @Volatile private var discoveryOwner: dev.deal.embedding.discovery.Discovery? = null
    @Volatile private var closed = false
    val discovery: dev.deal.embedding.discovery.Discovery get() = synchronized(this) {
        check(!closed) { "Protocol closed" }
        discoveryOwner ?: dev.deal.embedding.discovery.Discovery(context,this,discoveryGateway).also { discoveryOwner=it }
    }
    private val observers=Executors.newCachedThreadPool()
    private fun args(vararg values:Any?)=JSONArray(values.toList())
    private fun sync(name:String,vararg values:Any?)=controller.synchronous(name,args(*values))
    private fun call(name:String,vararg values:Any?)=controller.call(name,args(*values))
    private fun experience(v:Any)= (v as JSONObject).let{Experience(it.getString("id"),it.getString("title"),it.getString("origin"),it.getInt("attempts"))}
    fun snapshot(schema:WireType,json:String)=GenerationContext((sync("snapshot",schema.json(),json) as JSONObject).getString("id"))
    /** Compiled wire data goes to the one context validator without a second schema validation. */
    internal fun snapshot(schema:JSONObject,json:String)=GenerationContext((sync("snapshot",schema,json) as JSONObject).getString("id"))
    fun request(title:String,intent:String,context:GenerationContext)=GenerationRequest((sync("request",title,intent,context.id) as JSONObject).getString("id"))
    fun generate(request:GenerationRequest)=experience(call("generate",request.id))
    fun cancel(request:GenerationRequest){sync("cancel",request.id)}
    fun load(title:String,source:Source)=experience(call("load",title,source.deal,source.dealui))
    /** The accepted-source replacement of a live Experience: a host mechanism, not a public export
     *  (docs/spec-v0.9.md#source-edits). The compiled controller admits it on the serialized Session lane and
     *  the mechanism replaces the Session's source, store and display atomically, or retains the old ones. */
    fun refine(experience:Experience,source:Source)=controller.refine(experience,source)
    fun source(experience:Experience)=(sync("source",experience.id) as JSONObject).let{Source(it.getString("deal"),it.getString("dealui"))}
    /** The host's own decline of a prepared Experience: the only path that frees an unrun preparation.
     * A mount or save failure retains it, its saved source and the prior display owner
     * (`docs/spec-v0.9.md#host-protocol`), so a retry can start the same Experience; nothing here discards a
     * preparation the acceptance of an attempt failed to turn into a live Session. */
    fun release(experience:Experience){sync("release",experience.id)}
    fun flushReclamation()=controller.flushReclamation()
    fun run(experience:Experience)=Session((call("run",experience.id) as JSONObject).getString("id"))
    fun next(session:Session,cursor:String)=controller.update(session,cursor)
    fun observe(session:Session,render:(UiSnapshot)->Unit,onFailure:(Throwable)->Unit):AutoCloseable {
        val subscription=Subscription(session,render,onFailure)
        subscriptions.add(subscription)
        try{observers.execute{subscription.receive()}}catch(error:Throwable){runCatching{subscription.close()}.onFailure{error.addSuppressed(it)};throw error}
        return subscription
    }
    private val subscriptions=java.util.concurrent.ConcurrentHashMap.newKeySet<Subscription>()
    private inner class Subscription(val session:Session,val render:(UiSnapshot)->Unit,val failed:(Throwable)->Unit):AutoCloseable {
        private var detached=false
        private var invocation:String?=null
        fun receive(){
            try{var cursor=""
                while(true){
                    val key=synchronized(this){if(detached)return;controller.start("next",args(session.id,cursor)).also{invocation=it}}
                    val value=controller.await(key,Long.MAX_VALUE) as JSONObject
                    synchronized(this){
                        invocation=null;if(detached)return
                        cursor=value.getString("cursor");render(UiSnapshot.parse(value.getJSONObject("snapshot")))
                    }
                }
            }catch(error:Throwable){synchronized(this){if(!detached)failed(error)}}finally{close()}
        }
        @Synchronized override fun close(){
            if(detached)return
            detached=true
            try{invocation?.let{controller.detach(it)}}finally{invocation=null;subscriptions.remove(this)}
        }
    }
    internal fun surfaceFailure(session:Session,error:Throwable) {
        runCatching { EmbeddingLog.traced(context,sessionTrace(session),resourceLimits).bind("",session.id).event("host","failed",target="ExperienceSurface",code=error.javaClass.simpleName,detail=android.util.Log.getStackTraceString(error)) }
    }
    internal fun frameVisibility(session:Session,visible:Boolean)=controller.frameVisibility(session,visible)
    fun dispatch(session:Session,slot:Int,payload:String?){call("dispatch",session.id,slot,payload ?: JSONObject.NULL)}
    fun published(session:Session,version:Int){sync("published",session.id,version)}
    fun close(session:Session){call("close",session.id)}
    fun saved()=(sync("saved") as JSONArray).let{a->(0 until a.length()).map{experience(a.getJSONObject(it))}}
    fun forget(experience:Experience){call("forget",experience.id)}
    fun refresh()=(call("refresh") as JSONArray).let { a -> (0 until a.length()).map { CapabilityContract.parse(a.getJSONObject(it).toString()) } }
    fun grant(module:String){sync("grant",module);invalidateDiscovery()}
    fun revoke(module:String){sync("revoke",module);invalidateDiscovery()}
    /** A grant or a revocation invalidates outstanding discovery work without a foreground change: the
     * permission identity is part of discovery admission, and the outstanding inference is cancelled here
     * so a suggestion the host withdrew can never be admitted, issued or generated. */
    private fun invalidateDiscovery(){discoveryOwner?.cancel()}
    /** The permission identity compiled controller policy issues over the disclosed grants. */
    internal fun permissionIdentity():String=sync("permissionIdentity") as String
    /** Host confirmation of one mutation: an approval names exactly one disclosed target and one
     * validated argument snapshot, a denial is final for that call, and a changed grant epoch makes an
     * approval stale. The compiled admission in the source never decides this; the host does. */
    fun confirm(module:String,function:String,argumentsJson:String,status:String){mechanisms.confirm(module,function,argumentsJson,status)}
    fun requestTrace(request:GenerationRequest)=sync("requestTrace",request.id) as String
    fun sessionTrace(session:Session)=sync("sessionTrace",session.id) as String
    fun events(trace:String,cursor:String,limit:Int)=(call("events",trace,cursor,limit) as JSONObject).let{v->val a=v.getJSONArray("events");EventPage((0 until a.length()).map{a.getJSONObject(it)},v.getString("cursor"),v.getBoolean("incomplete"))}
    fun artifact(id:String)=(call("artifact",id) as JSONObject).let{Artifact(it.getString("status"),it.getString("text"))}
    fun health()=(sync("health") as JSONObject).let{ObservationHealth(it.getBoolean("incomplete"),it.getBoolean("active"),it.getString("code"),it.getInt("lost"))}
    fun capturesContent()=controller.capturing()
    fun capture(enabled:Boolean){sync("capture",enabled)}
    fun clearObservation(){call("clearObservation")}
    internal fun shutdown() {
        val discovery = synchronized(this) { closed=true; discoveryOwner }
        teardown(
        {discovery?.close()},

        *subscriptions.toList().map{subscription->{subscription.close()}}.toTypedArray(),
        {observers.shutdownNow()},
        {controller.close()},
        {check(observers.awaitTermination(10,java.util.concurrent.TimeUnit.SECONDS)){"Observer executor did not terminate"}}
    )
    }
    override fun close()=shutdown()
}

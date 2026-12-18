package dev.deal.embedding

import android.content.Context
import androidx.javascriptengine.*
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

/** Android permits one connected sandbox service per process; isolates retain separate lifetimes. */
internal object SandboxEngine {
    private var engine: JavaScriptSandbox? = null
    private var leases = 0
    @Synchronized fun acquire(context: Context): JavaScriptSandbox {
        val active = engine ?: JavaScriptSandbox.createConnectedInstanceAsync(context.applicationContext).get(30, TimeUnit.SECONDS).also { engine = it }
        leases++; return active
    }
    @Synchronized fun release(active: JavaScriptSandbox, dead: Boolean = false) {
        if (active !== engine) return
        leases--
        if (dead || leases == 0) { active.close(); engine = null; leases = 0 }
    }
}

/** Only execution mechanics are shared. Callers select their own bindings and authority. */
internal class ClosedSandboxProgram:IllegalStateException("Sandbox program is closed")
internal class SandboxProgram(engine: JavaScriptSandbox, returnLimit: Int, private val limits: ExecutionLimits = ExecutionLimits()) : AutoCloseable {
    private val isolate: JavaScriptIsolate
    private val chunkUnits = minOf(16384, maxOf(1, (returnLimit - 128) / 6))
    private var closed = false
    private var calls=0L; private var elapsedNanos=0L; private var inputBytes=0L; private var outputBytes=0L
    @Synchronized internal fun metrics()=JSONObject().put("calls",calls).put("elapsedMs",elapsedNanos/1e6).put("inputBytes",inputBytes).put("outputBytes",outputBytes)
    init {
        listOf(JavaScriptSandbox.JS_FEATURE_PROMISE_RETURN, JavaScriptSandbox.JS_FEATURE_ISOLATE_TERMINATION, JavaScriptSandbox.JS_FEATURE_ISOLATE_MAX_HEAP_SIZE).forEach {
            check(engine.isFeatureSupported(it)) { "Missing sandbox feature: $it" }
        }
        require(returnLimit >= 256)
        isolate = engine.createIsolate(IsolateStartupParameters().apply {
            setMaxHeapSizeBytes(limits.heapBytes)
            setMaxEvaluationReturnSizeBytes(returnLimit)
        })
    }
    @Synchronized fun evaluate(source: String): String {
        if(closed)throw ClosedSandboxProgram()
        // Measure the UTF-8 bound without allocating a copy of the whole source or result: the source
        // is the generation bundle and the result can carry the whole snapshot, and an encoded duplicate
        // of each is a large allocation the checking/generation process cannot spare.
        val size = utf8Length(source)
        if (size > limits.inputBytes) throw ProtocolFailure("EXECUTION_INPUT_LIMIT", "Sandbox input exceeds configured byte limit")
        val started=System.nanoTime();calls++;inputBytes+=size
        try { return isolate.evaluateJavaScriptAsync(source).get(limits.evaluationTimeoutMs, TimeUnit.MILLISECONDS).also{outputBytes+=utf8Length(it)} }
        catch(error:IllegalStateException){if(error.message?.startsWith("Calling evaluateJavaScriptAsync() when ")==true){closed=true;throw ClosedSandboxProgram()};throw error}
        catch (error: java.util.concurrent.TimeoutException) { runCatching { close() }.onFailure(error::addSuppressed); throw error }
        catch (error: InterruptedException) { runCatching { close() }.onFailure(error::addSuppressed); Thread.currentThread().interrupt(); throw error }
        finally { elapsedNanos+=System.nanoTime()-started }
    }
    /** Evaluate once, then drain a lossless string result below the bridge return-size bound.
     * JSON chunk envelopes preserve lone/split UTF-16 surrogates and source bytes on reassembly.
     * Do not re-evaluate destructive operations (e.g. take()) for subsequent pages.
     */
    @Synchronized fun evaluateString(source: String): String {
        val header=JSONObject(evaluate("(() => { globalThis.__embeddingTransfer = String($source); if (__embeddingTransfer.length > ${limits.transferBytes}) { delete globalThis.__embeddingTransfer; return JSON.stringify({overflow:true}); } if (__embeddingTransfer.length <= $chunkUnits) { const text=__embeddingTransfer; delete globalThis.__embeddingTransfer; return JSON.stringify({text}); } return JSON.stringify({length:__embeddingTransfer.length}); })()"))
        if (header.optBoolean("overflow")) throw ProtocolFailure("EXECUTION_TRANSFER_LIMIT", "Sandbox result exceeds configured byte limit")
        if(header.has("text"))return header.getString("text").also { checkTransfer(utf8Length(it).toLong()) }
        val length=header.getInt("length")
        var failure: Throwable? = null
        try {
            val result = StringBuilder(length)
            var offset = 0
            var bytes = 0L
            while (offset < length) {
                val end = minOf(offset.toLong() + chunkUnits, length.toLong()).toInt()
                val chunk = evaluate("JSON.stringify({text:__embeddingTransfer.slice($offset,$end)})")
                val text = JSONObject(chunk).getString("text")
                result.append(text)
                // Count the joined prefix to preserve scalar pairs split across chunk boundaries.
                if (offset > 0 && result[offset - 1].isHighSurrogate() && text.firstOrNull()?.isLowSurrogate() == true) bytes += 2
                bytes += utf8Length(text)
                checkTransfer(bytes)
                offset = end
            }
            return result.toString()
        } catch (error: Throwable) { failure = error; throw error }
        finally {
            if (!closed) try { evaluate("delete globalThis.__embeddingTransfer; ''") }
            catch (cleanup: Throwable) { if (failure != null) failure.addSuppressed(cleanup) else throw cleanup }
        }
    }
    private fun checkTransfer(bytes: Long) {
        if (bytes > limits.transferBytes) throw ProtocolFailure("EXECUTION_TRANSFER_LIMIT", "Sandbox result exceeds configured byte limit")
    }
    @Synchronized override fun close() { if (!closed) { closed = true; isolate.close() } }
}

internal object SandboxBundle {
    // Only immutable APK text is shared. Its per-file text and its assembled factory text are
    // distinct: appending into a growing StringBuilder repeatedly retains geometric copies, which
    // at the ~2 MB generation bundle contributes several large UTF-16 arrays before isolate startup.
    private val texts = java.util.WeakHashMap<android.content.res.AssetManager, MutableMap<String, String>>()
    private val factoryCache = java.util.WeakHashMap<android.content.res.AssetManager, MutableMap<String, String>>()
    private val bundleCache = java.util.WeakHashMap<android.content.res.AssetManager, MutableMap<String, String>>()

    @Synchronized private fun text(context: Context, path: String): String =
        texts.getOrPut(context.assets) { mutableMapOf() }.getOrPut(path) {
            context.assets.open(path).bufferedReader().use { it.readText() }
        }

    @Synchronized private fun factories(context: Context, root: String): String =
        factoryCache.getOrPut(context.assets) { mutableMapOf() }.getOrPut(root) {
            val entries = mutableListOf<Pair<String, String>>()
            fun add(path: String, relative: String) {
                for (name in context.assets.list(path).orEmpty()) {
                    val key = if (relative.isEmpty()) name else "$relative/$name"
                    if (name.endsWith(".js")) entries += key to text(context, "$path/$name") else add("$path/$name", key)
                }
            }
            add(root, "")
            entries.sortBy { it.first }
            val capacity = entries.sumOf { it.second.length + it.first.length + 100 } + 64
            buildString(capacity) {
                for ((key, source) in entries) {
                    append("factories[").append(JSONObject.quote(key))
                        .append("] = function(require,module,exports,process,console) {\n")
                    append(source).append("\n};\n")
                }
            }
        }

    fun build(context: Context, bindings: List<String>, configure: String, invocation: String, output: File? = null, assetRoot: String? = null): String {
        require((output == null) != (assetRoot == null))
        // The same immutable engine and asset root is assembled for every isolate. Only the small
        // per-request configure/invocation tail is copied; no generated output or state is cached.
        val base = if (output == null) {
            synchronized(this) {
                bundleCache.getOrPut(context.assets) { mutableMapOf() }.getOrPut(assetRoot!! + "\u0000" + bindings.joinToString(",")) {
                    val parts = buildList {
                        add(text(context, "embedding/bindings/sandbox.js"))
                        add(text(context, "embedding/bindings/checkpoint.js"))
                        for (binding in bindings) add(text(context, "embedding/bindings/$binding"))
                    }
                    val factoryText = factories(context, assetRoot)
                    buildString(parts.sumOf { it.length } + factoryText.length + 96) {
                        for (part in parts) append(part).append('\n')
                        append("(() => { const factories = Object.create(null);\n")
                        append(factoryText)
                    }
                }
            }
        } else {
            val parts = buildList {
                add(text(context, "embedding/bindings/sandbox.js"))
                add(text(context, "embedding/bindings/checkpoint.js"))
                for (binding in bindings) add(text(context, "embedding/bindings/$binding"))
            }
            val files = output.walkTopDown().filter { it.isFile && it.extension == "js" }.sortedBy { it.path }.toList()
            val factoryTexts = files.map { it.relativeTo(output).invariantSeparatorsPath to it.readText() }
            buildString(parts.sumOf { it.length } + factoryTexts.sumOf { it.first.length + it.second.length + 100 } + 96) {
                for (part in parts) append(part).append('\n')
                append("(() => { const factories = Object.create(null);\n")
                for ((key, source) in factoryTexts) {
                    append("factories[").append(JSONObject.quote(key))
                        .append("] = function(require,module,exports,process,console) {\n")
                    append(source).append("\n};\n")
                }
            }
        }
        return base + configure + "\n" + "return " + invocation + "; })();"
    }
}

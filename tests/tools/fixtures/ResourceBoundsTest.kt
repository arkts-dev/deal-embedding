package dev.deal.embedding.bounds

import dev.deal.embedding.ExecutionLimits
import dev.deal.embedding.ProtocolFailure
import dev.deal.embedding.discovery.awaitInference
import java.util.concurrent.Callable
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Host-configured containment and deadlines (docs/spec-v0.9.md#execution-and-provider-workflows).
 *
 * The assertions derive from the criterion and from the behaviour this change replaces, not from the
 * class: every bound is finite and positive, a nonpositive bound is rejected before any work starts,
 * the provider, discovery and on-device inference deadlines are values the host supplies rather than
 * adapter literals, an accepted inference call finishes inside the configured bound, an exhausted one
 * ends at that bound as an operational failure, and an unconfigured host keeps the deadlines the
 * adapters used to hard-code.
 */
private fun rejects(what: String, block: () -> Unit) {
    try {
        block()
    } catch (_: IllegalArgumentException) {
        return
    }
    throw AssertionError("$what was accepted")
}

/** The value a block produced and the milliseconds it was held for; an exception is never swallowed. */
private fun <T> timed(block: () -> T): Pair<T, Long> {
    val started = System.nanoTime()
    val value = block()
    return value to (System.nanoTime() - started) / 1_000_000
}

/** The failure a block raised and the milliseconds it was held for. */
private fun timedFailure(block: () -> Unit): Pair<Throwable?, Long> {
    val started = System.nanoTime()
    val failure = try {
        block()
        null
    } catch (error: Throwable) {
        error
    }
    return failure to (System.nanoTime() - started) / 1_000_000
}

/** One on-device model call that answers after [milliseconds]. */
private fun answerAfter(milliseconds: Long, value: String): Callable<String> = Callable {
    Thread.sleep(milliseconds)
    value
}

/** One on-device model call that never answers by itself, like a hung AICore request. */
private fun hang(): Callable<String> = Callable {
    CountDownLatch(1).await()
    "never answered"
}

fun main() {
    val defaults = ExecutionLimits()
    check(defaults.evaluationTimeoutMs > 0 && defaults.heapBytes > 0 && defaults.inputBytes > 0 && defaults.transferBytes > 0) { "default sandbox bounds must be positive" }
    check(defaults.providerTimeoutMs > 0 && defaults.discoveryTimeoutMs > 0) { "default provider and discovery deadlines must be positive" }
    // A host that configures nothing keeps the deadline the adapters used to hard-code: 5000 ms.
    check(defaults.providerTimeoutMs == 5_000L && defaults.discoveryTimeoutMs == 5_000L) { "an unconfigured host must keep the 5000 ms provider and discovery deadline" }
    // The on-device discovery inference used to hold its lane for the adapter's own 90 s; the block now
    // carries that wait, so an unconfigured host keeps it and a configured host moves it.
    check(defaults.inferenceTimeoutMs > 0 && defaults.inferenceTimeoutMs == 90_000L) { "an unconfigured host must keep the 90 s on-device inference bound" }

    // A provider call and a disclosure-refresh binding take the host's deadline, so a changed bound
    // moves the admitted terminal instant and no adapter decides it.
    val configured = ExecutionLimits(providerTimeoutMs = 250, discoveryTimeoutMs = 90)
    check(configured.providerDeadline(1_000L) == 1_250L) { "the provider deadline must start at admission and use the configured bound" }
    check(configured.discoveryDeadline(1_000L) == 1_090L) { "the discovery deadline must start at the refresh and use the configured bound" }
    check(ExecutionLimits(providerTimeoutMs = 60_000).providerDeadline(0L) == 60_000L) { "a longer configured provider deadline must be honoured" }
    check(defaults.providerDeadline(7L) == 7L + 5_000L) { "the default provider deadline must be admission plus the default bound" }

    // Every bound of the block is host configuration, and an unusable value never reaches work.
    rejects("a zero provider deadline") { ExecutionLimits(providerTimeoutMs = 0) }
    rejects("a negative provider deadline") { ExecutionLimits(providerTimeoutMs = -1) }
    rejects("a zero discovery deadline") { ExecutionLimits(discoveryTimeoutMs = 0) }
    rejects("a negative discovery deadline") { ExecutionLimits(discoveryTimeoutMs = -5) }
    rejects("a zero on-device inference deadline") { ExecutionLimits(inferenceTimeoutMs = 0) }
    rejects("a negative on-device inference deadline") { ExecutionLimits(inferenceTimeoutMs = -1) }
    rejects("a zero evaluation bound") { ExecutionLimits(evaluationTimeoutMs = 0) }
    rejects("a negative heap bound") { ExecutionLimits(heapBytes = -1) }
    rejects("a zero input bound") { ExecutionLimits(inputBytes = 0) }
    rejects("a negative transfer bound") { ExecutionLimits(transferBytes = -4096) }

    // A public probe declares its own finite bounds: the response byte bound, the document depth bound, the
    // selected-character bound, the selected-path bound and one wall-clock deadline per read.
    check(defaults.probeBytes > 0 && defaults.probeDepth > 0) { "default probe size bounds must be positive" }
    check(defaults.probeCharacters > 0 && defaults.probePaths > 0 && defaults.probeTimeoutMs > 0) { "default probe selection bounds and deadline must be positive" }
    rejects("a zero probe byte bound") { ExecutionLimits(probeBytes = 0) }
    rejects("a negative probe depth bound") { ExecutionLimits(probeDepth = -1) }
    rejects("a zero probe character bound") { ExecutionLimits(probeCharacters = 0) }
    rejects("a zero probe path bound") { ExecutionLimits(probePaths = 0) }
    rejects("a zero probe deadline") { ExecutionLimits(probeTimeoutMs = 0) }

    // The one wait of an on-device model call, exactly as the discovery adapter runs it: bounded by the
    // host block rather than an adapter literal.
    val workers = Executors.newFixedThreadPool(2) { task -> Thread(task, "resource-bounds-inference").apply { isDaemon = true } }
    val narrow = ExecutionLimits(inferenceTimeoutMs = 400)
    try {
        // Acceptance at the boundary: a call that answers inside the configured bound returns its value
        // instead of waiting that bound out.
        val generous = ExecutionLimits(inferenceTimeoutMs = 10_000)
        val (value, acceptedMs) = timed { awaitInference(generous, workers.submit(answerAfter(20, "answer"))) }
        check(value == "answer") { "a call inside the configured inference bound lost its value: $value" }
        check(acceptedMs < generous.inferenceTimeoutMs) { "a call that answered inside the configured inference bound waited out the bound: ${acceptedMs}ms" }

        // Rejection at the boundary: a call that never answers ends at the configured bound, is typed as
        // the operational `INFERENCE_TIMEOUT` naming that bound, and is cancelled so nothing keeps running.
        val hung = workers.submit(hang())
        val (failure, exhaustedMs) = timedFailure { awaitInference(narrow, hung) }
        check(failure is ProtocolFailure && (failure as ProtocolFailure).code == "INFERENCE_TIMEOUT") { "an exhausted on-device inference wait was classified as $failure" }
        check(failure.message?.contains("400") == true) { "the exhaustion must name the configured bound: ${failure.message}" }
        check(hung.isCancelled) { "an exhausted wait left its on-device call running" }
        check(exhaustedMs in 400..10_000) { "a hung call was refused after ${exhaustedMs}ms instead of at its configured 400ms bound" }

        // A call's own failure keeps its classification instead of becoming an exhaustion the host would
        // read as its own deadline.
        val broken = workers.submit(Callable<String> { throw ProtocolFailure("MODEL_FAILED", "The model failed") })
        val (modelFailure, _) = timedFailure { awaitInference(generous, broken) }
        check(modelFailure is ProtocolFailure && (modelFailure as ProtocolFailure).code == "MODEL_FAILED") { "a model's own failure was reclassified as $modelFailure" }
    } finally {
        workers.shutdownNow()
        check(workers.awaitTermination(10, TimeUnit.SECONDS)) { "the inference fixture workers did not terminate" }
    }
    println("resource bounds: provider, discovery, evaluation, heap, input, transfer and public-probe bounds are host configuration and a nonpositive value is rejected before work; an on-device inference call is accepted inside the host's own bound and exhausted at it as INFERENCE_TIMEOUT")
}

package dev.deal.embedding.discovery

import dev.deal.embedding.ExecutionLimits
import dev.deal.embedding.ProtocolFailure
import java.util.concurrent.ExecutionException
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/**
 * The one wait of an on-device model call, bounded by the host-configured
 * [ExecutionLimits.inferenceTimeoutMs] instead of an adapter literal.
 *
 * The status check and the generation request of the local discovery inference both wait here, so a
 * host that configures a tighter or a wider inference bound decides when a hung AICore call ends and
 * the discovery lane is released at that instant. Exhaustion is an operational execution failure: the
 * call is cancelled and the wait fails with the typed [ProtocolFailure] `INFERENCE_TIMEOUT`, which the
 * discovery evidence keeps as its own code and never as a rejected reply that could authorize repair.
 * [ExecutionLimits] already refuses a nonpositive bound before any work, so the wait repeats the check
 * only as its own precondition.
 */
internal fun <T> awaitInference(limits: ExecutionLimits, future: Future<T>): T {
    val timeoutMs = limits.inferenceTimeoutMs
    require(timeoutMs > 0) { "On-device inference bound must be positive" }
    try {
        return future.get(timeoutMs, TimeUnit.MILLISECONDS)
    } catch (error: ExecutionException) {
        // The model's own failure keeps its classification; the wait invents none.
        throw error.cause ?: error
    } catch (error: TimeoutException) {
        // Nothing is left running behind an exhausted wait, and nothing is truncated into a result.
        future.cancel(true)
        throw ProtocolFailure("INFERENCE_TIMEOUT", "On-device inference exceeded the configured bound of $timeoutMs ms")
    }
}

package dev.deal.embedding

/** Ordinary application setup; compiler distribution and candidate tests are private mechanisms. */
data class EmbeddingConfig(
    val storageName: String,
    val generation: GenerationGatewayConfig,
    val discovery: GenerationGatewayConfig? = null,
    val retainState: Boolean = false,
    val inference: InferenceProvider? = null,
    val execution: ExecutionLimits = ExecutionLimits(),
    /** Host-selected fixed heap ceiling for the isolated generation entry; finite positive, never a model input. */
    val generationHeapBytes: Long = 192L * 1024 * 1024,
    /**
     * Host presentation mode, issued once for this protocol before any request: exactly `screen`, `chat`
     * or `card`. The host states it; never a caller per call, generated source or a saved record. It
     * carries no default, so an absent or out-of-set value is refused by [init] before any registry,
     * provider, generation, compilation or mount exists and never runs as an implicit screen.
     */
    val target: String?,
    /** Host-configured bound on concurrent `next` waits per Session; admission is compiled controller policy. */
    val updateWaits: Int = 8,
    /** Clock driver cadence and wall-clock jump tolerance; both host configuration, never a literal in generated source. */
    val clockIntervalMs: Long = 1_000,
    val clockToleranceMs: Long = 2_000,
    /** Host placement of the compiled human questions; absent means an admitted question stays unanswered. */
    val questions: QuestionProvider? = null,
    /** Host-issued frozen-request determination; absent means only a host confirmation authorizes a mutation. */
    val authority: RequestAuthority? = null,
) {
    init {
        require(CompileInput.target(target) != null) {
            "ADMISSION_TARGET: the host must issue the presentation target screen|chat|card, not ${target ?: "absent"}"
        }
        // The rendering observer holds one wait per attached Session, so one slot must stay for the host.
        require(updateWaits in 2..64) { "Update wait limit must be 2-64" }
        require(clockIntervalMs > 0) { "Clock driver interval must be positive" }
        require(clockToleranceMs >= clockIntervalMs) { "Wall-clock tolerance must cover the clock driver interval" }
    }

    /** The issued target: [init] refuses a configuration that carries none, so this cannot fail later. */
    internal val hostTarget: String get() = requireNotNull(target) { "ADMISSION_TARGET: no issued host target" }
}

data class InferenceRequest(
    val input: String, val previous: String, val diagnostics: String,
    val operation: String, val stage: String, val ask: Int, val maxTokens: Int, val thinking: Boolean,
    /** JSON issued by compiled DEAL; empty for source/text inference. */
    val questions: String = "",
)
fun interface InferenceProvider {
    fun complete(request: InferenceRequest, cancellation: GenerationCancellation): String
}

/** One host question answer. Both fields null means unanswered; DEAL validates exclusivity and bounds. */
data class QuestionAnswer(val optionId: String?, val text: String?, val cancelled: Boolean = false)

/**
 * Host question adapter: the application shows the compiled question and returns what the human chose.
 * The adapter carries no threshold, admission or replan decision; compiled DEAL owns those.
 */
fun interface QuestionProvider {
    fun ask(requestId: String, question: String): QuestionAnswer
}

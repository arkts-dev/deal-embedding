package dev.deal.embedding

/** The consumed request exactly as the host issued it: the frozen request a generated Experience holds. */
data class FrozenRequest(val title: String, val intent: String, val context: String)

/**
 * The host's frozen-request determination: which mutation the consumed request unambiguously authorizes.
 * Only a generated Experience holds a frozen request, so a supplied, catalogue or cold-restored Experience
 * never calls this surface; only it mints a determination, and generation never derives one from a model
 * quote, a title or the source. A mutation the determination does not name needs the host confirmation.
 */
interface RequestAuthority {
    /**
     * The one exact `module/function` mutation target the request unambiguously authorizes, or an empty
     * string when it authorizes no mutation or more than one. This is the target compiled admission reads.
     */
    fun determine(request: FrozenRequest): String

    /**
     * Whether this exact validated argument snapshot is the mutation the request authorizes at [target]:
     * the determination binds the frozen request to the operation, its target and the arguments the call
     * will send, so a snapshot the request does not disclose follows the confirmation path instead.
     */
    fun authorizes(request: FrozenRequest, target: String, argumentsJson: String): Boolean
}

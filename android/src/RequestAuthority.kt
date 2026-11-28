package dev.deal.embedding

/**
 * The consumed request exactly as the host issued it: the frozen request a generated Experience holds.
 * [contextSchema] is the validated wire schema of [context]; both are preserved data and a cold reopen
 * restores them beside the accepted source, so the host's own determination of the request is re-issued
 * from the same request the live Experience consumed.
 */
data class FrozenRequest(val title: String, val intent: String, val context: String, val contextSchema: String = "")

/**
 * The host's frozen-request determination: the one mutation the consumed request unambiguously authorizes,
 * named by its exact `module/function` target together with the validated argument snapshot it binds. An
 * empty target means the request authorizes no single mutation. Only a generated Experience holds a frozen
 * request, so a supplied, catalogue or cold-restored Experience never holds a determination; only the host
 * mints one, and generation never derives one from a model quote, a title or the source. A mutation the
 * determination does not name, or another payload of the target it names, needs the host confirmation.
 */
data class FrozenDetermination(val target: String, val argumentsJson: String) {
    companion object { val NONE = FrozenDetermination("", "") }
}

/**
 * The host's determination surface: the trusted host-issued decision of which mutation one consumed request
 * unambiguously authorizes. It states one target and the validated argument snapshot that target receives,
 * so compiled admission binds the frozen request authorization to the operation, its target and the values
 * the call will send. A host that names no single mutation returns [FrozenDetermination.NONE].
 */
interface RequestAuthority {
    fun determine(request: FrozenRequest): FrozenDetermination
}

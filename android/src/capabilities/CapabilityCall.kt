package dev.deal.embedding.capabilities

import dev.deal.embedding.CapabilityContract
import dev.deal.embedding.CapabilityFunction
import dev.deal.embedding.FrozenRequest
import dev.deal.embedding.InvocationContext
import dev.deal.embedding.RequestAuthority
import org.json.JSONArray

/**
 * The host facts one send admission is decided with, published by the live Session: the host's read or
 * mutating classification of every accepted function, the host confirmations bound to one target and
 * validated argument snapshot, the Experience origin and the frozen-request determination. Facts, never
 * decisions: the boundary decides with them exactly as compiled policy in [core/execution.deal]
 * `mutationAuthority`/`confirmationCovers` does. A determination the host never issued is false, so it
 * authorizes no mutation.
 */
internal class CapabilityFacts(
    val classification: Map<String, String>,
    val confirmation: Map<String, String>,
    val origin: String,
    val requestAuthorizes: Boolean,
    val requestTarget: String,
)

/** The located refusal of one call: the reply code and the reason it publishes. */
internal class Refusal(val code: String, val reason: String)

/**
 * The frozen-request determination a Session publishes: the one exact `module/function` target the
 * host's determination binds to the request the Experience consumed, or "" when there is none. Only a
 * generated Experience holds a frozen request, so a supplied, catalogue or cold-restored Experience
 * without one authorizes nothing; a determination is derived from the consumed request alone and never
 * from a model quote, the title or the accepted source. A target the accepted contracts do not disclose
 * names no issued operation, so it authorizes nothing either: the mutation falls through to the host
 * confirmation exactly as an ambiguous one does.
 */
internal fun requestDetermination(origin: String, request: FrozenRequest?, authority: RequestAuthority?, disclosed: Set<String>): String {
    if (origin != "generated" || request == null || authority == null) { return "" }
    val named = authority.determine(request)
    return if (named.isNotEmpty() && disclosed.contains(named)) named else ""
}

/**
 * Whether the same determination binds this exact validated argument snapshot of [target]: the published
 * target is what compiled admission reads, and the host's own answer for the snapshot the call will send is
 * what the dispatch boundary reads, so the request authorizes that one mutation and no other payload of the
 * same target. A determination the session never issued, or one the host does not bind to these arguments,
 * answers false and the call follows the confirmation path.
 */
internal fun requestSnapshotDetermined(origin: String, request: FrozenRequest?, authority: RequestAuthority?, target: String, argumentsJson: String): Boolean {
    if (origin != "generated" || request == null || authority == null) { return false }
    return authority.authorizes(request, target, argumentsJson)
}

/**
 * The host's class of one disclosed function: the class its provider disclosed beside the contract, in
 * the registration's own statement or in the payload a discovered provider published. A function that
 * states neither is mutating, because a missing classification must never authorize a write.
 */
internal fun hostClass(function: CapabilityFunction, disclosed: Map<String, String>): String {
    val value = disclosed[function.name]?.takeIf { it.isNotEmpty() } ?: ""
    return if (value == "read") "read" else "mutating"
}

/**
 * The classification facts of every accepted provider, keyed `module/function`, derived from each
 * provider's own disclosure: a local registration states its per-function class beside its contract, and
 * a discovered endpoint states the class in the payload it published beside the contract record. One
 * derivation for both, so a discovered read is read as a read exactly like a locally registered one and
 * a function that states neither stays mutating.
 */
internal fun acceptedClasses(providers: List<Pair<CapabilityContract, Map<String, String>>>): Map<String, String> {
    val classes = mutableMapOf<String, String>()
    for ((contract, registered) in providers) {
        for (function in contract.functions) { classes[contract.module + "/" + function.name] = hostClass(function, registered) }
    }
    return classes
}

/**
 * The send boundary of [spec v0.8](docs/spec-v0.8.md) "Provider bindings". Disclosure and a module
 * grant never authorize a mutation, so a call is decided by the same precedence as compiled policy:
 * a host-confirmed denial is final; the frozen request's determination binds one exact operation, target
 * and validated argument snapshot; an approved confirmation binds one target and one validated argument
 * snapshot; an unclassified function is mutating. Every other call is refused before it is dispatched, so no
 * stale or unauthorized call is published.
 */
internal class CapabilityCall(private val facts: () -> CapabilityFacts, private val snapshotDetermined: (String, String) -> Boolean = { _, _ -> false }) {
    /** The host's classification of one disclosed function. An unclassified function is mutating: a
     * wrong read classification would silently grant a write, so no classification authorizes a read. */
    fun classification(module: String, function: String): String =
        if (facts().classification[module + "/" + function] == "read") "read" else "mutating"

    /** The frozen request authorizes this exact target and only the argument snapshot it binds. */
    private fun requestDetermines(module: String, function: String, argumentsJson: String): Boolean {
        val live = facts()
        val target = module + "/" + function
        return live.origin == "generated" && live.requestAuthorizes && live.requestTarget == target && snapshotDetermined(target, argumentsJson)
    }

    /**
     * The admission of one call: null admits it, a [Refusal] refuses it before anything is dispatched.
     * The arguments are the validated snapshot the call will send, so an approval of another payload
     * authorizes nothing even when it names the same operation and target.
     */
    fun admit(module: String, function: String, argumentsJson: String, granted: Boolean): Refusal? {
        if (!granted) { return Refusal("DENIED", "Capability access not granted") }
        if (classification(module, function) == "read") { return null }
        val confirmation = facts().confirmation
        val key = module + "/" + function
        val status = confirmation[key + "#" + argumentsJson] ?: ""
        if (status == "denied") { return Refusal("DENIED", "Host denied the mutation") }
        if (requestDetermines(module, function, argumentsJson)) { return null }
        if (status == "stale") { return Refusal("DENIED", "Confirmation no longer correlates") }
        if (status == "approved") { return null }
        // Another snapshot of this same operation: the host approved one payload, so this one is not
        // covered. A stale or denied approval of the target keeps its own reason.
        val target = confirmation.entries.filter { it.key.startsWith("$key#") }
        if (target.any { it.value == "approved" }) { return Refusal("DENIED", "Confirmation approves another argument snapshot") }
        if (target.any { it.value == "stale" }) { return Refusal("DENIED", "Confirmation no longer correlates") }
        if (target.any { it.value == "denied" }) { return Refusal("DENIED", "Host denied the mutation") }
        if (confirmation.any { it.value == "approved" }) { return Refusal("DENIED", "Approval names another operation or target") }
        return Refusal("DENIED", "Mutation requires host confirmation")
    }

    /** The handler's own answer of one admitted local call, dispatched only after [admit] returned null. [check]
     * validates that answer, so a reply this boundary refuses is reported as the failure of the call it answered
     * rather than as the failure of a call that never happened. */
    fun invoke(provider: NativeCapabilities, function: CapabilityFunction, arguments: JSONArray, invocation: InvocationContext): Any =
        provider.dispatch(function.name, arguments, invocation)

    /** The reply check of one answered local call: the same contract schema a Binder reply crosses. */
    fun check(provider: NativeCapabilities, function: CapabilityFunction, value: Any) = provider.check(function.name, value)
}

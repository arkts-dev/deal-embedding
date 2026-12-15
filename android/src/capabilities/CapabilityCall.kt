package dev.deal.embedding.capabilities

import dev.deal.embedding.CapabilityContract
import dev.deal.embedding.CapabilityFunction
import dev.deal.embedding.InvocationContext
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
    /** The validated argument snapshot the determination binds to that target; a call with any other
     *  payload is not the request-disclosed mutation and needs the host confirmation. */
    val requestArguments: String = "",
)

/** The located refusal of one call: the reply code and the reason it publishes. */
internal class Refusal(val code: String, val reason: String)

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
 * The send boundary of [spec v0.9](../../../docs/spec-v0.9.md#provider-bindings). Disclosure and a module
 * grant never authorize a mutation, so a call is decided by the same precedence as compiled policy:
 * a host-confirmed denial is final; the frozen request's determination binds one exact operation, target
 * and validated argument snapshot; an approved confirmation binds one target and one validated argument
 * snapshot; an unclassified function is mutating. Every other call is refused before it is dispatched, so no
 * stale or unauthorized call is published.
 */
internal class CapabilityCall(private val facts: () -> CapabilityFacts) {
    /** The host's classification of one disclosed function. An unclassified function is mutating: a
     * wrong read classification would silently grant a write, so no classification authorizes a read. */
    fun classification(module: String, function: String): String =
        if (facts().classification[module + "/" + function] == "read") "read" else "mutating"

    /** The frozen request authorizes this exact target and only the argument snapshot it binds. The two
     *  snapshots reach this decision through different JSON codecs, so they are compared structurally: a
     *  record in another key order or an exponent in another spelling is the same validated argument. */
    private fun requestDetermines(module: String, function: String, argumentsJson: String): Boolean {
        val live = facts()
        val target = module + "/" + function
        return live.origin == "generated" && live.requestAuthorizes && live.requestTarget == target &&
            sameSnapshot(live.requestArguments, argumentsJson)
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
        val status = confirmationStatus(confirmation, key, argumentsJson)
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

    /**
     * The status the host published for this exact target and validated argument snapshot. The host
     * records its confirmation through its own JSON codec while the emitted source asks with the text
     * its own `JSON.stringify` produced, so one snapshot reaches this boundary in another key order or
     * another number spelling (`[-0]` against `[0]`, `[1.0E-7]` against `[1e-7]`). Comparing the text
     * would refuse the very snapshot the host approved, so the lookup compares the parsed values and
     * only a genuinely different snapshot has no confirmation.
     */
    private fun confirmationStatus(confirmation: Map<String, String>, target: String, argumentsJson: String): String {
        val prefix = target + "#"
        confirmation[prefix + argumentsJson]?.let { return it }
        for ((key, status) in confirmation) {
            if (key.startsWith(prefix) && sameSnapshot(key.substring(prefix.length), argumentsJson)) { return status }
        }
        return ""
    }

    /** The handler's own answer of one admitted local call, dispatched only after [admit] returned null. [check]
     * validates that answer, so a reply this boundary refuses is reported as the failure of the call it answered
     * rather than as the failure of a call that never happened. */
    fun invoke(provider: NativeCapabilities, function: CapabilityFunction, arguments: JSONArray, invocation: InvocationContext): Any =
        provider.dispatch(function.name, arguments, invocation)

    /** The reply check of one answered local call: the same contract schema a Binder reply crosses. */
    fun check(provider: NativeCapabilities, function: CapabilityFunction, value: Any) = provider.check(function.name, value)
}

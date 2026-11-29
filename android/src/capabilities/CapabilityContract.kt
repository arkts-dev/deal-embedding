package dev.deal.embedding.capabilities

import dev.deal.embedding.*
import org.json.JSONArray

/** Contract registration; execution is framework-internal. */
class NativeCapabilities private constructor(contract: CapabilityContract, handlers: Map<String, (JSONArray, InvocationContext) -> Any>, classification: Map<String, String>, consent: () -> String, marker: Boolean) {
    private val frozen = contract.also { it.validate() }.let { CapabilityContract.parse(it.json().toString()) }
    val contract: CapabilityContract get() = CapabilityContract.parse(frozen.json().toString())
    private val handlers = handlers.toMap()
    /** The host's read or mutating classification of each disclosed function: host disclosure, never a
     * default inside compiled policy. An unclassified function is treated as mutating, so a provider
     * that classifies nothing authorizes no read. */
    private val classification = classification.toMap()
    fun classification(): Map<String, String> = classification
    /** The provider owner's live consent for this in-process registration. Registering the provider in
     * this process is the owner's own act, so an unstated consent is granted; an owner that later
     * withdraws it states so on the next Session fact reading. */
    private val consentState = consent
    fun consent(): String = consentState().let { if (it == "granted" || it == "denied" || it == "withdrawn") it else "denied" }
    /**
     * The disclosed payload this registration publishes: the version-1 contract it registers, exactly
     * the declaration's fields, beside the host's class of each function. Discovery is the only path a
     * separately installed provider's contract reaches the consuming app, so the class travels with it
     * as host disclosure rather than as a field of the public record; a function the registration does
     * not classify is disclosed as unclassified and the consuming boundary treats it as mutating.
     */
    internal fun disclosure(): String = DisclosedContract(contract, classification).json().toString()
    constructor(contract: CapabilityContract, handlers: Map<String, (JSONArray) -> Any>, classification: Map<String, String> = emptyMap(), consent: () -> String = { "granted" }) : this(contract,handlers.mapValues { (_, handler) -> { args, _ -> handler(args) } },classification,consent,true)
    init { contract.validate(); require(handlers.keys == contract.functions.map { it.name }.toSet()); for ((name, kind) in classification) require(name in handlers.keys && kind in setOf("read", "mutating")) { "Invalid host classification: $name" } }
    internal companion object {
        fun contextual(contract: CapabilityContract, handlers: Map<String, (JSONArray, InvocationContext) -> Any>, classification: Map<String, String> = emptyMap(), consent: () -> String = { "granted" }) = NativeCapabilities(contract,handlers,classification,consent,true)
    }
    internal fun invoke(name: String, args: JSONArray, invocation: InvocationContext = InvocationContext(null)): Any =
        dispatch(name, args, invocation).also { check(name, it) }
    /** The handler's own answer of one invocation, before the contract validates the reply it produced. */
    internal fun dispatch(name: String, args: JSONArray, invocation: InvocationContext = InvocationContext(null)): Any {
        val function = frozen.functions.single { it.name == name }
        function.validateArguments(args)
        return handlers.getValue(name)(args,invocation)
    }
    /** The reply boundary of one answered call: the same schema a Binder reply crosses in the registry. */
    internal fun check(name: String, value: Any) { frozen.functions.single { it.name == name }.result.validate(value) }
}

package dev.deal.embedding

import dev.deal.embedding.capabilities.requestAuthorityFact
import dev.deal.embedding.capabilities.requestDetermination
import dev.deal.embedding.capabilities.sameSnapshot
import org.json.JSONObject
/**
 * Saved-Experience record (docs/spec-v0.9.md#execution-and-provider-workflows): the record
 * beside a saved source carries the original request (title, intent, context schema and value JSON) and the
 * compiler, pack and contract identities the pair was compiled under; a cold reopen restores that request so
 * the host's own determination is published again, and a recorded identity the shipped build does not match
 * is reported incompatible with the record left untouched.
 *
 * The record beside the source lives in Android preferences and the restore path is an Android adapter, so
 * those call sites are asserted from production source by `tests/tools/test-saved-record.py`. The decision
 * executed here is what that adapter stores, what it restores, and what the restored request publishes.
 */
private var checked = 0
private fun check(condition: Boolean, message: () -> String) {
    if (!condition) throw AssertionError(message())
    checked += 1
}
private fun refused(block: () -> Unit, code: String, message: String) {
    val failure = runCatching { block() }.exceptionOrNull() ?: throw AssertionError("$message: nothing was refused")
    val located = failure as? ProtocolFailure ?: throw AssertionError("$message: refused with ${failure.javaClass.simpleName}")
    if (located.code != code) throw AssertionError("$message: refused with ${located.code}")
    checked += 1
}

/** The identity the shipped build publishes: one imported pack, its version and digest, and the accepted contracts. */
private fun shipped(packVersion: String = "2", packDigest: String = "a1b2", contracts: String = "contracts-7") =
    SavedIdentity(packVersion, packDigest, listOf(packVersion), listOf(packDigest), contracts)

/** The manifest the production compiler writes for one accepted pair, reduced to the identity keys. */
private fun manifest(packVersion: String = "2", packDigest: String = "a1b2") = JSONObject()
    .put("imports", org.json.JSONArray()).put("providers", org.json.JSONArray())
    .put("issuedPackVersion", packVersion).put("issuedPackDigest", packDigest)
    .put("packVersions", org.json.JSONArray(listOf(packVersion))).put("packDigests", org.json.JSONArray(listOf(packDigest)))

fun main() {
    // The host froze this request when it issued it; the schema and the value JSON are the validated data
    // the context mechanism returned, not a re-encoding of the caller's text.
    val schema = """{"kind":"record","fields":[{"name":"amount","type":{"kind":"number"},"optional":false}]}"""
    val context = """{"amount":3.5,"note":"measured \u00e9 \ud83d\ude00 \ud800 end"}"""
    val request = SavedRequest("Record the value", "Record the value the operator entered", schema, context)
    val compiled = savedIdentity(manifest(), "contracts-7")
    check(compiled.packVersion == "2" && compiled.packDigest == "a1b2") { "the compiled pair's issued pack identity was not read from its manifest" }
    check(compiled.compilerVersions == listOf("2") && compiled.compilerDigests == listOf("a1b2")) { "the compiler's own pack metadata was not read from its manifest" }
    check(compiled.contracts == "contracts-7") { "the compiled pair's contract identity was not recorded" }
    check(SavedRecord(request, compiled).incompatibility(shipped()) == null) { "the shipped build refused its own identity: " + SavedRecord(request, compiled).incompatibility(shipped()) }

    // A saved record round-trips the original request and the identity it was compiled under without
    // normalizing either: a cold restore has to hand the host the same request and context bytes.
    val encoded = SavedRecord(request, compiled).encode()
    val decoded = SavedRecord.decode(encoded)
    check(decoded.request == request) { "the saved record changed the original request: " + decoded.request }
    check(decoded.request?.title == "Record the value" && decoded.request?.intent == "Record the value the operator entered") {
        "the saved record lost the request title or intent"
    }
    check(decoded.request?.contextSchema == schema) { "the saved record lost the context schema" }
    check(decoded.request?.context == context) { "the saved record changed the context value JSON: " + decoded.request?.context }
    check(decoded.identity == compiled) { "the saved record lost its compiled identity" }
    check(SavedRecord.decode(SavedRecord(null, compiled).encode()).request == null) { "a supplied Experience's record invented a request" }
    check(SavedRecord.decode(encoded).encode() == encoded) { "re-encoding the saved record changed it" }

    // Generation provenance, optional reproducible composition and the stored coverage/admission result
    // round-trip independently: invalidating the composition projection never drops requirements, evidence,
    // answers or provenance.
    val provenance = SavedProvenance(
        "[{\"id\":\"keep\",\"text\":\"Keep the value\",\"sources\":[\"request\"],\"needs\":[\"value\"],\"constraints\":[]}]",
        "{\"requestId\":\"request-1\",\"intent\":\"Record the value\",\"factIds\":[\"amount\"]}",
        "[{\"id\":\"q1\",\"optionId\":\"yes\",\"text\":null,\"defaulted\":false}]",
        "{\"requestId\":\"request-1\",\"intent\":\"Record the value\",\"factIds\":[\"amount\"],\"entries\":[],\"answers\":[]}")
    val full = SavedRecord(request, compiled, provenance, "{\"screen\":{}}", "{\"slots\":[]}",
        "{\"needs\":[],\"requirements\":[],\"revision\":\"r\",\"digest\":\"d\",\"bound\":true,\"runtime\":\"available\",\"runtimeAvailable\":true,\"runtimeReason\":\"\"}",
        "{\"revision\":\"r\",\"digest\":\"d\",\"exact\":true,\"status\":\"covered\",\"requirements\":[],\"runtime\":\"available\",\"runtimeAvailable\":true,\"runtimeReason\":\"\"}")
    val fullDecoded = SavedRecord.decode(full.encode())
    check(fullDecoded == full) { "the saved record lost its provenance, composition, coverage or admission" }
    check(fullDecoded.provenance?.requirements == provenance.requirements && fullDecoded.provenance?.evidence == provenance.evidence &&
        fullDecoded.provenance?.answers == provenance.answers && fullDecoded.provenance?.provenance == provenance.provenance) {
        "the saved record changed generation provenance"
    }
    val invalidated = SavedRecord.decode(full.encode())
    invalidated.composition = null
    invalidated.metadata = null
    val invalidatedDecoded = SavedRecord.decode(invalidated.encode())
    check(invalidatedDecoded.composition == null && invalidatedDecoded.metadata == null) { "an invalidated composition survived" }
    check(invalidatedDecoded.request == request && invalidatedDecoded.provenance == provenance) { "an incompatible text edit invalidated the original requirements or request" }
    check(invalidatedDecoded.coverage == full.coverage && invalidatedDecoded.admission == full.admission) { "composition invalidation dropped the stored coverage result" }

    // An unset optional DEAL field is transported as an empty JSON object, not a record. Reading it
    // structurally keeps absence absent instead of poisoning the saved record with a fabricated "{}".
    val emptyResult = JSONObject().put("coverage", JSONObject()).put("admission", JSONObject())
        .put("composition", "{}").put("requirements", JSONObject())
    check(optionalObjectText(emptyResult, "coverage") == null) { "an unset optional coverage object became a real record" }
    check(optionalObjectText(emptyResult, "admission") == null) { "an unset optional admission object became a real record" }
    check(optionalStringText(emptyResult, "composition") == null) { "an unset optional composition string became a real record" }
    check(optionalArrayText(emptyResult, "requirements") == null) { "an unset optional requirements array became a real record" }
    val realResult = JSONObject().put("coverage", JSONObject().put("needs", org.json.JSONArray()))
        .put("composition", "{\"screen\":{}}")
    check(optionalObjectText(realResult, "coverage") != null) { "a real optional coverage object was dropped" }
    check(optionalStringText(realResult, "composition") != null) { "a real optional composition string was dropped" }
    val poisonedRecord = SavedRecord(request, compiled, coverage = "{}", admission = "{}", composition = "{}", metadata = "{}")
    val cleanRecord = SavedRecord.decode(poisonedRecord.encode())
    check(cleanRecord.coverage == null && cleanRecord.admission == null && cleanRecord.composition == null && cleanRecord.metadata == null) {
        "an empty-object sentinel was persisted as real record data"
    }
    // The optional composition projection is trusted only for the exact accepted source digest:
    // an incompatible text edit restores neither composition nor metadata, while the original
    // provenance, coverage and admission stay authoritative.
    val acceptedDigest = sourceDigest("deal accepted", "dealui accepted")
    val editedDigest = sourceDigest("deal edited", "dealui accepted")
    check(acceptedDigest != editedDigest) { "different accepted source bytes shared a digest" }
    val gated = SavedRecord.decode(SavedRecord(request, compiled, provenance, "{\"screen\":{}}", "{\"slots\":[]}",
        full.coverage, full.admission, acceptedDigest).encode())
    check(restoredComposition(gated, acceptedDigest) == "{\"screen\":{}}") { "a current composition projection was not restored" }
    check(restoredMetadata(gated, acceptedDigest) == "{\"slots\":[]}") { "current composition metadata was not restored" }
    check(restoredComposition(gated, editedDigest) == null) { "a stale composition projection was restored" }
    check(restoredMetadata(gated, editedDigest) == null) { "stale composition metadata was restored" }
    check(gated.provenance == provenance && gated.coverage == full.coverage && gated.admission == full.admission) {
        "composition invalidation dropped requirement provenance, coverage or admission"
    }

    // A cold reopen restores the request into the prepared candidate's frozen request, and the host's own
    // determination of it is published again: one exact target and the validated argument snapshot it binds,
    // which is what compiled admission admits as the request-disclosed mutation with no confirmation at all.
    val restored = checkNotNull(SavedRecord.decode(encoded).request).frozen()
    check(restored.title == request.title && restored.intent == request.intent && restored.context == request.context && restored.contextSchema == schema) {
        "the restored frozen request does not carry the original request"
    }
    val arguments = org.json.JSONArray(listOf(3.0)).toString()
    val authority = object : RequestAuthority {
        override fun determine(request: FrozenRequest): FrozenDetermination =
            if (request.intent.contains("Record")) FrozenDetermination("host/probe/write", arguments) else FrozenDetermination.NONE
    }
    val targets = setOf("host/probe/read", "host/probe/write")
    val determined = requestDetermination("generated", restored, authority, targets)
    check(determined.target == "host/probe/write" && determined.argumentsJson == arguments) { "the restored request issued no determination: " + determined }
    val fact = requestAuthorityFact("generated", determined)
    check(fact.authorizes && fact.target == "host/probe/write") { "the restored determination published no request authority" }
    check(sameSnapshot(fact.arguments, arguments)) { "the restored determination did not bind the validated argument snapshot" }
    check(!sameSnapshot(fact.arguments, org.json.JSONArray(listOf(4.0)).toString())) { "the restored determination bound another argument snapshot" }
    // The send boundary the live Session decides with admits that call with no confirmation surface
    // configured at all, and only for the snapshot the restored determination binds.
    fun boundary(published: dev.deal.embedding.capabilities.RequestAuthorityFact) =
        dev.deal.embedding.capabilities.CapabilityCall {
            dev.deal.embedding.capabilities.CapabilityFacts(mapOf("host/probe/write" to "mutating"), emptyMap(),
                "generated", published.authorizes, published.target, published.arguments)
        }
    check(boundary(fact).admit("host/probe", "write", arguments, granted = true) == null) { "an unambiguous request-disclosed mutation did not admit without a confirmation surface" }
    check(boundary(fact).admit("host/probe", "write", org.json.JSONArray(listOf(4.0)).toString(), granted = true)?.reason == "Mutation requires host confirmation") {
        "the restored determination admitted another argument snapshot"
    }
    // The project's one determination producer re-reads the restored request, not a remembered decision: a
    // host that re-determines the request after the reopen publishes its new determination.
    val renamed = requestDetermination("generated", restored.copy(intent = "Show the value"), authority, targets)
    check(renamed == FrozenDetermination.NONE) { "a restart recalled a determination instead of re-reading the request" }
    // A supplied Experience saved under the same build restores no request, so it publishes no authority:
    // this is the defect a record without the original request carried.
    val suppliedRecord = SavedRecord.decode(SavedRecord(null, compiled).encode())
    check(suppliedRecord.request == null) { "a supplied Experience's record carried a request" }
    val restoredWithoutRequest = requestAuthorityFact("generated", requestDetermination("generated", suppliedRecord.request?.frozen(), authority, targets))
    check(!restoredWithoutRequest.authorizes) { "a record without the original request published request authority" }
    check(boundary(restoredWithoutRequest).admit("host/probe", "write", arguments, granted = true)?.reason == "Mutation requires host confirmation") { "a record without the original request admitted a request-disclosed mutation" }
    check(!requestAuthorityFact("supplied", determined).authorizes) { "a supplied Experience inherited request authority" }

    // A recorded identity the shipped build does not match is reported before anything is compiled or
    // mounted, and the record is not rewritten or migrated by the verdict.
    val restore = SavedRecord(request, compiled)
    val version = restore.incompatibility(shipped(packVersion = "1", packDigest = "a1b2"))
    check(version != null && version.contains("pack version")) { "a stored pack version was not reported incompatible: " + version }
    val digest = restore.incompatibility(shipped().copy(packDigest = "ffff"))
    check(digest != null && digest.contains("pack digest")) { "a stored pack digest was not reported incompatible: " + digest }
    val compilerVersion = restore.incompatibility(compiled.copy(compilerVersions = listOf("1")))
    check(compilerVersion != null && compilerVersion.contains("compiler pack versions")) { "a stored compiler pack version was not reported incompatible: " + compilerVersion }
    val compilerDigest = restore.incompatibility(compiled.copy(compilerDigests = listOf("ffff")))
    check(compilerDigest != null && compilerDigest.contains("compiler pack digests")) { "a stored compiler pack digest was not reported incompatible: " + compilerDigest }
    val contracts = restore.incompatibility(shipped(contracts = "contracts-8"))
    check(contracts != null && contracts.contains("contract identity")) { "a stored contract identity was not reported incompatible: " + contracts }
    check(SavedRecord.decode(encoded) == restore) { "a reported incompatibility rewrote the saved record" }
    check(SavedRecord.decode(encoded).encode() == encoded) { "a reported incompatibility migrated the saved record" }
    // A record that records nothing, an unreadable one and one from another record version each state no
    // compatibility, so they are reported instead of being compiled against the shipped vocabulary.
    val unrecorded = SavedIdentity.parse(JSONObject())
    check(SavedRecord(null, unrecorded).incompatibility(shipped()) != null) { "a record with no identity was read as compatible" }
    refused({ SavedRecord.decode("""{"version":1}""") }, "INCOMPATIBLE_SOURCE", "a record with no identity")
    refused({ SavedRecord.decode("""{"version":9,"identity":${compiled.json()}}""") }, "INCOMPATIBLE_SOURCE", "a record of an unknown version")
    refused({ SavedRecord.decode("not json") }, "INCOMPATIBLE_SOURCE", "an unreadable record")
    // A compiled pair that records no issued pack identity cannot be saved with a compatibility verdict.
    refused({ savedIdentity(JSONObject().put("packVersions", org.json.JSONArray()), "contracts-7") }, "ADMISSION_PACK", "a pair without a pack identity")
    // The contract identity is the accepted contract set, not the order the registry disclosed it in: a
    // restart that re-discloses the identical contracts in another order restores its saved sources, while
    // a changed contract is a different vocabulary.
    fun contract(module: String) = CapabilityContract(module, "Reads one value",
        listOf(CapabilityFunction("read", "Read one value", emptyList(), WireType("boolean"))), 1)
    val alpha = contract("host/alpha")
    val beta = contract("host/beta")
    check(contractsIdentity(listOf(alpha, beta)) == contractsIdentity(listOf(beta, alpha))) { "the contract identity depended on the disclosure order" }
    check(contractsIdentity(listOf(alpha, beta)) != contractsIdentity(listOf(alpha))) { "the contract identity ignored an accepted contract" }
    check(SavedRecord(request, compiled.copy(contracts = contractsIdentity(listOf(alpha)))).incompatibility(shipped(contracts = contractsIdentity(listOf(beta)))) != null) { "a changed contract set was read as compatible" }

    println("saved record: $checked checks passed")
}

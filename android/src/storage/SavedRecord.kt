package dev.deal.embedding

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * The identity a saved source was compiled under: the issued pack the compiler compiled against
 * (`issuedPackVersion`, `issuedPackDigest`), the compiler's own pack metadata for the pair
 * (`packVersions`, `packDigests`) and the contract catalogue it was bound to. The compiled manifest
 * records the first four; the accepted contracts are hashed by the embedding. Saved-source compatibility
 * is decided by comparing this value with the shipped build's own identity, never by recompiling the
 * source against whatever vocabulary happens to be installed.
 */
internal data class SavedIdentity(
    val packVersion: String,
    val packDigest: String,
    val compilerVersions: List<String>,
    val compilerDigests: List<String>,
    val contracts: String,
) {
    fun json(): JSONObject = JSONObject().put("packVersion", packVersion).put("packDigest", packDigest)
        .put("compilerVersions", JSONArray(compilerVersions)).put("compilerDigests", JSONArray(compilerDigests))
        .put("contracts", contracts)

    companion object {
        /** A record whose identity is absent or partial states no identity to compare; the empty value
         *  never equals the shipped one, so such a record is reported incompatible instead of trusted. */
        fun parse(value: JSONObject): SavedIdentity = SavedIdentity(
            value.optString("packVersion", ""), value.optString("packDigest", ""),
            strings(value, "compilerVersions"), strings(value, "compilerDigests"), value.optString("contracts", ""))
    }
}

/** The original request a saved Experience consumed, exactly as the host issued it: the frozen request's
 *  title, intent, context schema and context value JSON. A supplied Experience consumed none. */
internal data class SavedRequest(val title: String, val intent: String, val contextSchema: String, val context: String) {
    fun json(): JSONObject = JSONObject().put("title", title).put("intent", intent)
        .put("contextSchema", contextSchema).put("context", context)

    /** The frozen request the prepared candidate carries, so compiled admission re-reads the same
     *  determination a live Experience published before it was closed. */
    fun frozen(): FrozenRequest = FrozenRequest(title, intent, context, contextSchema)

    companion object {
        fun of(request: FrozenRequest): SavedRequest =
            SavedRequest(request.title, request.intent, request.contextSchema, request.context)
    }
}

/**
 * The saved Experience's compatibility record: the original request/context it consumed beside the
 * compiler, pack and contract identities its accepted source pair was compiled under. It is data only:
 * the decision that compares it with the shipped build is [incompatibility], and neither outcome rewrites,
 * migrates or deletes the record or the source beside it.
 */
internal data class SavedRecord(val request: SavedRequest?, val identity: SavedIdentity) {
    fun encode(): String = JSONObject().put("version", RECORD_VERSION).put("identity", identity.json())
        .also { root -> request?.let { root.put("request", it.json()) } }.toString()

    /**
     * Null when the saved source may be restored under [shipped]; otherwise the located reason it is
     * incompatible. A mismatch is reported before the saved bytes are decoded, compiled or mounted: the
     * pair is never compiled against a different vocabulary, rewritten or migrated, and nothing mounts.
     */
    fun incompatibility(shipped: SavedIdentity): String? = when {
        identity.packVersion != shipped.packVersion ->
            "pack version ${identity.packVersion.ifEmpty { "unrecorded" }} differs from the shipped ${shipped.packVersion}"
        identity.packDigest != shipped.packDigest -> "saved source pack digest differs from the shipped pack"
        identity.compilerVersions != shipped.compilerVersions ->
            "saved source compiler pack versions differ from the shipped vocabulary"
        identity.compilerDigests != shipped.compilerDigests ->
            "saved source compiler pack digests differ from the shipped vocabulary"
        identity.contracts != shipped.contracts ->
            "saved source contract identity differs from the accepted contracts"
        else -> null
    }

    companion object {
        const val RECORD_VERSION = 1

        /** A record the embedding cannot read states no compatibility: it is reported, never repaired. */
        fun decode(value: String): SavedRecord {
            val root = try {
                JSONObject(value)
            } catch (error: org.json.JSONException) {
                throw ProtocolFailure("INCOMPATIBLE_SOURCE", "Saved record is unreadable: it is not JSON")
            }
            if (root.optInt("version", -1) != RECORD_VERSION) {
                throw ProtocolFailure("INCOMPATIBLE_SOURCE", "Saved record is incompatible: unknown saved-record version")
            }
            val identity = root.optJSONObject("identity")
                ?: throw ProtocolFailure("INCOMPATIBLE_SOURCE", "Saved record is incompatible: it records no compiler, pack and contract identity")
            return SavedRecord(root.optJSONObject("request")?.let { saved ->
                SavedRequest(saved.optString("title", ""), saved.optString("intent", ""),
                    saved.optString("contextSchema", ""), saved.optString("context", ""))
            }, SavedIdentity.parse(identity))
        }
    }
}

/** The identity the compiled manifest of one accepted pair records, beside the contracts it was bound to. */
internal fun savedIdentity(manifest: JSONObject, contracts: String): SavedIdentity {
    val version = manifest.optString("issuedPackVersion", "")
    val digest = manifest.optString("issuedPackDigest", "")
    if (version.isEmpty() || digest.isEmpty()) {
        throw ProtocolFailure("ADMISSION_PACK", "Compiled pair records no issued pack identity")
    }
    return SavedIdentity(version, digest, strings(manifest, "packVersions"), strings(manifest, "packDigests"), contracts)
}

/** The same identity read from the compiled pair's own admission manifest. */
internal fun savedIdentity(output: File, contracts: String): SavedIdentity =
    savedIdentity(JSONObject(File(output, "admission.json").readText()), contracts)

/**
 * The identity of the accepted contract set a pair was compiled against. The set, not the order the
 * registry happened to disclose it in: the same catalogue is the same vocabulary whichever provider was
 * listed first, so a restart that re-discloses the identical contracts restores its saved sources.
 */
internal fun contractsIdentity(contracts: List<CapabilityContract>): String {
    val canonical = contracts.map { contract -> canonicalJson(contract.json()) }.sorted().joinToString("\u0000")
    return java.security.MessageDigest.getInstance("SHA-256").digest(canonical.toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it) }
}

private fun strings(value: JSONObject, key: String): List<String> =
    value.optJSONArray(key)?.let { array -> (0 until array.length()).map { index -> array.getString(index) } } ?: emptyList()

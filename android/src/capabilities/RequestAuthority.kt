package dev.deal.embedding.capabilities

import dev.deal.embedding.FrozenDetermination
import dev.deal.embedding.FrozenRequest
import dev.deal.embedding.RequestAuthority
import java.math.BigDecimal
import org.json.JSONArray
import org.json.JSONObject

/** The request-authority fact one Session publishes: whether the Experience's frozen request determined
 *  this Session, and the exact target and validated argument snapshot it bound when it did. */
internal class RequestAuthorityFact(val authorizes: Boolean, val target: String, val arguments: String) {
    companion object { val NONE = RequestAuthorityFact(false, "", "") }
}

/**
 * Structural equality of two JSON argument snapshots. The host records a determination's validated
 * arguments through org.json's canonical writer, while the generated source publishes the string its own
 * `JSON.stringify` produces, so the same snapshot arrives in another key order or another number spelling
 * (`[{"a":2,"b":1}]` against `[{"b":1,"a":2}]`, `[1E-7]` against `[1e-7]`). Comparing the text would
 * refuse the very snapshot the host validated, so the decision compares the parsed values: numbers by
 * value, arrays element-wise and records by the same key set.
 */
internal fun sameSnapshot(left: String, right: String): Boolean {
    if (left == right) return true
    val first = runCatching { JSONArray(left) }.getOrNull() ?: return false
    val second = runCatching { JSONArray(right) }.getOrNull() ?: return false
    return sameValue(first, second)
}

private fun jsonNull(value: Any?): Any? = if (value === JSONObject.NULL) null else value

private fun sameValue(left: Any?, right: Any?): Boolean = when {
    left is JSONArray && right is JSONArray ->
        left.length() == right.length() && (0 until left.length()).all { sameValue(jsonNull(left.opt(it)), jsonNull(right.opt(it))) }
    left is JSONObject && right is JSONObject -> {
        val keys = left.keys().asSequence().toSet()
        keys == right.keys().asSequence().toSet() && keys.all { sameValue(jsonNull(left.opt(it)), jsonNull(right.opt(it))) }
    }
    // A validated snapshot carries finite numbers, so the exact decimal spelling a codec chose never
    // decides the comparison; `1` and `1.0` are the same validated argument.
    left is Number && right is Number -> BigDecimal(left.toString()).compareTo(BigDecimal(right.toString())) == 0
    left is String && right is String -> left == right
    left is Boolean && right is Boolean -> left == right
    left == null && right == null -> true
    else -> false
}

/** The one publication rule of the determination: only a generated Experience whose host issued a
 *  determination authorizes a request-disclosed mutation, and the published fact names exactly the target
 *  and validated argument snapshot the host bound. Every other Session publishes no authority. */
internal fun requestAuthorityFact(origin: String, determination: FrozenDetermination): RequestAuthorityFact {
    if (origin != "generated" || determination.target.isEmpty()) { return RequestAuthorityFact.NONE }
    return RequestAuthorityFact(true, determination.target, determination.argumentsJson)
}

/** The one producer of the published determination: the host's own determination of the request the
 *  Experience consumed, accepted only when it names an exact target the accepted contracts disclose. An
 *  Experience with no frozen request (supplied, catalogue or cold-restored), an abstaining host and a
 *  target no contract discloses each determine nothing, so a mutation they would make needs the host
 *  confirmation like any other ambiguous one. */
internal fun requestDetermination(origin: String, request: FrozenRequest?, authority: RequestAuthority?, disclosed: Set<String>): FrozenDetermination {
    if (origin != "generated" || request == null || authority == null) { return FrozenDetermination.NONE }
    val named = authority.determine(request)
    if (named.target.isEmpty() || !disclosed.contains(named.target)) { return FrozenDetermination.NONE }
    return named
}

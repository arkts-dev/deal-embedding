package dev.deal.embedding

import org.json.JSONArray
import org.json.JSONObject

/**
 * The one canonical spelling of issued JSON data: object keys sorted, arrays in their own order and
 * primitive values exact, so two equal values of this program have one digest. The catalogue revision the
 * generation lane compares and the contract identity a saved record carries are both computed with it, and
 * neither re-spells a value on its own.
 */
internal fun canonicalJson(value: Any?): String = when (value) {
    is JSONObject -> value.keys().asSequence().toList().sorted().joinToString(",", "{", "}") { key -> JSONObject.quote(key) + ":" + canonicalJson(value.get(key)) }
    is JSONArray -> (0 until value.length()).joinToString(",", "[", "]") { canonicalJson(value.get(it)) }
    null, JSONObject.NULL -> "null"
    is String -> JSONObject.quote(value)
    else -> value.toString()
}

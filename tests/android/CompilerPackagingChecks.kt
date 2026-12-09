package dev.deal.cutover.tests

import android.content.Context
import dev.deal.embedding.*

/** Exercises the installed compiler through public APIs, not host-JVM class metadata. */
internal fun checkCompilerPackaging(context: Context): String {
    val source = """
export class AppState { value: number; }
export class Change { value: number; }
export function initialState(): AppState { return {value: 1}; }
// @ui-update
export function change(state: AppState, action: Change): AppState { return {value: action.value}; }
export function bridgePersistedState(state: AppState): Record<string, unknown> {
  let result: Record<string, unknown> = {}; result["value"] = state.value; return result;
}
export function bridgeRestoredState(source: Record<string, unknown>): AppState {
  return {value: (source["value"] as number)};
}
""".trimIndent()
    val view = """
import * as app from "./experience";
import * as ui from "./platform.dealui-pack";
// @ui-root
export view Panel(state: app.AppState): View {
  ui.Column() {
    ui.NumberField(label: "Value", value: state.value, minimum: 0, maximum: 99,
      onChange: action app.Change {value: payload})
    ui.NumberText(value: state.value)
  }
}
""".trimIndent()
    // No inference: this is a supplied-source compiler/runtime regression, not scenario acceptance.
    Embedding.open(context, EmbeddingConfig("compiler-packaging-" + java.util.UUID.randomUUID(),
        GenerationGatewayConfig("http://127.0.0.1:1/generate", "fixture"), retainState = true, target = "screen")).use { api ->
        val experience = api.load("Compiler packaging", Source(source, view))
        try {
            val session = api.run(experience)
            try {
                val before = api.next(session, "").snapshot
                check(before.fault.isEmpty()) { before.fault }
                fun hasValue(tree: org.json.JSONObject, value: Double) = ViewTree.nodes(tree).any {
                    it.optString("component").substringAfterLast('.') == "NumberText" && ViewTree.number(it, "value") == value
                }
                check(hasValue(before.tree, 1.0)) { "Missing initial result: ${before.tree}" }
                val input = ViewTree.nodes(before.tree).single { it.optString("component").substringAfterLast('.') == "NumberField" }
                api.dispatch(session, ViewTree.actionSlot(input)!!, "9")
                val after = api.next(session, "").snapshot
                check(after.fault.isEmpty() && after.version > before.version && hasValue(after.tree, 9.0)) {
                    "Compiled edit not committed: ${after.json()}"
                }
            } finally { api.close(session) }
            val reopened = api.run(experience)
            try {
                val restored = api.next(reopened, "").snapshot
                check(restored.fault.isEmpty()) { restored.fault }
                check(ViewTree.nodes(restored.tree).any {
                    it.optString("component").substringAfterLast('.') == "NumberText" && ViewTree.number(it, "value") == 9.0
                }) { "Edited value was not restored: ${restored.tree}" }
            } finally { api.close(reopened) }
        } finally { api.forget(experience) }
    }
    return "PASS: installed checked-source compiler, mounted Session, edited and reopened result; no inference"
}

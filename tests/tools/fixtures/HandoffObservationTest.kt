package dev.deal.embedding.observation

import dev.deal.embedding.ObservationStore
import dev.deal.embedding.discovery.HandoffObservation
import org.json.JSONObject
import java.io.File
import java.nio.file.Files

/**
 * The discovery handoff's observation correlation of spec v0.8 "Discovery handoff" and "Trace accessors",
 * asserted from the contract rather than from the implementation: the admission event that issues the
 * Request is recorded under the issued request trace, so the public filter
 * `events(requestTrace(request), ...)` returns the admission together with the generation the Request
 * starts, while the discovery operation's own trace never carries the admission.
 *
 * The trace and the declared target of the admission are production code (`HandoffObservation`), and the
 * selection is the production store (`ObservationStore.events`). The generation the Request starts is the
 * record the embedding writes through the trace the compiled controller handed the generation mechanism,
 * which is exactly `requestTrace(request)`; the retained line that stands in for it here carries that trace.
 * Only the sink that appends the retained lines is supplied by this fixture, because the sink is the one
 * part of the observation path that needs a device.
 */

private val created = mutableListOf<File>()

/** The retained line format the caller of the store owns; this fixture appends what the sink would. */
private class Sink(private val file: File) {
    private var sequence = 0
    fun write(trace: String, stage: String, outcome: String, target: String) {
        sequence++
        file.appendText(
            JSONObject().put("trace", trace).put("stage", stage).put("outcome", outcome).put("target", target)
                .put("sequence", sequence).put("time", "1700000000000").put("elapsed", "1")
                .put("durationMs", 0).put("version", 0).put("bytes", 0).toString() + "\n"
        )
    }
}

private fun traceOf(line: String): String? = JSONObject(line).optString("trace")

private fun stageOf(line: String): String = JSONObject(line).getString("stage")

private fun store(): Pair<File, Sink> {
    val directory = Files.createTempDirectory("handoff-observation").toFile().also { created.add(it) }
    File(directory, "events.jsonl").writeText("")
    return directory to Sink(File(directory, "events.jsonl"))
}

fun main() {
    // Two traces are in play: the discovery operation's own run and the trace issued with the Request the
    // handoff issues. They differ, so a record written under one is never selected by the other.
    val requestTrace = "protocol-application-42"
    val operationTrace = "protocol-application-8"
    check(requestTrace != operationTrace) { "the two traces under test must be distinct values" }

    val (directory, sink) = store()
    sink.write(operationTrace, "opportunity", "started", "On-device")
    // The admission that issued the Request: production decides its trace, stage, outcome and target.
    HandoffObservation(requestTrace, operationTrace).record(sink::write)
    // The generation the Request starts, recorded under the trace the controller handed the mechanism.
    sink.write(requestTrace, "request", "started", "")

    val retained = ObservationStore(directory)
    val issued = retained.events(requestTrace, "", 200, ::traceOf)
    check(issued.lines.map(::stageOf) == listOf("opportunity-handoff", "request")) { "the request trace must select the admission and the generation it starts" }
    check(!issued.incomplete) { "the correlation evidence must be a complete page, never recording loss" }
    val admission = JSONObject(issued.lines.first())
    check(admission.getString("trace") == requestTrace) { "the admission event carries the issued request trace" }
    check(admission.getString("stage") == HandoffObservation.STAGE && admission.getString("outcome") == HandoffObservation.OUTCOME) { "the admission event keeps its declared stage and outcome" }
    check(admission.getString("target") == HandoffObservation.TARGET) { "the admission target stays the declared target value" }
    check(admission.getString("target") != requestTrace && admission.getString("target") != operationTrace) { "the admission target never carries a trace identity" }

    // The discovery operation's own stream keeps no copy of the admission: one event, one trace.
    val operation = retained.events(operationTrace, "", 200, ::traceOf)
    check(operation.lines.map(::stageOf) == listOf("opportunity")) { "the discovery operation's own trace must never carry the admission" }
    check(retained.events("", "", 200, ::traceOf).lines.size == 3) { "an empty trace must still select every retained event" }

    // A stopped embedding can no longer name the request trace: the admission is still recorded, under the
    // operation's own trace, so the event that issued the Request is never dropped from the record.
    val (fallbackDirectory, fallbackSink) = store()
    HandoffObservation("", operationTrace).record(fallbackSink::write)
    val fallback = ObservationStore(fallbackDirectory).events(operationTrace, "", 200, ::traceOf)
    check(fallback.lines.map(::stageOf) == listOf("opportunity-handoff")) { "an unavailable request trace keeps the admission on the operation's own trace" }
    check(JSONObject(fallback.lines.first()).getString("target") == HandoffObservation.TARGET) { "the fallback admission keeps the declared target value" }

    created.forEach { it.deleteRecursively() }
    println(
        "discovery handoff observation: the issued request trace selects the admission and the generation " +
            "it starts, the operation's own trace carries neither, and the admission target stays the " +
            "declared target"
    )
}

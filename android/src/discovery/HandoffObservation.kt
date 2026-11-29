package dev.deal.embedding.discovery

/**
 * The observation record of one admitted discovery handoff.
 *
 * Admission issues the Request, and the issued request trace is the correlation for the admission event
 * and for the generation that Request starts (spec "Discovery handoff", "Trace accessors"). This record is
 * therefore written under that trace and never under the discovery operation's own run, so a host filtering
 * the retained events by `requestTrace(request)` receives the admission together with the generation it
 * starts. [target] keeps its declared meaning - what the operation targeted - instead of carrying an
 * identity: the admission issued a Request, so the Request is its target.
 *
 * The mechanism supplies encoding and transport only. Stage, outcome and trace are the correlation the
 * compiled discovery and handoff rules already decided, so this record holds no policy of its own and
 * [record] hands them to the one logger unchanged.
 */
internal class HandoffObservation(requestTrace: String, operationTrace: String) {
    /**
     * The trace this admission is recorded under: the issued Request's trace. A stopped embedding that can
     * no longer name it keeps the admission as evidence under the discovery operation's own trace instead
     * of dropping the event that issued the Request.
     */
    val trace: String = requestTrace.ifEmpty { operationTrace }

    /** Write the one admission record through [write], which records it under [trace]. */
    internal fun record(write: (trace: String, stage: String, outcome: String, target: String) -> Unit) =
        write(trace, STAGE, OUTCOME, TARGET)

    internal companion object {
        const val STAGE = "opportunity-handoff"
        const val OUTCOME = "admitted"
        /** The declared target of this event: the Request the admission issued. */
        const val TARGET = "Request"
    }
}

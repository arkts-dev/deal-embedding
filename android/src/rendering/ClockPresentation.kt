package dev.deal.embedding

/**
 * The shared time presentation at the ClockText site.
 *
 * `minutes` is the spec's minute of day (0-1439), so it is painted as the `HH:MM` reading of that
 * instant with the node's declared affixes and never as the bare minute count: ClockText and
 * TimeField are two consumers of one time domain and paint it with the same rule. No locale,
 * calendar, grouping or unit conversion applies, so identical minutes paint identically everywhere.
 */
internal object ClockPresentation {
    fun text(minutes: Double, prefix: String, suffix: String): String =
        prefix + DraftConversion.timeText(minutes) + suffix
}

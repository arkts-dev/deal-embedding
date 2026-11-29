package dev.deal.embedding

/** The typography a text family value paints. */
internal enum class TextRole { BODY, DISPLAY, TITLE, HEADING, CAPTION, EYEBROW, METRIC }

/** One text family value's painted presentation: its typography and its colour role. */
internal data class TextPaint(val role: TextRole, val tone: Tone)

/** A Section's declared presentation: its title's typography and the tone the section carries. */
internal data class SectionPaint(val title: TextRole, val tone: Tone)

/** The spacing one list family value paints, in dp: the container's gap and a row's own inset. */
internal data class ListPaint(val gap: Int, val inset: Int)

/** The treatment an AppTheme style paints its children on. */
internal data class ThemePaint(val gap: GapToken, val inset: Boolean, val tone: Tone)

/** The emphasis a Button, Cell or IconButton style paints. */
internal enum class ControlEmphasis { FILLED, OUTLINED, QUIET }

/** A control's declared presentation: its emphasis and the tone it carries. */
internal data class ControlPaint(val emphasis: ControlEmphasis, val tone: Tone)

/** How an ActionBar arranges its children. */
internal enum class BarArrangement { START, CENTER, END, SPREAD }

/** How a Surface paints behind its shapes: its own declared size, the full width, or nothing. */
internal enum class SurfaceFill { DEFAULT, FILL, CLEAR }

/**
 * The painted presentation of every declared style family value.
 *
 * [StyleFamilies] decides which value a declaration paints and style never faults. A value a family
 * declares is never painted as the component's body or default presentation: each value names the
 * typography, the colour role, the spacing, the arrangement or the background this renderer paints for
 * it, so a migrated caption, a notice's muted or warning style, an invalid-draft reason's danger style,
 * a declared card tone and a declared app accent all reach the drawing instead of being dropped. An
 * empty style stays empty and paints the component's own base presentation, which is the absence the
 * declaration itself expresses.
 */
internal object PaintStyles {
    /** The renderer's one colour grammar, shared with the graphics shapes. */
    private val colour = Regex("#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?")

    /**
     * A text family value's presentation. The typography roles keep a caption, a display line, a title,
     * a heading, an eyebrow and a metric distinct from body, and the tone roles keep a notice's muted or
     * warning style and an invalid-draft reason's danger style distinct from it. A value that names no
     * typography keeps the component's own [base] role, so `NumberText` paints its metric presentation in
     * every tone and a heading stays the heading in the warning tone.
     */
    fun text(component: String, style: String, base: TextRole = TextRole.BODY): TextPaint {
        val value = StyleFamilies.resolve(component, style)
        val role = when (value) {
            "display" -> TextRole.DISPLAY
            "title" -> TextRole.TITLE
            "heading" -> TextRole.HEADING
            "caption" -> TextRole.CAPTION
            "eyebrow" -> TextRole.EYEBROW
            "metric" -> TextRole.METRIC
            else -> base
        }
        val tone = when (value) {
            "eyebrow" -> Tone.ACCENT
            "muted" -> Tone.MUTED
            "success" -> Tone.SUCCESS
            "warning" -> Tone.WARNING
            "danger" -> Tone.DANGER
            else -> Tone.NONE
        }
        return TextPaint(role, tone)
    }

    /**
     * The colour role a tone family value paints: the common family's six values, a Card's five, a
     * control's named tones and a quiet control. A value that names no tone - a container's `default`,
     * a Card's `surface`, a grid's gap or a list's spacing - keeps the painter's own presentation.
     */
    fun tone(component: String, style: String): Tone = when (StyleFamilies.resolve(component, style)) {
        "accent", "primary" -> Tone.ACCENT
        "surface" -> Tone.SURFACE
        "success" -> Tone.SUCCESS
        "warning" -> Tone.WARNING
        "danger" -> Tone.DANGER
        "muted", "quiet" -> Tone.MUTED
        else -> Tone.NONE
    }

    /**
     * A Section's presentation: `content` keeps the section heading, `hero` promotes it to the display
     * line in the accent tone, `summary` and `supporting` step it down to the title and the caption in
     * the muted tone, and `warning` keeps the section heading in the warning tone.
     */
    fun section(style: String): SectionPaint = when (StyleFamilies.resolve("Section", style)) {
        "hero" -> SectionPaint(TextRole.DISPLAY, Tone.ACCENT)
        "summary" -> SectionPaint(TextRole.TITLE, Tone.MUTED)
        "supporting" -> SectionPaint(TextRole.CAPTION, Tone.MUTED)
        "warning" -> SectionPaint(TextRole.HEADING, Tone.WARNING)
        else -> SectionPaint(TextRole.HEADING, Tone.NONE)
    }

    /**
     * The spacing a list family value paints: the group's gap between rows and a row's own inset.
     * `compact` closes the gap and tightens the row, `comfortable` opens both, `default` is the base.
     */
    fun list(component: String, style: String): ListPaint = when (StyleFamilies.resolve(component, style)) {
        "compact" -> ListPaint(gap = 0, inset = 8)
        "comfortable" -> ListPaint(gap = 12, inset = 20)
        else -> ListPaint(gap = 4, inset = 14)
    }

    /**
     * The treatment an AppTheme style paints its children on: `clean` is the plain column, `soft` sets
     * them on the theme surface, `expressive` on the accent container, `editorial` opens the screen gap
     * without a surface, `technical` closes the gap without one, and `playful` sets them on the theme
     * surface with the screen gap.
     */
    fun theme(style: String): ThemePaint = when (StyleFamilies.resolve("AppTheme", style)) {
        "soft" -> ThemePaint(GapToken.GROUP, inset = true, Tone.SURFACE)
        "expressive" -> ThemePaint(GapToken.GROUP, inset = true, Tone.ACCENT)
        "editorial" -> ThemePaint(GapToken.SCREEN, inset = false, Tone.NONE)
        "technical" -> ThemePaint(GapToken.TIGHT, inset = false, Tone.NONE)
        "playful" -> ThemePaint(GapToken.SCREEN, inset = true, Tone.SURFACE)
        else -> ThemePaint(GapToken.GROUP, inset = false, Tone.NONE)
    }

    /** Header's declared placement: `center` centers the header, every other value starts it. */
    fun header(style: String): Boolean = StyleFamilies.resolve("Header", style) == "center"

    /** The declared ActionBar arrangement. */
    fun actionBar(style: String): BarArrangement = when (StyleFamilies.resolve("ActionBar", style)) {
        "center" -> BarArrangement.CENTER
        "end" -> BarArrangement.END
        "spread" -> BarArrangement.SPREAD
        else -> BarArrangement.START
    }

    /** Stage's declared floor: `floor` paints the shared surface the transforms stand on. */
    fun stageFloor(style: String): Boolean = StyleFamilies.resolve("Stage", style) == "floor"

    /** The background a Surface style paints behind its shapes. */
    fun surfaceFill(style: String): SurfaceFill = when (StyleFamilies.resolve("Surface", style)) {
        "fill" -> SurfaceFill.FILL
        "clear" -> SurfaceFill.CLEAR
        else -> SurfaceFill.DEFAULT
    }

    /**
     * A Button, Cell or IconButton's presentation: `secondary` is the outlined control, `quiet` the
     * label-only one, `success` and `danger` the tonal ones, and `primary` or an empty style the filled
     * control the component paints without a style.
     */
    fun control(component: String, style: String): ControlPaint =
        when (StyleFamilies.resolve(component, style)) {
            "secondary" -> ControlPaint(ControlEmphasis.OUTLINED, Tone.NONE)
            "quiet" -> ControlPaint(ControlEmphasis.QUIET, Tone.NONE)
            "success" -> ControlPaint(ControlEmphasis.FILLED, Tone.SUCCESS)
            "danger" -> ControlPaint(ControlEmphasis.FILLED, Tone.DANGER)
            else -> ControlPaint(ControlEmphasis.FILLED, Tone.NONE)
        }

    /**
     * The colour role an IconButton's icon paints. `quiet` is the label-only muted role, `success` and
     * `danger` paint their own role, the declared `primary` role paints the accent, and an empty style
     * keeps the component's base presentation instead of the value it only falls back to. `secondary`
     * keeps the base content role because its declared presentation is the outlined control the painter
     * draws around the icon, which [control] decides.
     */
    fun iconTone(style: String): Tone {
        val control = control("IconButton", style)
        return when {
            control.emphasis == ControlEmphasis.QUIET -> Tone.MUTED
            control.emphasis == ControlEmphasis.OUTLINED -> Tone.NONE
            control.tone != Tone.NONE -> control.tone
            style.isEmpty() -> Tone.NONE
            else -> Tone.ACCENT
        }
    }

    /**
     * The declared `AppTheme.primary` override as an ARGB colour, or null when the declaration names no
     * colour. A value outside the renderer's colour grammar names no colour at all, exactly as an empty
     * value does, so the theme keeps the host's own primary instead of a colour nobody declared.
     */
    fun primary(value: String): Int? {
        if (!colour.matches(value)) return null
        val hex = value.substring(1)
        val rgb = hex.substring(0, 6).toLong(16)
        val alpha = if (hex.length == 8) hex.substring(6, 8).toLong(16) else 255L
        return ((alpha shl 24) or rgb).toInt()
    }
}

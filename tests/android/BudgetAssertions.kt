package dev.deal.cutover.tests

import org.json.JSONObject

/**
 * Observe the Budget outcome through the specification's numeric presentation.
 *
 * The signed committed-minus-approved difference must be a typed number (`kind` "number")
 * on a specification numeric component (`ui.NumberText`, `ui.NumberStat` or
 * `ui.NumberListItem`), identified by its own label/prefix/suffix or by the label directly
 * above it. The over/under/equal classification must be a typed string published for that
 * difference: on the typed result node itself, or on another node that states exactly that one
 * classification. The specification mandates the state, not that the number and its state share
 * a node, so a split presentation states the outcome as well as a combined one, and a string that
 * lists several states (a legend) states none of them.
 *
 * A legacy `ui.Money` tree or an `ui.Text` spelling such as "Difference: 1750 EUR cents" is
 * a located acceptance failure: rendered text never substitutes for the typed value the
 * acceptance contract requires. No arithmetic is inferred here.
 */
internal object BudgetAssertions {
    private val classifications = listOf("Over","Under","Equal")
    private val statusProps = setOf("status","state","supporting","suffix","prefix","label","text")
    private val differenceMarkers = listOf("difference")

    fun result(tree: JSONObject, minorUnits: Long, status: String) {
        val (node,value) = ViewTree.unique("budget.difference",tree,differenceMarkers,ViewTree.NUMERIC,
            "the committed-minus-approved difference is not a typed number on ui.NumberText/ui.NumberStat/ui.NumberListItem")
        check(value == minorUnits.toDouble()) { "Wrong signed Budget difference: $value, expected $minorUnits EUR cents" }
        val own = ViewTree.props(node).filter { it.optString("kind") == "string" && it.optString("name") in statusProps }.map { it.optString("stringValue") }
        val split = splitStatuses(tree,node)
        check(own.any { classification(it).equals(status,true) } || split.contains(status)) {
            "Budget status $status is not a typed string on the typed difference result or on another node stating that one classification: own=$own published=$split"
        }
        val published = ViewTree.nodes(tree).filter { it !== node }.flatMap { other ->
            // A visible result banner keeps the classification in its own title; message prose
            // need not repeat it. Other nodes publish a classification in status/title/text fields.
            // The classification must be the banner result, not a heading in another panel.
            val own = if (ViewTree.component(other) == "InsetBanner") ViewTree.props(other).filter { it.optString("kind") == "string" && it.optString("name") in setOf("title","status") }.map { it.optString("stringValue") }
                else ViewTree.props(other).filter { it.optString("kind") == "string" }.map { it.optString("stringValue") }
            val independentlyMarked = ViewTree.ownMarkers(other).any { it.contains("difference",true) || it.contains("budget",true) || it.contains("reconcil",true) }
                || (ViewTree.component(other)=="InsetBanner" && ViewTree.parent(tree,other)?.let{parent->ViewTree.ownMarkers(parent).any{it.contains("reconcil",true)}}==true)
            if (!independentlyMarked) emptyList()
            else ViewTree.props(other).filter { it.optString("kind") == "string" && it.optString("name") in (statusProps + setOf("title","message")) }.map { it.optString("stringValue") }
                .ifEmpty { if(ViewTree.component(other)=="InsetBanner") own else emptyList() }
        }
        val conflicting = published.filter { value -> classifications.any { !it.equals(status,true) && classification(value).equals(it,true) } }
        check(conflicting.isEmpty()) { "Conflicting Budget statuses published: $conflicting" }
    }

    /**
     * An invalid draft publishes no derived difference, no spelled difference and no classification: the
     * spec makes an invalid result null and unready, and Budget performs no provider read that could expire,
     * so a retained current value or a retained classification here is a located failure rather than a
     * stale display.
     */
    fun withdrawn(tree: JSONObject) {
        val typed = ViewTree.numbers(tree,differenceMarkers,ViewTree.NUMERIC)
        check(typed.isEmpty()) { "Invalid draft kept a typed Budget difference: ${typed.map { it.second }}" }
        val legacy = ViewTree.nodes(tree).filter { node ->
            val name = ViewTree.component(node)
            val props = ViewTree.props(node)
            val ownDifference = ViewTree.ownMarkers(node).any { it.contains("difference",true) }
            val moneyProps = props.map { it.optString("name") }.toSet()
            val legacyMoney = name.endsWith("Money") || (ownDifference && ("minorUnits" in moneyProps ||
                ("amount" in moneyProps && "currency" in moneyProps)))
            legacyMoney || (name !in ViewTree.NUMERIC && ownDifference && props.any { it.optString("kind") == "number" })
        }
        check(legacy.isEmpty()) { "Invalid draft kept a legacy typed difference on ${legacy.map { ViewTree.component(it) }}" }
        // A spelled difference carries the value in text: a label alone never does.
        val spelled = ViewTree.allStrings(tree).filter { it.contains("difference",true) && it.any { character -> character.isDigit() } }
        check(spelled.isEmpty()) { "Invalid draft published a spelled Budget difference: $spelled" }
        val statuses = ViewTree.nodes(tree).flatMap { node ->
            ViewTree.props(node).filter { it.optString("kind") == "string" && it.optString("name") in statusProps }.map { it.optString("stringValue") }
        }.filter { value -> !value.contains("difference",true) && soleClassification(value) != null }
        check(statuses.isEmpty()) { "Invalid draft published a Budget status: $statuses" }
    }

    /**
     * The states published away from the typed result node: one node's own string prop may state the
     * classification the value itself does not carry, which is the split presentation this observer
     * accepts. A string that states several states is a legend of them and publishes none.
     */
    private fun splitStatuses(tree: JSONObject, node: JSONObject): List<String> = ViewTree.nodes(tree)
        .filter { it !== node }
        .flatMap { other -> ViewTree.props(other).filter { it.optString("kind") == "string" && it.optString("name") in statusProps } }
        .mapNotNull { soleClassification(it.optString("stringValue")) }
        .distinct()

    /** Whole-word classification so "Over budget" classifies but "equally" never does. */
    private fun classification(value: String): String? {
        val words = value.lowercase().split(Regex("[^a-z]+"))
        if (words.contains("equal") || words.contains("equals")) { return "Equal" }
        return classifications.firstOrNull { it != "Equal" && words.contains(it.lowercase()) }
    }

    /** The one state a published string names, or null when it names none or several of them. */
    private fun soleClassification(value: String): String? {
        val words = value.lowercase().split(Regex("[^a-z]+"))
        return classifications.filter { words.contains(it.lowercase()) }.singleOrNull()
    }
}

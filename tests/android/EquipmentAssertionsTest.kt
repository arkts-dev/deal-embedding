package dev.deal.cutover.tests

import org.json.JSONArray
import org.json.JSONObject

/**
 * The whole-basket comparison the Equipment journey reads out of a rendered tree, proven without a
 * provider: two whole-basket quotes that price the package at the separate hire's total are a valid
 * comparison, a basket total that is not a typed number refuses it, and a refundable deposit published
 * on a basket total's node, or a negative one, is never accepted as its own typed value.
 */
internal fun checkEquipmentAssertions() {
    fun text(name: String, value: String) = JSONObject().put("name",name).put("kind","string").put("stringValue",value)
    fun number(name: String, value: Double) = JSONObject().put("name",name).put("kind","number").put("numberValue",value)
    fun node(component: String, props: List<JSONObject>) = JSONObject().put("component",component).put("props",JSONArray(props)).put("children",JSONArray())
    fun column(children: List<JSONObject>) = JSONObject().put("component","ui.Column").put("props",JSONArray()).put("children",JSONArray(children))
    /** One whole-basket value as the specification presents money: a typed number with its own label
     * and the disclosed EUR unit in its own affix. */
    fun typed(component: String, label: String, amount: Double, unit: String = " €") = node(component,listOf(text("label",label),number("value",amount),text("suffix",unit)))
    fun tree(packageTotal: JSONObject, separateTotal: JSONObject, deposit: JSONObject) = column(listOf(packageTotal,separateTotal,deposit))
    fun rejects(name: String, block: () -> Unit) { check(runCatching(block).isFailure) { "Equipment observer accepted $name" } }

    fun comparison(packageTotal: Double, separateTotal: Double, deposit: Double) = tree(
        typed("ui.NumberStat","Package total",packageTotal),
        typed("ui.NumberStat","Separate hire",separateTotal),
        typed("ui.NumberStat","Refundable deposit",deposit)
    )

    // The disclosed quotes decide the comparison, so equal-priced whole baskets are a valid comparison: the
    // package and separate hire totals are read as they are published and never required to differ.
    val equal=comparison(450.0,450.0,100.0)
    check(EquipmentAssertions.read("equal",equal)==Triple(45000.0,45000.0,10000.0)) {
        "equal-priced package and separate hire are a valid comparison, got ${EquipmentAssertions.read("equal",equal)}"
    }
    check(EquipmentAssertions.read("unequal",comparison(450.0,500.0,100.0))==Triple(45000.0,50000.0,10000.0)) {
        "the published package and separate totals are read as typed whole-basket totals"
    }
    // Minor units are read from each value's own disclosed unit, and the deposit stays a value of its own.
    val cents=tree(
        typed("ui.NumberText","Package total",45000.0," cents"),
        typed("ui.NumberText","Separate total",45000.0," cents"),
        typed("ui.NumberText","Deposit (refundable)",10000.0," cents")
    )
    check(EquipmentAssertions.read("cents",cents)==Triple(45000.0,45000.0,10000.0)) { "each value's own unit affixes are the scale the totals are read with" }
    // An incorrect whole-basket quote is not a comparison: a total spelled only as text, a basket the view
    // never priced, and two different totals for one basket all fail instead of being read as a quote. The
    // label directly above a typed number identifies it, so the text-only quote is published below both
    // typed baskets here rather than above one.
    rejects("a package total spelled as text") { EquipmentAssertions.read("text",column(listOf(
        typed("ui.NumberStat","Separate hire",450.0),
        typed("ui.NumberStat","Refundable deposit",100.0),
        node("ui.Text",listOf(text("label","Package total"),text("text","450 €")))
    ))) }
    rejects("a missing separate total") { EquipmentAssertions.read("missing",column(listOf(
        typed("ui.NumberStat","Package total",450.0),
        typed("ui.NumberStat","Refundable deposit",100.0)
    ))) }
    rejects("two different package totals") { EquipmentAssertions.read("ambiguous",column(listOf(
        typed("ui.NumberStat","Package total",450.0),
        typed("ui.NumberStat","Package total",500.0),
        typed("ui.NumberStat","Separate hire",450.0),
        typed("ui.NumberStat","Refundable deposit",100.0)
    ))) }
    // The refundable deposit differs from a charge: it must be its own typed value, so a view that publishes
    // it on a basket total's node, or publishes no deposit at all, never proves the comparison.
    rejects("a deposit published on the package total's node") { EquipmentAssertions.read("conflated",column(listOf(
        node("ui.NumberStat",listOf(text("label","Package total including refundable deposit"),number("value",450.0),text("suffix"," €"))),
        typed("ui.NumberStat","Separate hire",450.0)
    ))) }
    rejects("a deposit published on the separate total's node") { EquipmentAssertions.read("conflated-separate",column(listOf(
        typed("ui.NumberStat","Package total",450.0),
        node("ui.NumberStat",listOf(text("label","Separate hire, refundable deposit extra"),number("value",450.0),text("suffix"," €")))
    ))) }
    rejects("a missing refundable deposit") { EquipmentAssertions.read("no-deposit",column(listOf(
        typed("ui.NumberStat","Package total",450.0),
        typed("ui.NumberStat","Separate hire",450.0)
    ))) }
    rejects("a negative refundable deposit") { EquipmentAssertions.read("negative",comparison(450.0,450.0,-100.0)) }
    rejects("a total whose unit is not disclosed") { EquipmentAssertions.read("unit",tree(
        node("ui.NumberStat",listOf(text("label","Package total"),number("value",450.0))),
        typed("ui.NumberStat","Separate hire",450.0),
        typed("ui.NumberStat","Refundable deposit",100.0)
    )) }
}

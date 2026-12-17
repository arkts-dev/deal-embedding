package dev.deal.cutover.tests

import org.json.JSONArray
import org.json.JSONObject

internal fun checkBudgetAssertions() {
    fun text(name: String, value: String) = JSONObject().put("name",name).put("kind","string").put("stringValue",value)
    fun number(name: String, value: Double) = JSONObject().put("name",name).put("kind","number").put("numberValue",value)
    fun node(component: String, props: List<JSONObject>) = JSONObject().put("component",component).put("props",JSONArray(props)).put("children",JSONArray())
    fun column(children: List<JSONObject>) = JSONObject().put("component","ui.Column").put("props",JSONArray()).put("children",JSONArray(children))
    /** The specification numeric presentation: a typed value plus the typed classification on the result. */
    fun spec(component: String, amount: Double, status: String, label: String = "Difference (committed - approved)", suffix: String = " EUR cents") = column(listOf(
        node(component,listOf(text("label",label),number("value",amount),text("supporting",status),text("suffix",suffix),number("decimals",-1.0),number("minimumDigits",1.0)))
    ))
    /** A difference spelled only as text: the legacy spelling the observer must reject. */
    fun spelled(amount: Long, status: String) = column(listOf(
        node("ui.Text",listOf(text("text","Difference (committed - approved)"))),
        node("ui.Text",listOf(text("text","Difference: $amount EUR cents"))),
        node("ui.Text",listOf(text("text",status)))
    ))
    /** The removed legacy component with its own money props: rejected as well. */
    fun legacy(amount: Double, status: String, currency: String = "EUR") = column(listOf(
        node("ui.Money",listOf(text("label","Difference (committed - approved)"),text("currency",currency),number("minorUnits",amount))),
        node("ui.Text",listOf(text("text",status)))
    ))
    fun rejects(name: String, block: () -> Unit) { check(runCatching(block).isFailure) { "Budget observer accepted $name" } }
    for ((value,status) in listOf(1750L to "Over",-1000L to "Under",0L to "Equal",-250L to "Under")) {
        BudgetAssertions.result(spec("ui.NumberStat",value.toDouble(),status),value,status)
        BudgetAssertions.result(spec("ui.NumberText",value.toDouble(),status,label="Difference",suffix=" EUR cents"),value,status)
    }
    // The difference may be labelled by the plain text directly above the typed number.
    BudgetAssertions.result(column(listOf(
        node("ui.Text",listOf(text("text","Difference"))),
        node("ui.NumberStat",listOf(number("value",1750.0),text("supporting","Over"),text("suffix"," EUR cents")))
    )),1750,"Over")
    // The specification mandates the classification, not that the number and its state share a node: a
    // typed difference beside its published state is the same outcome, and the state may be a stat's
    // supporting string as well as a text node.
    BudgetAssertions.result(column(listOf(
        node("ui.NumberStat",listOf(text("label","Difference"),number("value",1750.0))),
        node("ui.Text",listOf(text("text","Over")))
    )),1750,"Over")
    BudgetAssertions.result(column(listOf(
        node("ui.NumberText",listOf(text("label","Difference"),number("value",-1000.0),text("suffix"," EUR cents"))),
        node("ui.Stat",listOf(text("label","State"),text("supporting","Under budget")))
    )),-1000,"Under")
    rejects("a legacy ui.Money difference") { BudgetAssertions.result(legacy(1750.0,"Over"),1750,"Over") }
    rejects("a Difference: text spelling") { BudgetAssertions.result(spelled(1750,"Over"),1750,"Over") }
    rejects("a wrong minor-unit scale") { BudgetAssertions.result(spec("ui.NumberStat",17.5,"Over"),1750,"Over") }
    rejects("a flipped sign") { BudgetAssertions.result(spec("ui.NumberStat",-1750.0,"Over"),1750,"Over") }
    rejects("a wrong classification") { BudgetAssertions.result(spec("ui.NumberStat",1750.0,"Under"),1750,"Over") }
    for((title,value) in listOf("Over approved" to 1750L, "Under approved" to -1000L, "Equal to approved" to 0L)) BudgetAssertions.result(column(listOf(
        node("ui.Text",listOf(text("text","Difference (committed minus approved)"))),
        node("ui.NumberText",listOf(text("label","Difference"),number("value",value.toDouble()),text("suffix"," EUR cents"))),
        node("ui.InsetBanner",listOf(text("title",title),text("message","Committed amount is in relation to approved amount.")))
    )),value,when(value){1750L->"Over";-1000L->"Under";else->"Equal"})
    rejects("a difference relying only on its child label") { BudgetAssertions.result(column(listOf(
        node("ui.Column",listOf(text("label","Difference"),number("value",1750.0)))
    )),1750,"Over") }
    rejects("a missing status") { BudgetAssertions.result(column(listOf(
        node("ui.NumberStat",listOf(text("label","Difference"),number("value",1750.0)))
    )),1750,"Over") }
    rejects("a split status that states the other classification") { BudgetAssertions.result(column(listOf(
        node("ui.NumberStat",listOf(text("label","Difference"),number("value",1750.0))),
        node("ui.Text",listOf(text("text","Under")))
    )),1750,"Over") }
    rejects("a legend that lists every classification as the published status") { BudgetAssertions.result(column(listOf(
        node("ui.NumberStat",listOf(text("label","Difference"),number("value",1750.0))),
        node("ui.Text",listOf(text("text","Over / Under / Equal")))
    )),1750,"Over") }
    rejects("conflicting classifications") { BudgetAssertions.result(column(listOf(
        node("ui.NumberStat",listOf(text("label","Difference"),number("value",1750.0),text("supporting","Over budget"))),
        node("ui.NumberStat",listOf(text("label","Remaining"),number("value",250.0),text("supporting","Under budget")))
    )),1750,"Over") }
    rejects("two conflicting spelled classifications") { BudgetAssertions.result(spec("ui.NumberStat",0.0,"Over Under"),0,"Equal") }
    rejects("withdrawing a published legacy difference") { BudgetAssertions.withdrawn(legacy(1750.0,"Over")) }
    rejects("withdrawing a spelled difference") { BudgetAssertions.withdrawn(spelled(1750,"Over")) }
    rejects("withdrawing a typed difference") { BudgetAssertions.withdrawn(spec("ui.NumberStat",1750.0,"Over")) }
    // A withdrawn draft may keep its label but must publish no derived value. A legend that names every
    // state publishes no classification of the difference, so it is not the retained status either.
    BudgetAssertions.withdrawn(column(listOf(node("ui.Text",listOf(text("text","Difference (committed - approved)"))))))
    BudgetAssertions.withdrawn(column(listOf(node("ui.Text",listOf(text("text","Over / Under / Equal"))))))
    BudgetAssertions.withdrawn(column(emptyList()))
    val empty = column(emptyList())
    rejects("a missing difference") { BudgetAssertions.result(empty,0,"Equal") }
    rejects("a difference that is only a spec label") { BudgetAssertions.result(column(listOf(
        node("ui.NumberText",listOf(text("prefix","Difference"),text("suffix"," EUR cents")))
    )),1750,"Over") }
    // A numeric input whose editor is a text draft publishes its committed typed value beside that draft,
    // and the observer reads that value instead of the buffer. A difference that only mentions the amount
    // in its prefix, or a missing typed presentation, never substitutes for the committed value.
    val edited=column(listOf(
        node("ui.TextField",listOf(text("label","Committed (EUR cents)"),text("value","19750"))),
        node("ui.NumberStat",listOf(text("label","Committed"),number("value",19750.0),text("suffix"," EUR cents"))),
        node("ui.NumberText",listOf(text("prefix","Difference (committed - approved): "),number("value",1750.0)))
    ))
    check(ViewTree.typedInput("input.committed",edited,"committed","the committed amount") == 19750.0) { "the committed typed value beside its draft was not read" }
    rejects("a text draft buffer as the committed value") { ViewTree.typedInput("input.committed",column(listOf(
        node("ui.TextField",listOf(text("label","Committed (EUR cents)"),text("value","19750")))
    )),"committed","the committed amount") }
    rejects("a difference that mentions the amount") { ViewTree.typedInput("input.committed",column(listOf(
        node("ui.NumberText",listOf(text("prefix","Difference (committed - approved): "),number("value",1750.0)))
    )),"committed","the committed amount") }
    rejects("an ambiguous committed value") { ViewTree.typedInput("input.committed",column(listOf(
        node("ui.NumberStat",listOf(text("label","Committed"),number("value",19750.0))),
        node("ui.NumberStat",listOf(text("label","Committed before"),number("value",18000.0)))
    )),"committed","the committed amount") }
}

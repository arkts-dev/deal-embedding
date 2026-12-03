package dev.deal.cutover.tests

import org.json.JSONObject

/** The whole-basket markers one published value identifies its basket with. */
internal val EQUIPMENT_PACKAGE=listOf(listOf("package total"),listOf("package hire"),listOf("package"))
internal val EQUIPMENT_SEPARATE=listOf(listOf("separate total"),listOf("separate hire"),listOf("separate"),listOf("individual"))
private val EQUIPMENT_DEPOSIT=listOf(listOf("deposit"),listOf("refundable"))

/**
 * The disclosed whole-basket comparison of one rendered Equipment tree: the package total, the separate
 * total and the refundable deposit, each its own typed number under its own markers.
 *
 * The disclosed quotes decide the comparison, so the two basket totals may be equal: a catalogue that
 * prices the package at the separate hire's total is still a comparison of two whole-basket quotes, and
 * nothing here requires a price difference between them. What must hold is that each total is a typed
 * number identifying its own basket and that the refundable deposit is its own typed value, because the
 * specification keeps deposits and charges apart: a hire total that already holds the deposit, or a
 * deposit published on a basket total's node, is a located failure rather than a comparison.
 */
internal object EquipmentAssertions {
    fun read(location:String,tree:JSONObject):Triple<Double,Double,Double> {
        val packageNode=ViewTree.uniqueAny("$location.package",tree,EQUIPMENT_PACKAGE,ViewTree.NUMERIC,"the package whole-basket total is not a typed number")
        val separateNode=ViewTree.uniqueAny("$location.separate",tree,EQUIPMENT_SEPARATE,ViewTree.NUMERIC,"the separate whole-basket total is not a typed number")
        val depositNode=ViewTree.uniqueAny("$location.deposit",tree,EQUIPMENT_DEPOSIT,ViewTree.NUMERIC,"the refundable deposit is not shown as its own typed value")
        if(depositNode.first===packageNode.first||depositNode.first===separateNode.first)located("$location.deposit","the refundable deposit is not its own typed value")
        val packageTotal=packageNode.second*ViewTree.moneyScale("$location.package",packageNode.first)
        val separateTotal=separateNode.second*ViewTree.moneyScale("$location.separate",separateNode.first)
        val deposit=depositNode.second*ViewTree.moneyScale("$location.deposit",depositNode.first)
        if(deposit<0)located("$location.deposit","the refundable deposit is negative: $deposit")
        return Triple(packageTotal,separateTotal,deposit)
    }
}

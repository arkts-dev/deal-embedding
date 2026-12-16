package dev.deal.apps.pizza

import dev.deal.embedding.*
import dev.deal.embedding.WireField
import android.content.Context
import dev.deal.embedding.capabilities.*
import org.json.*

/** The called subset: menu with dietary data, delivery options, order proposals and outcomes. */
fun pizzaCapabilities(context: Context): NativeCapabilities {
    val store = PizzaStore(context)
    val contract = CapabilityContract("host/pizza", "Menu, dietary information, delivery windows and orders", listOf(
        CapabilityFunction("menu", "List the menu with prices, ingredients and dietary data", emptyList(),
            WireType("array", maximum = 32, element = WireType("record", fields = listOf(WireField("id", WireType("string")), WireField("name", WireType("string")), WireField("size", WireType("string")), WireField("diameterMm", WireType("number", minimumNumber = 1.0)), WireField("cents", WireType("number")), WireField("vegan", WireType("boolean")), WireField("vegetarian", WireType("boolean")), WireField("ingredients", WireType("string")), WireField("allergens", WireType("string")))))),
        CapabilityFunction("delivery", "Read simulated daily delivery windows for the requested date and destination. date must be YYYY-MM-DD; requiredBy must be HH:mm (00:00..23:59) in Europe/Berlin. destination must name ${store.deliveryEntrance}. An unsupported destination returns no options. Times in the reply are epoch milliseconds on the requested date; no actual delivery is booked or promised.", listOf(
            Parameter("date", WireType("string")), Parameter("destination", WireType("string")), Parameter("requiredBy", WireType("string"))),
            WireType("array", maximum = 8, element = WireType("record", fields = listOf(WireField("id", WireType("string")), WireField("date", WireType("string")), WireField("destination", WireType("string")), WireField("from", WireType("number")), WireField("until", WireType("number")), WireField("meetsRequirement", WireType("boolean")), WireField("deliveryCents", WireType("number")))))),
        CapabilityFunction("proposeOrder", "Stage an order for native review", listOf(
            Parameter("items", WireType("string")), Parameter("windowId", WireType("string")),
            Parameter("recipient", WireType("string"))),
            WireType("record", fields = listOf(WireField("proposalId", WireType("string")), WireField("state", WireType("string"))))),
        CapabilityFunction("outcome", "Read an order proposal outcome", listOf(Parameter("proposalId", WireType("string"))),
            WireType("record", fields = listOf(WireField("state", WireType("string")), WireField("orderId", WireType("string")), WireField("detail", WireType("string"))))),
    ))
    return NativeCapabilities(contract, mapOf(
        "menu" to { _ -> JSONArray(store.menu.map { item -> JSONObject().put("id", item.id).put("name", item.name).put("size", item.size)
            .put("diameterMm", item.diameterMm).put("cents", item.cents).put("vegan", item.vegan).put("vegetarian", item.vegetarian)
            .put("ingredients", item.ingredients).put("allergens", item.allergens) }) },
        "delivery" to { args ->
            store.delivery(args.getString(0), args.getString(1), args.getString(2))
        },
        "proposeOrder" to { args ->
            val prefs = context.getSharedPreferences("proposals", 0)
            val id = "pizza-" + java.util.UUID.randomUUID().toString().take(8)
            prefs.edit().putString("pizza:$id", JSONObject().put("proposalId", id).put("state", "pending")
                .put("items", args.getString(0)).put("windowId", args.getString(1)).put("recipient", args.getString(2)).toString()).commit()
            JSONObject().put("proposalId", id).put("state", "pending")
        },
        "outcome" to { args -> dev.deal.shell.proposalOutcome(context, "pizza", args.getString(0), "orderId") },
    ), mapOf("menu" to "read", "delivery" to "read", "proposeOrder" to "mutating", "outcome" to "read"))
}

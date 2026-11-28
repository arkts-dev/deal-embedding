package dev.deal.embedding.hosttarget

import dev.deal.embedding.EmbeddingConfig
import dev.deal.embedding.GenerationGatewayConfig

/**
 * The host presentation target is issued configuration, never a default: an absent, blank or out-of-set
 * value is refused by the configuration itself, before any registry, provider, generation, compilation or
 * mount exists, while exactly screen, chat and card survive into the issued configuration.
 *
 * The fixture runs against the packaged library classes on a JDK, so the refusal it observes is the
 * production initializer and not a second copy of the rule.
 */

private val gateway = GenerationGatewayConfig("http://127.0.0.1:1/generate", "fixture")

/** The located configuration rejection of one host configuration; an accepted one fails the fixture. */
private fun refused(configuration: () -> EmbeddingConfig): String =
    try {
        configuration()
        throw AssertionError("a host configuration without an issued presentation target was accepted")
    } catch (error: IllegalArgumentException) {
        checkNotNull(error.message).also { message ->
            check("ADMISSION_TARGET" in message) { "the refusal must name the target bound: $message" }
        }
    }

fun main() {
    // No host target: the configuration rejects it, so no protocol, registry, provider or workspace is
    // ever constructed for it.
    val absent = refused { EmbeddingConfig("host-target-absent", gateway, target = null) }
    check("absent" in absent) { "an absent host target must be named in its refusal: $absent" }
    val blank = refused { EmbeddingConfig("host-target-blank", gateway, target = "") }
    check("screen|chat|card" in blank) { "the refusal must state the issued target set: $blank" }
    val outOfSet = refused { EmbeddingConfig("host-target-print", gateway, target = "print") }
    check("print" in outOfSet) { "an out-of-set host target must be named in its refusal: $outOfSet" }

    // The issued target is carried unchanged: the host's own screen, chat or card is what the protocol uses.
    for (target in listOf("screen", "chat", "card")) {
        check(EmbeddingConfig("host-target-$target", gateway, target = target).target == target) {
            "an issued $target host target must survive configuration"
        }
    }
    // A copy of an issued configuration keeps its target, and a copy that drops it is refused the same way.
    val issued = EmbeddingConfig("host-target-chat", gateway, target = "chat", retainState = true)
    check(issued.copy(storageName = "host-target-chat-copy").target == "chat") {
        "a copied host configuration must keep its issued target"
    }
    refused { issued.copy(target = null) }

    println("host target: absent, blank and out-of-set configuration refused before registration, generation, compilation or mount; screen, chat and card carried unchanged")
}

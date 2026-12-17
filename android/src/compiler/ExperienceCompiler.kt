package dev.deal.embedding

import android.content.Context
import org.json.*
import java.io.File

/** Checks and lowers source against host-supplied declarations and the renderer pack. */
internal class ExperienceCompiler(private val context: Context, private val config: RuntimeConfig, private val log: EmbeddingLog = EmbeddingLog(context, config.execution)) {
    private val storage = ExperienceStorage(context, config.storageName)
    /** Report which packaged asset is absent instead of failing later inside an isolate. */
    private fun contract(asset: String): String {
        val bytes=try{context.assets.open(asset).bufferedReader().use{it.readText()}}
        catch(error:java.io.IOException){throw ProtocolFailure("UNPACKAGED_GENERATION_ASSET","$asset: ${error.message}").also{it.initCause(error)}}
        check(bytes.isNotBlank()){"Empty packaged generation asset: $asset"}
        return bytes
    }
    fun compile(dealSource: String, uiSource: String, target: String?, composition: String, fresh: Boolean): File {
        // The frozen target is carried, never chosen: an absent or out-of-set value rejects before a manifest exists.
        val issuedTarget = issueTarget(target)
        StagingReclamation.retry(context)
        val distribution = storage.distribution()
        System.setProperty("deal.home", distribution.absolutePath)
        val project = storage.candidateDirectory()
        try {
            val sources = File(project, "src").apply { mkdirs() }
            File(distribution,"ui").copyRecursively(File(sources,"ui"),overwrite=true)
            val app = File(sources, "${config.sourceName}.deal").apply { writeText(dealSource) }
            val view = File(sources, "${config.sourceName}.dealui").apply { writeText(uiSource) }
            val packSource = contract("embedding/platform.dealui-pack")
            val pack = File(project, "platform.dealui-pack").apply { writeText(packSource) }
            val parsedPack = deal.ui.UiParser.parsePack(pack.toPath(), packSource)
            RenderComponent.verify(parsedPack)
            val imports=JSONArray(FragmentMechanisms.invoke("imports",JSONObject().put("source",deal.ui.UiSourceGenerator.compilerSource(dealSource)).toString()))
            // Trusted compiled policy is a real source module, not an external/native exemption.
            File(sources,"embedding").mkdirs()
            File(sources,"embedding/policy.deal").writeText(contract("distribution/embedding/policy.deal"))
            val externals = JSONObject()
            File(project,"graphics.d.deal").writeText(contract("protocol/graphics.d.deal"))
            externals.put("embedding/graphics",JSONObject().put("declaration","graphics.d.deal"))
            // The host-timezone day mechanism is a checked module of composed source, not a provider:
            // its declaration compiles like the graphics declarations and the isolate supplies the reading.
            File(project,"day.d.deal").writeText(contract("protocol/day.d.deal"))
            externals.put("embedding/day",JSONObject().put("declaration","day.d.deal"))
            // The public-probe mechanism is a checked module of composed source beside the day mechanism:
            // its declaration compiles like the graphics declarations and the isolate supplies the binding.
            File(project,"probe.d.deal").writeText(contract("protocol/probe.d.deal"))
            externals.put("embedding/probe",JSONObject().put("declaration","probe.d.deal"))
            // The host Session facts compiled admission re-reads are a frozen host module, so the
            // emitted provider import compiles exactly as it does in the deterministic lanes.
            File(project,"session.d.deal").writeText(contract("generation/session.d.deal"))
            externals.put("embedding/session",JSONObject().put("declaration","session.d.deal"))
            // Deal UI's framework-owned store: the emitted effect-bound calls compile against the same
            // declaration the packaged renderer compiles against, so the module resolves instead of
            // failing as an unknown external.
            val storageDeclaration = File(distribution, "ui/host/storage.d.deal")
            check(storageDeclaration.isFile) { "Deal UI storage host declaration is missing: " + storageDeclaration }
            File(project, "storage.d.deal").writeText(storageDeclaration.readText())
            externals.put("host/storage", JSONObject().put("declaration", "storage.d.deal"))
            val providerDeclarations = linkedMapOf<String, String>()
            config.contracts.forEachIndexed { index, module ->
                val declaration = "host-$index.d.deal"
                val text = dev.deal.embedding.capabilities.CapabilityBindings.declaration(module)
                File(project, declaration).writeText(text)
                providerDeclarations[module.module] = text
                externals.put(module.module, JSONObject().put("declaration", declaration))
            }
            File(project, "deal.json").writeText(JSONObject().put("languageVersion", "1.6").put("backend", "js")
                .put("moduleRoots", JSONArray(listOf("src"))).put("externals", externals).toString())
            // Check the actual staged closure, including all frozen provider declarations and
            // ordinary policy modules. UI delegates resolution/types/effects to the core compiler.
            // The UI checker's borrowed-memory proof admits a host declaration call only when its
            // result is scalar. A validated structured provider reply is fresh decoded data, so the
            // private checking projection replaces those call sites with a local fresh-result helper;
            // the accepted app source below is restored and compiled with the real declarations.
            val packs = mapOf("./platform.dealui-pack" to parsedPack)
            val externalDeclarations = mapOf("embedding/graphics" to contract("protocol/graphics.d.deal"))
            val memory = mapOf(
                "embedding/session.d.deal" to mapOf("failureOutcome" to deal.amend.EffectAnalysis.ExternalMemory.READ_ONLY),
                "embedding/probe.d.deal" to mapOf("fetch" to deal.amend.EffectAnalysis.ExternalMemory.READ_ONLY)
            )
            fun authored(error: deal.ui.UiDiagnostic): deal.ui.UiDiagnostic {
                var translated = deal.ui.UiDiagnostic(error.code(), error.message ?: "Rejected", error.file(), error.line(), error.column(),
                    error.endLine(), error.endColumn(), error.expected(), error.actual()).withFacts(error.facts())
                if (error.repairArtifact().isNotEmpty()) translated = translated.withRepairArtifact(error.repairArtifact())
                return translated.withSources(mapOf(app.absolutePath to dealSource, view.absolutePath to uiSource))
            }
            val generated = log.stage("compiler-ui", target = "Deal UI check/lower", detail = JSONObject().put("deal", dealSource).put("dealui", uiSource).toString()) {
                try {
                    app.writeText(dealSource)
                    deal.ui.UiSourceGenerator.generate(view.toPath(), uiSource, app.toPath(), dealSource, packs, distribution.toPath(), externalDeclarations, memory)
                } catch (first: deal.ui.UiDiagnostic) {
                    if (first.code() == "UI2051") {
                        // UI2051 proves the authored source parsed; project structured provider results only now.
                        val checkingSource = FragmentMechanisms.neutralProviderCalls(dealSource, providerDeclarations)
                        if (checkingSource != dealSource) {
                            try {
                                app.writeText(checkingSource)
                                deal.ui.UiSourceGenerator.generate(view.toPath(), uiSource, app.toPath(), checkingSource, packs, distribution.toPath(), externalDeclarations, memory)
                            } catch (retry: deal.ui.UiDiagnostic) { throw authored(retry) }
                        } else throw first
                    } else throw first
                }
            }
            app.writeText(dealSource)
            val checked=generated.checked()
            val metadata=checked.metadata()
            runCatching { PayloadConsumption.verify(generated.checked(), parsedPack) }.onFailure { error ->
                throw CandidateRejected(JSONArray().put(JSONObject().put("stage", "ui").put("code", "PAYLOAD_UNCONSUMED")
                    .put("message", error.message ?: "A payload event must consume its payload")).toString())
            }
            check(generated.checked().effectPolicies().isEmpty() && generated.checked().effectFailures().isEmpty()) { "This session host does not yet support effect policies or failure mappers" }
            val supported = RenderComponent.entries.map { it.capability }.toSet()
            check(metadata.componentCapabilities().values.all { it in supported }) { "Unsupported renderer capability" }
            app.writeText(deal.ui.UiSourceGenerator.compilerSource(dealSource) + generated.augmentation())
            val entry = File(sources, ENTRY_NAME + ".deal").apply { writeText(generated.source()) }
            // The issued assembly metadata is private compiler metadata: admission cross-checks it against
            // the compiled AppState declarations below, so a removed or changed fact rejects rather than
            // falling back to a source scan. Nothing of it enters generated source.
            val compositionJson = if (composition.isBlank()) JSONObject() else JSONObject(composition)
            // Deal UI app augmentation appends accessors, not AppState fields.
            val declarations = checked.deal().classes()["AppState"]?.fields()?.keys?.toList().orEmpty()
            val output = File(project, "output")
            val diagnostics = File(project, "diagnostics.json")
            log.stage("compiler-deal", target = "DEAL compile js", detail = entry.readText()) {
                val phases = JSONObject()
                val status = deal.module.CompilationTiming.observe { phase, nanos -> phases.put(phase, nanos / 1000000.0) }.use {
                    deal.ui.UiCheckpointCompiler.compile(entry.toPath(), output.toPath(), diagnostics.toPath())
                }
                log.event("compiler-deal", "phases", target = "Monotonic phase milliseconds; codegen-total includes lowering/emission", detail = phases.toString())
                log.event("compiler-deal", "diagnostics", code = "STATUS_$status", detail = if (diagnostics.exists()) diagnostics.readText() else null)
                classifyCompilerOutcome(status, if (diagnostics.exists()) diagnostics.readText() else null, app.absolutePath, project.absolutePath)
            }
            File(output,"admission.json").writeText(JSONObject().put("imports",imports).put("providers",JSONArray(config.contracts.map{it.module}))
                .put("packDigests",JSONArray(metadata.packDigests().values.toList())).put("packVersions",JSONArray(metadata.packVersions().values.toList()))
                .put("issuedPackDigest",parsedPack.digest()).put("issuedPackVersion",parsedPack.version())
                .put("propConstraints",JSONObject(contract("embedding/prop-constraints.json")))
                .put("cardProfile",JSONObject(contract("embedding/card-profile.json")))
                .put("declarations",JSONArray(declarations)).put("fresh",fresh)
                .also { if(!composition.isBlank()) it.put("composition",compositionJson) }
                .put("target",issuedTarget).toString())
            return output
        } catch (error: deal.ui.UiDiagnostic) {
            val sources = mapOf(
                File(project, "src/${config.sourceName}.deal").absolutePath to dealSource,
                File(project, "src/${config.sourceName}.dealui").absolutePath to uiSource
            )
            try {
                val ownedFile = error.file()?.toAbsolutePath()?.normalize()
                if (ownedFile == null || sources.keys.none { File(it).toPath() == ownedFile }) {
                    throw CompilerOperationFailed(1, listOf(error.code()))
                }
                classifyCompilerOutcome(1, error.toJson(project.toPath(), sources), ownedFile.toString(), project.absolutePath)
                error("A rejected UI diagnostic cannot be accepted")
            } catch (failure: Throwable) {
                runCatching { StagingReclamation.remove(context, project) }.onFailure { failure.addSuppressed(it) }
                throw failure
            }
        } catch (error: Throwable) { runCatching{StagingReclamation.remove(context,project)}.onFailure{error.addSuppressed(it)};throw error }
    }
}

/** The experience's frozen target is a compile input; nothing here supplies, derives or promotes one. */
private fun issueTarget(target: String?): String = CompileInput.target(target) ?: throw CandidateRejected(JSONArray().put(JSONObject().put("stage", "admission").put("code", "ADMISSION_TARGET")
    .put("message", "A compile input requires the experience's frozen target").put("expected", "screen|chat|card")
    .put("actual", target ?: "absent")).toString())

/** The compiled entry filename; the mount must load this exact module. */
internal const val ENTRY_NAME = "experience_entry"

internal class CandidateRejected(val diagnostics: String) : IllegalArgumentException("Generated candidate rejected: " + diagnostics.take(1000))

package dev.deal.embedding

import android.content.Context
import org.json.*
import java.io.File

/** Checks and lowers source against host-supplied declarations and the renderer pack. */
internal class ExperienceCompiler(private val context: Context, private val config: RuntimeConfig, private val log: EmbeddingLog = EmbeddingLog(context)) {
    private val storage = ExperienceStorage(context, config.storageName)
    // Provisional reference-source boundary. Shared DEAL performs the lowering;
    // its resulting pair also compiles through ordinary saved-source admission.
    fun lowerPortable(source: String): ExperienceSource {
        val pair = try { JSONObject(PortableBackendBridge.lower(source, JSONObject().put("modules",JSONArray(config.contracts.map{it.json()})).toString())) }
        catch (error: deal.codegen.jvm.JvmRuntime.DealError) {
            // A missing lowering implementation is not a bad model candidate.
            // Propagate it operationally; never repair/fallback around it.
            if (error.code != "PORTABLE_SYNTAX") throw error
            throw CandidateRejected(JSONArray().put(JSONObject().put("stage", "lowering").put("code", error.code).put("message", error.msg)).toString())
        }
        return ExperienceSource(pair.getString("deal"), pair.getString("dealui"))
    }
    fun compilePortable(source: String): File {
        val pair = lowerPortable(source)
        return compile(pair.deal, pair.ui)
    }
    fun compilePortableValidation(source: String): File {
        val pair = lowerPortable(source)
        return compilePair(pair.deal, pair.ui, true)
    }
    fun compile(dealSource: String, uiSource: String): File = compilePair(dealSource, uiSource, false)
    private fun compilePair(dealSource: String, uiSource: String, validation: Boolean): File {
        StagingReclamation.retry(context)
        val distribution = storage.distribution()
        System.setProperty("deal.home", distribution.absolutePath)
        val project = storage.candidateDirectory()
        try {
            val sources = File(project, "src").apply { mkdirs() }
            val app = File(sources, "${config.sourceName}.deal").apply { writeText(dealSource) }
            val view = File(sources, "${config.sourceName}.dealui").apply { writeText(uiSource) }
            val packSource = context.assets.open("embedding/platform.dealui-pack").bufferedReader().use { it.readText() }
            val pack = File(project, "platform.dealui-pack").apply { writeText(packSource) }
            val parsedPack = deal.ui.UiParser.parsePack(pack.toPath(), packSource)
            RenderComponent.verify(parsedPack)
            val imports=JSONArray(FragmentMechanisms.invoke("imports",JSONObject().put("source",deal.ui.UiSourceGenerator.compilerSource(dealSource)).toString()))
            val generated = log.stage("compiler-ui", target = "Deal UI check/lower", detail = JSONObject().put("deal", dealSource).put("dealui", uiSource).toString()) {
                deal.ui.UiSourceGenerator.generate(view.toPath(), uiSource, app.toPath(), dealSource, mapOf("./platform.dealui-pack" to parsedPack), distribution.toPath(), mapOf("embedding/graphics" to context.assets.open("protocol/graphics.d.deal").bufferedReader().use { it.readText() }))
            }
            val metadata=generated.checked().metadata()
            check(generated.checked().effectPolicies().isEmpty() && generated.checked().effectFailures().isEmpty()) { "This session host does not yet support effect policies or failure mappers" }
            val supported = RenderComponent.entries.map { it.capability }.toSet()
            check(generated.checked().metadata().componentCapabilities().values.all { it in supported }) { "Unsupported renderer capability" }
            app.writeText(deal.ui.UiSourceGenerator.compilerSource(dealSource) + generated.augmentation())
            // The entry must not share a name with the application module: the entry imports the
            // app module, so writing both to one path makes the view resolve the entry's exports.
            val validationBridge = if (validation) {
                val handlers = JSONObject(PortableSyntax.inspect(deal.ui.UiSourceGenerator.compilerSource(dealSource))).getJSONArray("statements")
                buildString {
                    append("\nexport function portableMachineHandlers(): string { return app.portableHandlers(); }\n")
                    append("export function portableMachineView(state: app.PortableState): ViewNode { return view_Experience(\"Experience\", state); }\n")
                    for (i in 0 until handlers.length()) {
                        val declaration = handlers.getJSONObject(i)
                        if (declaration.optString("kind") != "FunctionDeclaration" || !declaration.getString("name").matches(Regex("portableHandler[0-9]+"))) continue
                        val name = declaration.getString("name")
                        val type = declaration.getJSONArray("parameters").getJSONObject(1).getString("type")
                        append("export function $name(state: app.PortableState, value: $type): app.PortableState { return app.$name(state, value); }\n")
                    }
                }
            } else ""
            val entry = File(sources, ENTRY_NAME + ".deal").apply { writeText(generated.source() + validationBridge) }
            val externals = JSONObject()
            File(project,"graphics.d.deal").writeText(context.assets.open("protocol/graphics.d.deal").bufferedReader().use { it.readText() })
            externals.put("embedding/graphics",JSONObject().put("declaration","graphics.d.deal"))
            config.contracts.forEachIndexed { index, module ->
                val declaration = "host-$index.d.deal"
                File(project, declaration).writeText(dev.deal.embedding.capabilities.CapabilityBindings.declaration(module))
                externals.put(module.module, JSONObject().put("declaration", declaration))
            }
            File(project, "deal.json").writeText(JSONObject().put("languageVersion", "1.5").put("backend", "js")
                .put("moduleRoots", JSONArray(listOf("src"))).put("externals", externals).toString())
            val output = File(project, "output")
            val diagnostics = File(project, "diagnostics.json")
            log.stage("compiler-deal", target = "DEAL compile js", detail = entry.readText()) {
                val phases = JSONObject()
                val status = deal.module.CompilationTiming.observe { phase, nanos -> phases.put(phase, nanos / 1000000.0) }.use {
                    deal.Main.run(arrayOf("compile", entry.absolutePath, "--backend", "js", "--output", output.absolutePath, "--diagnostics-json", diagnostics.absolutePath))
                }
                log.event("compiler-deal", "phases", target = "Monotonic phase milliseconds; codegen-total includes lowering/emission", detail = phases.toString())
                log.event("compiler-deal", "diagnostics", code = "STATUS_$status", detail = if (diagnostics.exists()) diagnostics.readText().replace(project.absolutePath, "candidate") else null)
                classifyCompilerOutcome(status, if (diagnostics.exists()) diagnostics.readText() else null, app.absolutePath, project.absolutePath)
            }
            File(output,"admission.json").writeText(JSONObject().put("imports",imports).put("providers",JSONArray(config.contracts.map{it.module}))
                .put("packDigests",JSONArray(metadata.packDigests().values.toList())).put("packVersions",JSONArray(metadata.packVersions().values.toList()))
                .put("issuedPackDigest",parsedPack.digest()).put("issuedPackVersion",parsedPack.version()).toString())
            return output
        } catch (error: deal.ui.UiDiagnostic) {
            val rejection=CandidateRejected(JSONArray().put(JSONObject().put("stage", "ui").put("code", error.code()).put("message", error.message)
                .put("file", error.file()?.fileName?.toString()).put("line", error.line()).put("column", error.column()).put("expected", error.expected()).put("actual", error.actual())).toString())
            runCatching{StagingReclamation.remove(context,project)}.onFailure{rejection.addSuppressed(it)}
            throw rejection
        } catch (error: Throwable) { runCatching{StagingReclamation.remove(context,project)}.onFailure{error.addSuppressed(it)};throw error }
    }
}

// A nonzero exit alone does not establish invalid generated source. Publication/I/O
// failures can also return 1, and backend defects must never trigger model repair.
internal fun classifyCompilerOutcome(status: Int, raw: String?, appPath: String, projectPath: String) {
    if (status == 0) return
    val report = raw?.let { runCatching { JSONObject(it) }.getOrNull() }
    val diagnostics = report?.optJSONArray("diagnostics")
    val errors = diagnostics?.let { list -> (0 until list.length()).mapNotNull { list.optJSONObject(it) }.filter { it.optString("severity") == "error" } } ?: emptyList()
    val repairable = status == 1 && report?.optInt("version") == 1 && errors.isNotEmpty() && errors.all { diagnostic ->
        val code = diagnostic.optString("code")
        val file = diagnostic.optJSONObject("range")?.optString("file")
        file == appPath && (code.matches(Regex("E[1-5][0-9]{3}")) || code == "E6006") && code != "E2010"
    }
    if (!repairable) throw CompilerOperationFailed(status, errors.map { it.optString("code") }.filter { it.matches(Regex("E[0-9]{4}")) })
    throw CandidateRejected(raw!!.replace(projectPath + "/", "").take(16000))
}
internal class CompilerOperationFailed(val status: Int, val codes: List<String>) : IllegalStateException("Compiler operation failed (status=$status, codes=${codes.joinToString(",")})")

/** The compiled entry filename; the mount must load this exact module. */
internal const val ENTRY_NAME = "experience_entry"

internal class CandidateRejected(val diagnostics: String) : IllegalArgumentException("Generated candidate rejected: " + diagnostics.take(1000))

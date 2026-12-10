import java.util.*;

/** Exercises the same compiler-parsed region mechanism intended for Android construction. */
public final class FragmentRegionsTest {
    /** The rejected region's own SOURCE block; a verdict without one is the review finding. */
    private static String sourceBlock(String message) {
        int at = message.indexOf("\nSOURCE ");
        if (at < 0) throw new AssertionError("Diagnostic retained no offending source: " + message);
        return message.substring(at + 1);
    }
    /** The retained excerpt text only: the line/column and UTF-16 offsets are not evidence. */
    private static String excerptText(String message) {
        String block = sourceBlock(message);
        int at = block.indexOf('\n', block.indexOf(" UTF-16 ["));
        if (at < 0) throw new AssertionError("Diagnostic excerpt has no source text: " + message);
        return block.substring(at + 1);
    }
    private static String rejected(String region, String source, String view) {
        try { FragmentRegions.describe(region.equals("classes") ? source : "", region.equals("fields") ? source : "",
            region.equals("functions") ? source : "", view); }
        catch (IllegalArgumentException error) { return error.getMessage(); }
        throw new AssertionError("Malformed region admitted: " + region + " " + source);
    }
    public static void main(String[] args) {
        String classes = "export class Row { id: string; optional?: number; }";
        String fields = "label: string = \"Budget; 😀\"; rows: Row[] = []; count: number = 0;";
        String functions = "export function title(state: AppState): string { return state.label; }";
        String view = "import * as app from \"./experience\"; import * as ui from \"./platform.dealui-pack\"; export view Main(state: app.AppState): View { ui.Text(text: state.label) }";
        Map<String,Object> facts = FragmentRegions.describe(classes,fields,functions,view);
        if (((List<?>)facts.get("fields")).size() != 3 || ((List<?>)facts.get("classes")).size() != 1 || ((List<?>)facts.get("views")).size() != 1) throw new AssertionError("Missing parsed region facts");
        String chain = "export view Panel(value: number): View { ui.Column() { When(value < 0) { ui.Section() {} } Else When(value === 0) { ui.Text(text: \"Zero\") } Else { ui.Section() {} } } }";
        String expanded = "export view Panel(value: number): View { ui.Column() { When(value < 0) { ui.Section() {} } Else { When(value === 0) { ui.Text(text: \"Zero\") } Else { ui.Section() {} } } } }";
        var chainFacts = FragmentRegions.describe("", "", "", chain);
        String qualified = (String)FragmentQualifier.qualify("", "", chain, Map.of("Panel", "Qualified"), Map.of(), Map.of()).get("view");
        if (!qualified.contains("Else When(") || !qualified.equals(FragmentQualifier.qualify("", "", expanded, Map.of("Panel", "Qualified"), Map.of(), Map.of()).get("view"))) throw new AssertionError("Conditional qualification changed: "+qualified);
        if (!chainFacts.equals(FragmentRegions.describe("", "", "", expanded))) throw new AssertionError("Else When changed region facts");
        var chainView = (Map<?,?>)((List<?>)chainFacts.get("views")).getFirst();
        if (!chainView.get("sections").equals(2) || !chainView.get("elements").equals(List.of("ui.Column", "ui.Section", "ui.Text", "ui.Section"))) throw new AssertionError("Lost conditional branches: "+chainView);
        String renamed = FragmentSyntax.qualify("export class Action { value: number; } export function apply(state: AppState, action: Action): AppState { return state; }",Map.of("Action","f_section_Action","apply","f_section_apply"));
        if (!renamed.contains("class f_section_Action") || !renamed.contains("function f_section_apply") || !renamed.contains("action: f_section_Action")) throw new AssertionError("AST declaration qualification");
        FragmentSyntax.parse(renamed);
        for (String bad : List.of("count: number = 0", "count = 0;", "count: number;", "count: number = [;", "count: number = 0; garbage")) {
            boolean rejected = false;
            try { FragmentRegions.describe("",bad,"",view); } catch (IllegalArgumentException error) { rejected = true; }
            if (!rejected) throw new AssertionError("Invalid field admitted: " + bad);
        }
        // Region-local coordinates must identify the source the writer actually received, not an
        // ambiguous fragment.deal shared by declarations and functions.
        for (String region : List.of("classes","functions","fields")) {
            try {
                FragmentRegions.describe(region.equals("classes") ? "export class Bad { value: number = 0; }" : "",
                    region.equals("fields") ? "value: number = @;" : "",
                    region.equals("functions") ? "export function bad(): number { let value: number = ; return 0; }" : "",view);
                throw new AssertionError("Malformed region admitted: "+region);
            } catch (IllegalArgumentException error) {
                if (!error.getMessage().contains(region+".fragment.deal:"))
                    throw new AssertionError("Diagnostic lost region identity: "+error.getMessage());
            }
        }
        // Every rejected region states the region and the offending source, including the verdicts whose
        // own diagnostic carries no excerpt (an unbalanced field, an unterminated declaration, a field
        // without its name and type, and executable top-level code). Regional repair stagnation reads
        // that source, so a verdict without it would never stop a repeated repair (docs/spec-v0.8.md:523).
        String[][] verdicts = {
            {"fields", "value: number = 3;}"},
            {"fields", "value: number = 3"},
            {"fields", "value = 3;"},
            {"fields", "value: number = @;"},
            {"classes", "let probe: number = 3;"}
        };
        for (String[] verdict : verdicts) {
            String message = rejected(verdict[0], verdict[1], view);
            String block = sourceBlock(message);
            if (!block.startsWith("SOURCE " + verdict[0] + ".fragment.deal UTF-16 ["))
                throw new AssertionError("Diagnostic lost its rejected region: " + message);
            if (!block.contains(verdict[1]))
                throw new AssertionError("Diagnostic lost its offending source: " + message);
        }
        // Unrelated source that the excerpt window never reaches is no progress: an insertion far above
        // the reported place moves every position but leaves the retained offending source identical.
        String stable = "alpha: number = 1; beta: number = 2; gamma: number = 3; delta: number = 4; epsilon: number = 5; zeta: number = 6; value: number = 3;}";
        String shifted = "pad: string = \"x\"; " + stable;
        String changed = stable.replace("value: number = 3;}", "value: number = 4;}");
        String retained = rejected("fields", stable, view), moved = rejected("fields", shifted, view), repaired = rejected("fields", changed, view);
        if (!excerptText(retained).equals(excerptText(moved)))
            throw new AssertionError("An unrelated edit changed the retained offending source: " + moved);
        if (excerptText(retained).equals(excerptText(repaired)))
            throw new AssertionError("A changed offending source kept the same excerpt: " + repaired);
        System.out.println("fragment regions: compiler-parsed fields, declarations, views, diagnostic region identity, rejected-region source and qualification passed");
    }
}

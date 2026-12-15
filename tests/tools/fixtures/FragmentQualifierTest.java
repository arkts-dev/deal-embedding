import java.util.*;
import java.nio.file.*;
import deal.ui.UiParser;

public final class FragmentQualifierTest {
    private static void preservationRanges() {
        String view="export view Panel(): View { }";
        String declaration="export function declared(third: AppState): AppState { /* {value: 1} */ return {value: 1}; }";
        String helpers="// 😀 before all node ranges\r\nexport function first(left: AppState): AppState { /* {value: 1} */ let text: string = \"{value: 1}\"; return {value: 1}; }\r\n"
            +"export function second(right: AppState): AppState { return {value: 1}; }\r\n"
            +"export function repeated(state: AppState, flag: boolean): AppState { if(flag) { return {value: 1}; } return {value: 1}; }\r\n"
            +"export function trailing(state: AppState): AppState { return {value: 1, /* keep 😀 } */}; }\r\n"
            +"export function nested(state: AppState): AppState { let read: (item: AppState) => number = (item: AppState): number => item.value; return {value: read({value: 1})}; }";
        for(boolean rename:List.of(false,true)) {
            var names=rename?Map.of("declared","qualified_declared","first","qualified_first","second","qualified_second","repeated","qualified_repeated","trailing","qualified_trailing","nested","qualified_nested"):Map.<String,String>of();
            String field=rename?"qualified_value":"value";
            var result=FragmentQualifier.qualify(declaration,helpers,view,names,Map.of("value",field),Map.of("value","number"),List.of("foreign","foreign"),List.of("value"));
            String declarations=(String)result.get("declarations"),code=(String)result.get("helpers");
            // Lookalike comments/strings retain exact bytes; no insertion may be addressed by text.
            if(!declarations.contains("/* {value: 1} */")||!code.contains("/* {value: 1} */")||!code.contains("\"{value: 1}\"")||!code.contains("/* keep 😀 } */"))throw new AssertionError("Preservation corrupted authored text: "+declarations+code);
            var checked=FragmentSyntax.checked(Map.of(FragmentSyntax.MODULE,"class AppState { "+field+": number; foreign: number; }\n"+declarations+code));
            FragmentSyntax.valid(checked);
            int literals=0;
            for(var entry:checked.modules().get(FragmentSyntax.MODULE).checks().constructedClassDecls().entrySet())if(entry.getKey() instanceof deal.ast.ObjectLiteralExpr literal&&entry.getValue().name().equals("AppState")) {
                var properties=literal.properties().stream().filter(p->p.name().equals("foreign")).toList();
                if(properties.size()!=1)throw new AssertionError("Preservation inserted zero/multiple times: "+code);
                var property=properties.getFirst();
                var owner=checked.modules().get(FragmentSyntax.MODULE).ast().statements().stream().map(FragmentSyntax::unwrap).filter(n->n instanceof deal.ast.FunctionDeclaration f&&f.span().startScalarOffset()<=literal.span().startScalarOffset()&&f.span().endScalarOffset()>=literal.span().endScalarOffset()).map(n->(deal.ast.FunctionDeclaration)n).findFirst().orElseThrow();
                if(!(property.value() instanceof deal.ast.MemberAccessExpr member)||!member.field().equals("foreign")||!(member.object() instanceof deal.ast.IdentifierExpr receiver)||!receiver.name().equals(owner.params().getFirst().name()))throw new AssertionError("Wrong preservation owner: "+owner.name()+" "+code);
                literals++;
            }
            if(literals!=8)throw new AssertionError("Missing AppState constructions: "+literals);
        }
        var empty=FragmentQualifier.qualify("","export function empty(state: AppState): AppState { return {}; }",view,Map.of(),Map.of(),Map.of(),List.of("foreign"),List.of());
        var checked=FragmentSyntax.checked(Map.of(FragmentSyntax.MODULE,"class AppState { foreign: number; }\n"+empty.get("helpers")));
        FragmentSyntax.valid(checked);
    }
    private static void convergingReaders() {
        var fields=new LinkedHashMap<String,String>();fields.put("value","owned");fields.put("start","published");fields.put("deadline","published");fields.put("begin","published");fields.put("end","published");
        var types=Map.of("value","number","start","number","deadline","number","begin","number","end","number");
        String helpers="// 😀 start deadline\r\nexport function update(state: AppState): AppState { let note: string = \"state.deadline\"; return {value: state.start+state.deadline}; }";
        var result=FragmentQualifier.qualify("",helpers,"export view Panel(): View { }",Map.of(),fields,types,List.of(),List.of("value"));
        String code=(String)result.get("helpers");
        if(!code.contains("state.published+state.published")||!code.contains("\"state.deadline\""))throw new AssertionError("Reader reference projection lost identity: "+code);
        var checked=FragmentSyntax.check(code,Map.of("owned","number","published","number"));FragmentSyntax.valid(checked);
        var fact=(Map<?,?>)FragmentAnalysis.functions(code,Map.of("owned","number","published","number")).get("update");
        if(!fact.get("reads").equals(List.of("state.published")))throw new AssertionError("Reader dependency changed: "+fact);
        for(String body:List.of("return {start: 1};","return {start: state.start, deadline: state.deadline+1};")){
            try{FragmentQualifier.qualify("","export function update(state: AppState): AppState { "+body+" }","export view Panel(): View { }",Map.of(),fields,types,List.of(),List.of("value"));throw new AssertionError("Reader write silently collapsed");}
            catch(IllegalArgumentException expected) { }
        }
    }
    private static void presencePredicate() {
        var app=Path.of("presence/experience.deal");
        var view=Path.of("presence/panel.dealui");
        var pack=Path.of("presence/pack.dealui-pack");
        String imports="import * as app from \"./experience\"; import * as ui from \"./pack.dealui-pack\";\n";
        String body="export view Panel(state: app.AppState): View { When(has(state.row.entry)) { ui.Data(value: true) } Else { ui.Data(value: false) } }";
        var vocabulary=Map.of("./pack.dealui-pack",UiParser.parsePack(pack,"export class Props {value: boolean;} export component Data(props: Props): View;"));
        var result=FragmentQualifier.qualify("","",imports+body,Map.of("Panel","Qualified"),Map.of("row","owned_row"),Map.of());
        String rewritten=(String)result.get("view");
        if(!rewritten.contains("has(state.owned_row.entry)"))throw new AssertionError(rewritten);
        var checker=new deal.ui.UiChecker();
        var logic=checker.parseDeal(app,"export class AppState { owned_row: Record<string, string>; } export function initialState(): AppState { return {owned_row: {}}; }");
        checker.check(view,UiParser.parseViews(view,imports+"// @ui-root\n"+rewritten),app,logic,vocabulary);
    }
    public static void main(String[] args) throws Exception {
        presencePredicate();
        convergingReaders();
        if(args.length>0&&args[0].equals("converging-readers")){System.out.println("reader convergence: one checked publisher, exact references, dependencies and write rejection passed");return;}
        preservationRanges();
        if(args.length>0&&args[0].equals("preservation-ranges")){System.out.println("preservation ranges: comments/strings, identical literals, owners/regions, renames, nested returns, empty/trailing literals and UTF-16 passed");return;}
        var names=Map.of("Row","f_a_Row","Apply","f_a_Apply","apply","f_a_apply","helper","f_a_helper","Panel","f_a_Panel","json","f_a_json");
        var fields=Map.of("value","f_a_value","rows","f_a_rows");
        var types=Map.of("value","number","rows","Row[]");
        String declarations="export class Row { value: number; } export class Apply { value: number; }";
        String helpers="export function helper(value: number): number { return value; } export function apply(state: AppState, action: Apply): AppState { let rows: Row[] = []; for (let row of state.rows) { rows[rows.length] = {value: row.value + action.value}; } let copy: AppState = {value: state.value + helper(action.value), rows: rows}; return copy; }";
        String view="import * as app from \"./experience\"; import * as ui from \"./platform.dealui-pack\"; export view Panel(state: app.AppState): View { ui.Column() { ui.Text(text: \"helper value 😀\") ForEach(state.rows, row: app.Row, key: row.value) { ui.Button(text: \"Tap\", value: row.value, onClick: action app.Apply {value: payload}) } } }";
        var result=FragmentQualifier.qualify(declarations,helpers,view,names,fields,types);
        String code=(String)result.get("helpers"),ui=(String)result.get("view");
        for(String expected:List.of("state.f_a_rows","state.f_a_value","action.value","row.value","value: row.value","f_a_value: state.f_a_value","f_a_helper(action.value)","function f_a_helper(value: number)"))if(!code.contains(expected))throw new AssertionError("Lost contextual identity: "+expected+"\n"+code);
        if(code.contains("action.f_a_value")||code.contains("row.f_a_value"))throw new AssertionError("Retagged foreign member");
        if(!ui.contains("state.f_a_rows")||!ui.contains("row.value")||!ui.contains("app.f_a_Row")||!ui.contains("app.f_a_Apply"))throw new AssertionError(ui);
        FragmentSyntax.parse((String)result.get("declarations")+code);
        var parsedUi=UiParser.parseViews(Path.of("qualified.dealui"),ui);
        var column=(deal.ui.UiModel.Call)parsedUi.views().getFirst().nodes().getFirst();
        var text=(deal.ui.UiModel.Call)column.children().getFirst();
        if(!(text.arguments().get("text") instanceof deal.ui.UiModel.Literal literal)||!"helper value 😀".equals(literal.value()))throw new AssertionError(ui);
        types=Map.of("value","number");
        String shadow="export function helper(state: AppState): number { let helper: number = 4; return helper + state.value; }";
        String renamed=(String)FragmentQualifier.qualify("",shadow,view,names,fields,types).get("helpers");
        if(!renamed.contains("let helper: number = 4")||!renamed.contains("helper + state.f_a_value"))throw new AssertionError("Shadowed local renamed: "+renamed);
        String chains="export class Box { value: number; } export function chain(box: Box | undefined, rows: number[] | undefined, fn: (() => number) | undefined): number { const text: string = `values ${box?.value ?? 0} ${rows?.[0] ?? 0} ${fn?.() ?? 0}`; return box?.value ?? 0; }";
        String printed=FragmentSyntax.qualify(chains,Map.of()); FragmentSyntax.parse(printed);
        String qualified=(String)FragmentQualifier.qualify(chains,"",view,names,fields,types).get("declarations"); FragmentSyntax.parse(qualified);
        for(String source:List.of(printed,qualified))if(!source.contains("?.[")||!source.contains("?.(")||!source.contains("?.value")||!source.contains("`") || source.contains("String("))throw new AssertionError("Lost optional/template semantics: "+source);
        String readonly="export class Snapshot { readonly values: readonly number[]; } export function values(snapshot: Snapshot): readonly number[] { return snapshot.values; }";
        for(String preserved:List.of(FragmentSyntax.qualify(readonly,Map.of()), (String)FragmentQualifier.qualify(readonly,"",view,names,fields,types).get("declarations"))) {
            var parsed=FragmentSyntax.parse(preserved);
            var declaration=(deal.ast.ClassDeclaration)((deal.ast.ExportDeclaration)parsed.statements().getFirst()).declaration();
            if(!declaration.fields().getFirst().readonly() || !((deal.ast.ArrayType)declaration.fields().getFirst().type()).readonly())throw new AssertionError("Erased readonly: "+preserved);
        }
        for(var layers:List.of(List.of(true,false),List.of(false,true),List.of(true,true))) {
            var type=new deal.ui.UiModel.TypeRef("number",false,2,layers);
            var module=UiParser.parseViews(Path.of("arrays.dealui"),"export view Arrays(values: "+type.sourceType("number")+"): View { }");
            if(!module.views().getFirst().parameters().getFirst().type().equals(type))throw new AssertionError("Array layer roundtrip: "+type);
            String source="export class Nested { readonly values: "+type.sourceType("number")+"; }";
            for(String preserved:List.of(FragmentSyntax.qualify(source,Map.of()), (String)FragmentQualifier.qualify(source,"",view,names,fields,types).get("declarations"))) {
                var declaration=(deal.ast.ClassDeclaration)((deal.ast.ExportDeclaration)FragmentSyntax.parse(preserved).statements().getFirst()).declaration();
                var outer=(deal.ast.ArrayType)declaration.fields().getFirst().type();
                if(outer.readonly()!=layers.get(1)||((deal.ast.ArrayType)outer.elementType()).readonly()!=layers.get(0))throw new AssertionError("Array layers erased: "+preserved);
            }
        }
        // Every null/readonly layer survives nominal qualification; none moves to the outer array.
        for(int rank=1;rank<=3;rank++)for(int nulls=0;nulls<(1<<(rank+1));nulls++)for(int mask=0;mask<(1<<rank);mask++) {
            var type=new deal.ui.UiModel.TypeRef("app.Row",(nulls&1)!=0,false);
            for(int depth=0;depth<rank;depth++)type=type.arrayOf((mask&(1<<depth))!=0).withOptional((nulls&(1<<(depth+1)))!=0);
            String arrays="import * as app from \"./experience\"; export view Panel(values: "+type.sourceType(type.name())+"): View { }";
            String rewritten=(String)FragmentQualifier.qualify("","",arrays,names,fields,types).get("view");
            var actual=UiParser.parseViews(Path.of("nullable.dealui"),rewritten).views().getFirst().parameters().getFirst().type();
            if(!actual.equals(type.withName("app.f_a_Row")))throw new AssertionError("Nullable layer changed: "+arrays+" -> "+rewritten);
        }
        // Core UI annotations include nested function signatures: rename nominal leaves inside them,
        // while Record, Error, parameter bindings and every nullish/readonly layer remain intact.
        String signature="(value: app.Row, rows: readonly (app.Row | undefined)[]) => Promise<app.Row | null>";
        String functionView="import * as app from \"./experience\"; export view Panel(callback: "+signature+", strings: Record<string, string>, error: Error): View { }";
        String functionQualified=(String)FragmentQualifier.qualify("","",functionView,names,fields,types).get("view");
        var callback=UiParser.parseViews(Path.of("function-qualified.dealui"),functionQualified).views().getFirst().parameters().getFirst().type();
        var expectedCallback=UiParser.parseViews(Path.of("function-expected.dealui"),functionView.replace("app.Row","app.f_a_Row")).views().getFirst().parameters().getFirst().type();
        if(!callback.equals(expectedCallback)||!functionQualified.contains("Record<string, string>")||!functionQualified.contains("Error"))throw new AssertionError("Lost function annotation identity: "+functionQualified);
        if(args.length>0){Files.createDirectories(Path.of(args[0]));Files.writeString(Path.of(args[0],"qualified.deal"),(String)result.get("declarations")+"export class AppState { f_a_value: number; f_a_rows: f_a_Row[]; }\n"+code);}
        System.out.println("fragment qualifier: contextual state/member/action identities, locals, Unicode and parsed views passed");
    }
}

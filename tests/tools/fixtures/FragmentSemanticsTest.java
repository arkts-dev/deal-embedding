import java.nio.file.*;
import java.util.*;

/** Emit original and both production rewrites for differential compiler/runtime checks. */
public final class FragmentSemanticsTest {
    public static void main(String[] args) throws Exception {
        Path output=Path.of(args[0]);Files.createDirectories(output);
        String templates="""
export function run(): string {
  let render: (value: number) => string = (value: number): string => `value ${value} \\ ${"`"}`;
  let sink: (value: number) => void = (value: number): void => noop(value);
  sink(7);
  let nested: string = `outer ${`inner ${3}`} 😀`;
  let empty: string = ``;
  return render(4) + ":" + nested + ":" + empty;
}
""";
        String updates="""
export function run(): string {
  let n: number = 4;
  n += 3; n -= 1; n *= 2; n /= 3; n %= 3;
  let old: number = n++;
  let current: number = ++n;
  let down: number = n--;
  let preDown: number = --n;
  let rows: number[] = [10,20]; let index: number = 0;
  let previous: number = rows[index++]++;
  rows[index++] /* keep one target evaluation */ += 4;
  let apply: (state: AppState) => number = (state): number => state.value;
  let state: AppState = {value:9};
  let render: (value: number) => string = function(value): string { return `value ${value}`; };
  return `😀 ${n}:${old}:${current}:${down}:${preDown}:${previous}:${index}:${rows[0]}:${rows[1]}:${apply(state)}:${render(4)}`;
}
""";
        String inferred="""
import * as append from "./append";
export function opaque(value: unknown): unknown { return value; }
export function run(): string {
  let value: string | null = "stable";
  if (value === null) { return "missing"; }
  let visits: number = 0;
  for (let index of [1,2]) { if (value === "stable") { visits = visits+1; } }
  while (visits < 3) { let checked: string = value; visits = visits+1; }
  let data: Record<string, unknown> = {nested:{label:value},empty:[],mixed:[1,"two",null],rows:[{id:"row"}]};
  let empty: unknown[] = data.empty as unknown[]; empty.push(false);
  let mixed: unknown[] = data.mixed as unknown[];
  let rows: Record<string, unknown>[] = data.rows as Record<string, unknown>[];
  let numbers: number[] = [1]; let length: number = append.add(numbers);
  let erased: unknown = opaque(numbers); let rejected: boolean = false;
  try { let invalid: unknown[] = erased as unknown[]; } catch (error) { rejected = true; }
  return `${visits}:${empty.length}:${mixed.length}:${rows[0].id as string}:${length}:${rejected ? "true" : "false"}`;
}
""";
        String grouping="""
export function run(): string {
  let handlers: ((x: number) => number)[] = [(x: number): number => x + 1, (x: number): number => x * 2];
  let readonlyHandlers: readonly ((x: number) => number)[] = handlers;
  let first: (x: number) => number = handlers[0]; let second: (x: number) => number = readonlyHandlers[1];
  return `${first(2)}:${second(2)}:${readonlyHandlers.length}`;
}
""";
        String receivers="""
export class Row { ns: number; other: number; }
export function run(): string {
  let direct: AppState = {ns: 1};
  let rows: AppState[] = [direct, direct];
  let flag: boolean = true;
  let alias = flag ? direct : direct;
  let fromAlias: number = alias.ns;
  let fromChoice: number = (flag ? direct : direct).ns;
  let fromSlice: number = rows.slice()[0].ns;
  let fromIndex: number = rows[0].ns;
  let typed: AppState = direct;
  let fromTyped: number = typed.ns;
  let row: Row = {ns: 7, other: 8};
  let unrelated: number = row.ns + row.other;
  return `${fromAlias}:${fromChoice}:${fromSlice}:${fromIndex}:${fromTyped}:${unrelated}`;
}
""";
        String current="""
export function run(): string {
  let value: number;
  const raw: unknown = 7;
  const numeric = typeof raw === "number";
  if (numeric) value = raw; else value = 0;
  let functions: (() => number)[] = [];
  for (let i: number = 0; i < 4; i++) {
    if (i === 1) continue;
    functions.push((): number => i);
  }
  let sum = 0;
  for (const fn of functions) sum += fn();
  let record: Record<string, unknown> = {value};
  if (typeof record.value === "number") value += record.value;
  try { throw {name: "Probe", message: "expected"}; } catch (error: unknown) { value += 1; }
  return `${value}:${sum}:${functions.length}`;
}
""";
        emitPreservation(output);
        emitReturns(output);
        emit(output,"current","",current,Map.of());
        Files.writeString(output.resolve("append.deal"),"export function add(values: number[]): number { return values.push(2); }\n");
        emit(output,"templates","",templates,Map.of());
        emit(output,"updates","export class AppState { value: number; }\n",updates,Map.of("value","qualified_value"));
        FragmentSyntax.HOST.set(Map.of("append.deal",Files.readString(output.resolve("append.deal"))));
        emit(output,"inferred","",inferred,Map.of());
        FragmentSyntax.HOST.remove();
        emit(output,"grouping","",grouping,Map.of());
        emit(output,"receivers","export class AppState { ns: number; }\n",receivers,Map.of("ns","qualified_ns"));
    }
    private static void emitReturns(Path output) throws Exception {
        String partial="export function local(state: AppState): AppState { let next: AppState = {value: state.other+1}; let alias: AppState = next; return alias; }\n"
            +"export function choice(state: AppState): AppState { return state.ready ? {value: state.other+2} : state; }\n"
            +"export function transitive(state: AppState): AppState { return local(state); }\n";
        String complete=partial.replace("{value: state.other+1}","{value: state.other+1, other: state.other, ready: state.ready}").replace("{value: state.other+2}","{value: state.other+2, other: state.other, ready: state.ready}");
        String run="export function run(): string { let on: AppState = {value: 3, other: 10, ready: true}; let off: AppState = {value: 4, other: 20, ready: false}; let a: AppState = local(on); let b: AppState = choice(on); let c: AppState = choice(off); let d: AppState = transitive(off); return `${a.value}:${a.other}:${b.value}:${b.other}:${c.value}:${c.other}:${d.value}:${d.other}`; }\nexport function main(): void { return; }\n";
        String declaration="export class AppState { value: number; other: number; ready: boolean; }\n";
        var types=Map.of("value","number","other","number","ready","boolean");
        var qualified=FragmentQualifier.qualify("",partial,"export view Panel(): View { }",Map.of(),Map.of(),types);
        String original=declaration+complete+run;
        Files.writeString(output.resolve("returns_original.deal"),original);
        Files.writeString(output.resolve("returns_syntax.deal"),FragmentSyntax.qualify(original,Map.of()));
        Files.writeString(output.resolve("returns_qualified.deal"),declaration+qualified.get("helpers")+run);
    }
    private static void emitPreservation(Path output) throws Exception {
        var partial=new StringBuilder();var complete=new StringBuilder();
        for(String owner:List.of("left","right")) {
            String start="export function "+owner+"("+owner+": AppState): AppState { /* 😀 {value: 1} */ let text: string = \"{value: 1}\"; return ";
            partial.append(start).append("{value: 1}; }\n");
            complete.append(start).append("{value: 1, foreign: ").append(owner).append(".foreign}; }\n");
        }
        String run="export function run(): string { let a: AppState = {value: 0, foreign: 11}; let b: AppState = {value: 0, foreign: 22}; let x: AppState = left(a); let y: AppState = right(b); return `${x.value}:${x.foreign}:${y.value}:${y.foreign}`; }\nexport function main(): void { return; }\n";
        String original="export class AppState { value: number; foreign: number; }\n"+complete+run;
        var qualified=FragmentQualifier.qualify("",partial.toString(),"export view Panel(): View { }",Map.of(),Map.of("value","value"),Map.of("value","number"),List.of("foreign"),List.of("value"));
        Files.writeString(output.resolve("preservation_original.deal"),original);
        Files.writeString(output.resolve("preservation_syntax.deal"),FragmentSyntax.qualify(original,Map.of()));
        Files.writeString(output.resolve("preservation_qualified.deal"),"export class AppState { value: number; foreign: number; }\n"+qualified.get("helpers")+run);
    }
    /** The exact syntax facts both printers must keep, independent of the layout they choose. */
    private static String compact(String source) { return source.replaceAll("\\s+",""); }
    private static void emit(Path output,String name,String declarations,String source,Map<String,String> fields) throws Exception {
        source+="\nexport function noop(value: number): void { return; }\nexport function main(): void { return; }\n";
        String view="import * as app from \"./experience\"; import * as ui from \"./platform.dealui-pack\"; export view Panel(state: app.AppState): View { ui.Text(text:\"probe\") }";
        // AppState is composer-owned; every issued field of a case is a number the qualifier renames.
        Map<String,String> types=new TreeMap<>(); fields.keySet().forEach(field -> types.put(field,"number"));
        var qualified=FragmentQualifier.qualify("",source,view,Map.of(),fields,types);
        String renamed=declarations;
        for(var entry:fields.entrySet())renamed=renamed.replace(entry.getKey()+": number",entry.getValue()+": number");
        String qualifiedSource=(String)qualified.get("helpers"),syntaxSource=FragmentSyntax.qualify(declarations+source,Map.of());
        Files.writeString(output.resolve(name+"_original.deal"),declarations+source);
        Files.writeString(output.resolve(name+"_syntax.deal"),syntaxSource);
        Files.writeString(output.resolve(name+"_qualified.deal"),(name.equals("inferred")?"import * as append from \"./append\";\n":"")+renamed+qualifiedSource);
        if(name.equals("grouping")) {
            // An array of functions keeps its grouping: without it the brackets attach to the function's
            // result, so `((x: number) => number)[]` would print as a function returning `number[]`.
            for(String printed:List.of(syntaxSource,qualifiedSource)) {
                if(!compact(printed).contains("handlers:((x:number)=>number)[]"))throw new AssertionError("Lost function array grouping: "+printed);
                if(!compact(printed).contains("readonly((x:number)=>number)[]"))throw new AssertionError("Lost readonly function array grouping: "+printed);
            }
        }
        if(name.equals("receivers")) {
            // Every AppState receiver is rewritten, whichever way the value was reached.
            for(String expected:List.of("alias.qualified_ns","(flag ? direct : direct).qualified_ns","rows.slice()[0].qualified_ns","rows[0].qualified_ns","typed.qualified_ns","row.ns + row.other"))
                if(!compact(qualifiedSource).contains(compact(expected)))throw new AssertionError("Missed AppState receiver: "+expected+"\n"+qualifiedSource);
            // A record field of another class keeps its authored identity.
            if(qualifiedSource.contains("row.qualified_ns")||qualifiedSource.contains("row.qualified_other"))throw new AssertionError("Retagged a foreign record field: "+qualifiedSource);
            // The same receivers through the initializer-entry point.
            String conditional=FragmentQualifier.expression("(flag ? state : state).ns",Map.of(),fields,types,"number",Map.of("flag","boolean","state","AppState"));
            if(!compact(conditional).contains("(flag?state:state).qualified_ns"))throw new AssertionError("Missed conditional receiver: "+conditional);
            String sliced=FragmentQualifier.expression("rows.slice()[0].ns",Map.of(),fields,Map.of("ns","number","rows","AppState[]"),"number",Map.of("rows","AppState[]"));
            if(!compact(sliced).contains("rows.slice()[0].qualified_ns"))throw new AssertionError("Missed container receiver: "+sliced);
        }
        if(name.equals("updates")) {
            String expression=FragmentQualifier.expression("(state): number => state.value",Map.of(),fields,Map.of("value","number"),"(state: AppState) => number",Map.of());
            if(!expression.contains("state.qualified_value"))throw new AssertionError(expression);
            // Removed unused embedding-only substitution entries: production printing is the
            // compiler printer; executable updates above remain differential runtime assertions.
            if(!syntaxSource.contains("+=")||!syntaxSource.contains("++"))throw new AssertionError(syntaxSource);
        }
    }
}

import java.util.*;

/** Batch transport is the ordered product of individual mechanisms, not policy. */
public final class FragmentMechanismsTest {
    private static String quote(String value) { return "\""+deal.codegen.jvm.JvmJson.escapeString(value)+"\""; }
    private static String request(String operation,String input) { return "{\"function\":"+quote(operation)+",\"input\":"+quote(input)+"}"; }
    private static void expressionRoots() {
        var types=Map.of("value","number","other","number","ns","number[]");
        String unrelated="function unrelated(state: AppState): number { state.ns[0] = 9; return Date.now(); } ";
        record Case(String context,String expression,String read,String write,String call,boolean indirect) {}
        var cases=List.of(
            new Case(unrelated,"state.value","state.value",null,null,false),
            new Case("function leaf(state: AppState): number { return state.other; } function middle(state: AppState): number { return leaf(state); } "+unrelated,"middle(state)","state.other",null,"leaf",false),
            new Case("function leaf(state: AppState): number { state.ns[0] = 7; return state.value; } function middle(state: AppState): number { return leaf(state); }","middle(state)","state.value","state.ns[]","leaf",false),
            new Case("function leaf(state: AppState): number { return state.other; } function invoke(callback: () => number): number { return callback(); }","invoke((): number => leaf(state))","state.other",null,"leaf",false),
            new Case("function leaf(state: AppState): number { return state.other; }","state.ns.map((n: number): number => leaf(state)+n).length","state.other",null,"leaf",false),
            new Case("function leaf(): number { return Date.now(); } function middle(): number { return leaf(); }","middle()",null,null,"Date.now",false),
            // DEAL proves recursive scalar summaries when the closure has no stores or opaque calls.
            new Case("function recurse(): number { return recurse(); }","recurse()",null,null,"recurse",false),
            new Case("function recurse(state: AppState): number { state.ns[0] = 9; return recurse(state); }","recurse(state)",null,"state.ns[]","recurse",true),
            new Case("function broken(): number { return missing; }","state.value","state.value",null,null,true),
            new Case("function partial(state: AppState): AppState { return {value: state.other}; }","partial(state).value","state.other",null,"partial",false)
        );
        for(var test:cases) {
            String source=test.context()+"\nfunction fragmentExpression(state: AppState): unknown { return "+test.expression()+"; }";
            var safety=FragmentQualifier.prepare(source,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()));
            var selected=FragmentAnalysis.roots(safety,"fragmentExpression");
            if(!selected.keySet().equals(Set.of("fragmentExpression")))throw new AssertionError("Expression selected unrelated roots: "+selected);
            if(!FragmentAnalysis.roots(safety,null).containsKey("fragmentExpression"))throw new AssertionError("Function entry omitted");
            if(safety.diagnostics().stream().noneMatch(d->d.severity().equals("error"))) {
                var dependency=FragmentQualifier.prepare(source,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()),true);
                if(!FragmentAnalysis.roots(dependency,"fragmentExpression").keySet().equals(Set.of("fragmentExpression")))throw new AssertionError("Dependency projection selected unrelated roots");
            }
            var expected=(Map<?,?>)FragmentAnalysis.functions(source,types).get("fragmentExpression");
            var actual=FragmentAnalysis.expression(test.expression(),types,test.context());
            if(!actual.equals(expected))throw new AssertionError("Selected-root facts differ: "+test+"\n"+expected+"\n"+actual);
            if(test.read()!=null&&!((Collection<?>)actual.get("reads")).contains(test.read()))throw new AssertionError("Transitive read lost: "+test+actual);
            if(test.write()!=null&&!((Collection<?>)actual.get("borrowedWrites")).contains(test.write()))throw new AssertionError("Transitive write lost: "+test+actual);
            if(test.call()!=null&&!((Collection<?>)actual.get("calls")).contains(test.call()))throw new AssertionError("Transitive call lost: "+test+actual);
            if(!Boolean.valueOf(test.indirect()).equals(actual.get("indirect")))throw new AssertionError("Safety completeness changed: "+test+actual);
        }
        var clean=FragmentAnalysis.expression("state.value",types,unrelated);
        if(!((Collection<?>)clean.get("calls")).isEmpty()||!((Collection<?>)clean.get("writes")).isEmpty())throw new AssertionError("Uncalled context contaminated effects: "+clean);
        var partial=FragmentAnalysis.expression("partial(state).value",types,"function partial(state: AppState): AppState { return {value: state.other}; }");
        if(((Collection<?>)partial.get("reads")).contains("state.ns"))throw new AssertionError("Synthetic dependency returned: "+partial);
        String occupied="function fragmentExpression(state: AppState): number { return state.other; } function fragmentExpression_(state: AppState): number { return state.value; }";
        var collision=FragmentAnalysis.expression("fragmentExpression(state)",types,occupied);
        if(!((Collection<?>)collision.get("reads")).contains("state.other")||Boolean.TRUE.equals(collision.get("indirect")))throw new AssertionError("Expression wrapper captured context: "+collision);
        var previous=FragmentSyntax.HOST.get();
        try {
            FragmentSyntax.HOST.set(Map.of("expression-dependency.deal","export function clock(): number { return Date.now(); }"));
            var imported=FragmentAnalysis.expression("helper.clock()",types,"import * as helper from \"expression-dependency\";");
            if(!((Collection<?>)imported.get("calls")).contains("Date.now")||Boolean.TRUE.equals(imported.get("indirect")))throw new AssertionError("Imported transitive effect lost: "+imported);
        } finally { FragmentSyntax.HOST.set(previous); }
    }
    private static void returnProjection() {
        var types=Map.of("value","number","other","number","untouched","number","ready","boolean","ns","number[]");
        record Case(String body,List<String> reads,List<String> supplies,Map<String,Set<String>> guards) {}
        var cases=List.of(
            new Case("return {value: 1};",List.of(),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("let next: AppState = {value: 1}; let alias: AppState = next; return alias;",List.of(),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("return state.ready ? {value: 1} : state;",List.of("state.ready"),List.of("state.value"),Map.of("state.ready",Set.of("state.value"))),
            new Case("return state.ready ? {value: state.other} : {other: state.value};",List.of("state.other","state.ready","state.value"),List.of("state.other","state.value"),Map.of("state.ready",Set.of("state.value"),"!state.ready",Set.of("state.other"))),
            new Case("let next: AppState = state.ready ? {value: state.other} : state; return next;",List.of("state.other","state.ready"),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("if(state.ready) { let next: AppState = {value: state.other}; return next; } return state;",List.of("state.other","state.ready"),List.of("state.value"),Map.of("state.ready",Set.of("state.value"))),
            new Case("let unused: AppState = {value: 1}; return state;",List.of(),List.of(),Map.of()),
            new Case("let next: AppState = {value: state.other}; return {value: next.value};",List.of("state.other"),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("let next: AppState = {value: 1}; return {value: next.other};",List.of("state.other"),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("let next: AppState = {value: 1}; let x: number = next.other; return next;",List.of("state.other"),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("let next: AppState = {value: state.value}; return next;",List.of("state.value"),List.of(),Map.of()),
            new Case("return {value: pick({value: 1})};",List.of("state.other"),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("if(state.ready) { return state; } let next: AppState = {value: 1}; return next;",List.of("state.ready"),List.of("state.value"),Map.of("!state.ready",Set.of("state.value"))),
            new Case("try { let next: AppState = {value: 1}; return next; } catch(error) { return state; }",List.of(),List.of("state.value"),Map.of("",Set.of("state.value"))),
            new Case("let next: AppState = {value: 1}; let unrelated: Record<string, unknown> = {__fragmentPreserved: true}; return next;",List.of(),List.of("state.value"),Map.of("",Set.of("state.value")))
        );
        for(var test:cases){
            String text="function pick(candidate: AppState): number { return candidate.other; } function update(state: AppState): AppState { "+test.body()+" }";
            var fact=(Map<?,?>)FragmentAnalysis.functions(text,types).get("update");
            if(!fact.get("reads").equals(test.reads())||!fact.get("supplies").equals(test.supplies())||!fact.get("suppliesByGuard").equals(test.guards())||Boolean.TRUE.equals(fact.get("indirect")))throw new AssertionError("Return projection: "+test+"\n"+fact);
            // Safety always checks real preservation, never dependency-only placeholders.
            var safety=FragmentQualifier.prepare(text,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()));
            FragmentSyntax.valid(safety);
            if(safety.modules().get(FragmentSyntax.MODULE).source().contains("null as unknown"))throw new AssertionError("Analysis placeholder escaped into safety");
        }
        String helper="function helper(candidate: AppState): AppState { let next: AppState = {value: candidate.other}; return next; } function update(state: AppState): AppState { return helper(state); }";
        var transitive=(Map<?,?>)FragmentAnalysis.functions(helper,types).get("update");
        if(!transitive.get("reads").equals(List.of("state.other"))||!transitive.get("supplies").equals(List.of("state.value")))throw new AssertionError("Helper return projection: "+transitive);
        var observed=FragmentAnalysis.expression("helper(state).other",types,helper);
        if(!observed.get("reads").equals(List.of("state.other")))throw new AssertionError("Authored helper result read lost: "+observed);
        var borrowed=(Map<?,?>)FragmentAnalysis.functions("function update(state: AppState): AppState { let next: AppState = {value: 1}; next.ns[0] = 9; return next; }",types).get("update");
        if(!((Collection<?>)borrowed.get("borrowedWrites")).contains("state.ns[]"))throw new AssertionError("Non-direct preservation hid borrowed mutation: "+borrowed);
        var invalid=(Map<?,?>)FragmentAnalysis.functions("function update(state: AppState): AppState { let next: AppState = {value: missing}; return next; }",types).get("update");
        if(!Boolean.TRUE.equals(invalid.get("indirect")))throw new AssertionError("Invalid closure became a safety proof: "+invalid);
    }
    private static void dependencyContinuation() {
        var types=Map.of("value","number","other","number","rows","Row[]","callback","(n: number) => number","optional","number | undefined");
        String context="class Row { value: number; } ";
        for(String body:List.of(
                "let next: AppState = {value: 1}; return {value: state.other};",
                "let next: AppState = {value: 1}; return {value: next.other};",
                "let next: AppState = {value: 1}; return {value: readOther(next)};",
                "try { let next: AppState = {value: 1}; return {value: next.other}; } catch(error) { return state; }")) {
            String text=context+"function readOther(candidate: AppState): number { return candidate.other; } function update(state: AppState): AppState { "+body+" }";
            var safety=FragmentQualifier.prepare(text,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()));
            FragmentSyntax.valid(safety);
            var effects=deal.amend.EffectAnalysis.summarize(safety,new LinkedHashSet<>(FragmentAnalysis.roots(safety,null).values()));
            var dependencies=FragmentQualifier.prepare(text,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()),true,FragmentQualifier.observedPreservation(safety,effects.values()));
            FragmentSyntax.valid(dependencies);
            String safetyText=safety.modules().get(FragmentSyntax.MODULE).source(),dependencyText=dependencies.modules().get(FragmentSyntax.MODULE).source();
            var fact=(Map<?,?>)FragmentAnalysis.functions(text,types).get("update");
            if(!fact.get("reads").equals(List.of("state.other"))||Boolean.TRUE.equals(fact.get("indirect")))throw new AssertionError("Synthetic preservation terminated authored reads: "+body+fact);
            if(safetyText.contains("null as unknown")||!dependencyText.contains("null as unknown")||dependencyText.contains("PRESERVATION_INPUT"))throw new AssertionError("Analysis placeholder crossed projection boundary");
            var emitted=FragmentQualifier.qualify(context,text.substring(context.length()),"export view Panel(): View { }",Map.of(),Map.of(),types);
            if((emitted.get("declarations").toString()+emitted.get("helpers")).contains("null as unknown"))throw new AssertionError("Analysis placeholder escaped into emitted program");
        }
        // Eliminating synthetic throws must not make a real authored throw fall through.
        var thrown=(Map<?,?>)FragmentAnalysis.functions(context+"function update(state: AppState): AppState { let next: AppState = {value: 1}; throw {name: \"X\", message: \"stop\"}; return {value: state.other}; }",types).get("update");
        if(!((Collection<?>)thrown.get("reads")).isEmpty())throw new AssertionError("Authored abrupt completion was neutralized: "+thrown);
        // Admission still sees actual preservation aliases, including borrowed array writes.
        var mutation=(Map<?,?>)FragmentAnalysis.functions(context+"function update(state: AppState): AppState { let next: AppState = {value: 1}; next.rows[0].value = 9; return next; }",types).get("update");
        if(!((Collection<?>)mutation.get("borrowedWrites")).contains("state.rows[].value"))throw new AssertionError("Dependency placeholder granted safety: "+mutation);
    }
    private static void externalEffects() {
        var previous=FragmentSyntax.HOST.get();
        try {
            FragmentSyntax.HOST.set(Map.of("external.d.deal","export function fact(): number;"));
            String text="import * as host from \"external\"; function update(state: AppState): AppState { return {value: host.fact()}; }";
            var snapshot=FragmentQualifier.prepare(text,Map.of("value","number"),new HashSet<>(),List.of("value"));FragmentSyntax.valid(snapshot);
            var fact=(Map<?,?>)FragmentAnalysis.functions(text,Map.of("value","number")).get("update");
            if(Boolean.TRUE.equals(fact.get("indirect"))||!((List<?>)fact.get("unknowns")).isEmpty())throw new AssertionError("Core scalar boundary memory summary lost: "+fact);
            FragmentSyntax.HOST.set(Map.of("external.d.deal","export function fact(): number; export function inspect(value: number[]): number;"));
            var reference=(Map<?,?>)FragmentAnalysis.functions("import * as host from \"external\"; function probe(state: AppState): number { return host.inspect(state.rows); }",Map.of("rows","number[]")).get("probe");
            if(!Boolean.TRUE.equals(reference.get("indirect"))||((List<?>)reference.get("unknowns")).isEmpty())throw new AssertionError("Reference-bearing host uncertainty erased: "+reference);
            if(!((Collection<?>)fact.get("reads")).contains("host.fact")||!((Collection<?>)fact.get("calls")).contains("host.fact"))throw new AssertionError("Direct member lost identity: "+fact);
            var transitive=(Map<?,?>)FragmentAnalysis.functions("import * as host from \"external\"; function helper(): number { return host.fact(); } function probe(): number { let run = helper; return run(); }",Map.of()).get("probe");
            if(!((Collection<?>)transitive.get("unresolved")).isEmpty()||!((Collection<?>)transitive.get("calls")).contains("host.fact")||Boolean.TRUE.equals(transitive.get("indirect")))throw new AssertionError("Scalar host boundary lost known helper identity: "+transitive);
            var unknown=(Map<?,?>)FragmentAnalysis.functions("function probe(callback: () => number): number { return callback(); }",Map.of()).get("probe");
            if(((Collection<?>)unknown.get("unresolved")).isEmpty())throw new AssertionError("Unknown callback admitted: "+unknown);
            for(String body:List.of("let captured = host.fact; return 0;","let captured = host.fact; return captured();","let record = {send: host.fact}; return record.send();")) {
                var captured=(Map<?,?>)FragmentAnalysis.functions("import * as host from \"external\"; function probe(): number { "+body+" }",Map.of()).get("probe");
                if(!((Collection<?>)captured.get("reads")).contains("host.fact"))throw new AssertionError("Frozen function capture lost identity: "+captured);
                if(body.contains("return 0")&&((Collection<?>)captured.get("calls")).contains("host.fact"))throw new AssertionError("Capture invented call: "+captured);
            }
        } finally { FragmentSyntax.HOST.set(previous); }
    }
    private static void transportLifetime() {
        var previousSnapshots=FragmentSyntax.SNAPSHOTS.get();
        FragmentSyntax.SNAPSHOTS.set(new LinkedHashMap<>());
        try {
            var hot=Map.of(FragmentSyntax.MODULE,"function shared(): number { return 1; }");
            var snapshot=FragmentSyntax.checked(hot);
            for(int i=0;i<30;i++){
                FragmentSyntax.checked(Map.of(FragmentSyntax.MODULE,"function item"+i+"(): number { return "+i+"; }"));
                if(FragmentSyntax.checked(hot)!=snapshot)throw new AssertionError("Active compiler context evicted by insertion churn");
                if(FragmentSyntax.SNAPSHOTS.get().size()>24)throw new AssertionError("Snapshot bound exceeded");
            }
        } finally { FragmentSyntax.SNAPSHOTS.set(previousSnapshots); }
        var scope=new FragmentMechanisms.TransportSession();
        var first=scope.acquire(Map.of("provider.d.deal","export function value(): number;"),false);
        if(scope.acquire(new LinkedHashMap<>(Map.of("provider.d.deal","export function value(): number;")),false)!=first)throw new AssertionError("Equal closure discarded Session");
        String input="{\"source\":\"import * as p from \\\"provider\\\"; function read(): number { return p.value(); }\",\"types\":{}}";
        String initial=first.invoke("analyzeFunctions",input);
        if(!initial.equals(first.invoke("analyzeFunctions",input)))throw new AssertionError("Reuse changed facts");
        var changed=scope.acquire(Map.of("provider.d.deal","export function value(): string;"),false);
        if(changed==first||!changed.invoke("analyzeFunctions",input).contains("\"indirect\":true"))throw new AssertionError("Changed provider contents reused stale facts");
        if(scope.acquire(Map.of("provider.d.deal","export function value(): number;"),true)==first)throw new AssertionError("Generation reset retained old Session");
        var previous=FragmentSyntax.HOST.get();
        try { first.invoke("describe","{\"classes\":\"\",\"functions\":\"\",\"fields\":\"\",\"view\":\"\"}"); throw new AssertionError("Invalid request accepted"); }
        catch(IllegalArgumentException expected) { /* failures also restore the caller's context */ }
        if(FragmentSyntax.HOST.get()!=previous)throw new AssertionError("Session leaked host closure");
    }
    private static void checkingContext() {
        var types=Map.of("value","number","rows","number[]");
        var variables=Map.of("state","AppState");
        String context="// 😀 context\r\nfunction read(state: AppState): number { return state.value; }\nimport * as day from \"embedding/day\";";
        var facts=FragmentAnalysis.elaborate("read(state)",types,context,"number",variables,Map.of("read","qualifiedRead"),Map.of("value","qualifiedValue"));
        if(!facts.get("reads").equals(List.of("state.value"))||!facts.get("source").equals("qualifiedRead(state)")||Boolean.TRUE.equals(facts.get("indirect")))throw new AssertionError("Checking/emission context diverged: "+facts);
        var unsafe=FragmentAnalysis.elaborate("mutate(state)",types,"function mutate(state: AppState): number { state.rows[0] = 9; return state.value; }","number",variables,Map.of(),Map.of());
        if(!((Collection<?>)unsafe.get("borrowedWrites")).contains("state.rows[]"))throw new AssertionError("Elaboration lost mutation: "+unsafe);
        var external=FragmentAnalysis.elaborate("day.localDay()",types,context,"number",variables,Map.of(),Map.of());
        if(Boolean.TRUE.equals(external.get("indirect"))||!((Collection<?>)external.get("calls")).contains("day.localDay"))throw new AssertionError("Scalar memory facts lost external clock call identity: "+external);
        for(String broken:List.of("function broken(): boolean { return invocationCurrent(); }", "function broken(): number { return missing; }")) {
            try { FragmentAnalysis.elaborate("state.value",types,broken,"number",variables,Map.of(),Map.of());throw new AssertionError("Incomplete closure admitted"); }
            catch(IllegalArgumentException expected) { if(!expected.getMessage().contains("E2001"))throw expected; }
        }
        try { FragmentAnalysis.elaborate("state.value",types,"","boolean",variables,Map.of(),Map.of());throw new AssertionError("Expected type lost"); }
        catch(IllegalArgumentException expected) { }
        String partial="function partial(state: AppState): AppState { return {value: 7}; }";
        for(String expression:List.of("partial(state).value","partial(state).rows.length","((value: AppState): number => value.rows.length)(partial(state))")) {
            var expected=FragmentAnalysis.expression(expression,types,partial);
            var actual=new LinkedHashMap<>(FragmentAnalysis.elaborate(expression,types,partial,"unknown",variables,Map.of(),Map.of()));
            actual.remove("source");
            if(!actual.equals(expected))throw new AssertionError("Normalized expression context changed safety/dependency facts: "+expression+"\n"+expected+"\n"+actual);
        }
        // UTF-16 offsets are module-local. A smaller imported body overlapping a local
        // reducer's literal must never become that literal's lexical owner.
        String local="import * as other from \"offset-collision\"; function partial(state: AppState): AppState { let padding: number = 1; return {value: state.value}; }";
        var snapshot=FragmentQualifier.prepare(local,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()));
        int offset=FragmentQualifier.constructions(snapshot).getFirst().span().startScalarOffset();
        String prefix="export function collision(): number ";
        String imported=" ".repeat(offset-prefix.length()-2)+prefix+"{ return 1;                  }";
        var previousHost=FragmentSyntax.HOST.get();
        try {
            FragmentSyntax.HOST.set(Map.of("offset-collision.deal",imported));
            var collision=FragmentAnalysis.elaborate("partial(state).value",types,local,"number",variables,Map.of(),Map.of());
            if(Boolean.TRUE.equals(collision.get("indirect"))||!((Collection<?>)collision.get("reads")).contains("state.value"))throw new AssertionError("Imported offsets captured local construction: "+collision);
        } finally { FragmentSyntax.HOST.set(previousHost); }
        var entry=FragmentAnalysis.elaborate("(((): AppState => { return {value: state.value}; })()).value",types,partial,"number",variables,Map.of(),Map.of());
        if(!((Collection<?>)entry.get("reads")).contains("state.value"))throw new AssertionError("Expression-local construction lost authored read: "+entry);
        System.out.println("checking context: shared safety/emission revision, normalized partial reducers, late import with UTF-16 comment, missing hooks, expected types, borrowed writes and external uncertainty passed");
    }
    private static void providerProjection() {
        String declarations="export function list(): Promise<Record<string, unknown>[]>;";
        String malformed="import * as catalogue from \"host/catalogue\"; export async function broken((: number { return 1; }";
        if(!FragmentMechanisms.neutralProviderCalls(malformed,Map.of("host/catalogue",declarations)).equals(malformed))throw new AssertionError("Malformed source was not returned unchanged for the checker diagnostic");
        String source="import * as catalogue from \"host/catalogue\"; import * as c2 from \"host/catalogue\"; export async function load(state: AppState): Promise<Record<string, unknown>[]> { let first: Record<string, unknown>[] = await catalogue.list(); let second: Record<string, unknown>[] = await c2.list(); return first; }";
        String projected=FragmentMechanisms.neutralProviderCalls(source,Map.of("host/catalogue",declarations));
        if(projected.equals(source)||projected.lines().count()<=source.lines().count())throw new AssertionError("Structured provider calls were not projected");
        if(!projected.startsWith("import * as catalogue from \"host/catalogue\"; import * as c2 from \"host/catalogue\";"))throw new AssertionError("Authored prefix changed");
        if(projected.lines().filter(line->line.startsWith("async function ")).count()!=2)throw new AssertionError("Different-length aliases did not receive one helper each: "+projected);
    }
    public static void main(String[] args) throws Exception {
        checkingContext();
        providerProjection();
        if(args.length==1&&args[0].equals("checking-context"))return;
        externalEffects();
        if(args.length==1&&args[0].equals("external-effects")){System.out.println("external declarations: core scalar memory facts retain call identities; reference-bearing host calls and callbacks retain uncertainty");return;}
        transportLifetime();
        if(args.length==1&&args[0].equals("transport-lifetime")){System.out.println("transport Session: content identity, reuse, reset and host isolation passed");return;}
        dependencyContinuation();
        if(args.length==1&&args[0].equals("dependency-continuation")){System.out.println("dependency continuation: real reads survive synthetic preservation; authored throws and borrowed writes remain authoritative");return;}
        returnProjection();
        if(args.length==1&&args[0].equals("return-projection")){System.out.println("return projection: aliases, conditionals, transitive returns, authored reads, supplies/guards and safety passed");return;}
        expressionRoots();
        if(args.length==1&&args[0].equals("expression-roots")) { System.out.println("expression roots: safety/dependency selection, transitive reads/writes/callbacks/imports/unknowns and full-closure checking passed"); return; }
        // Lexer-only failures must retain their actual diagnostic, including its source span.
        for(String malformed:List.of("// 😀\r\nlet x = @;", "let x = \"\\q\";")) {
            var lexerDiagnostics=new deal.lexer.Lexer(malformed,"fragment.deal").tokenize().diagnostics();
            if(lexerDiagnostics.isEmpty())throw new AssertionError("Fixture has no lexer diagnostic");
            try { FragmentSyntax.parse(malformed);throw new AssertionError("Malformed input admitted"); }
            catch(IllegalArgumentException failure) {
                for(var diagnostic:lexerDiagnostics) {
                    if(!failure.getMessage().contains(diagnostic.toString()))throw new AssertionError("Lexer evidence lost: "+failure.getMessage());
                    var excerpt=deal.diagnostics.DiagnosticExcerpt.fromSource("fragment.deal",malformed,diagnostic.range());
                    if(excerpt!=null && (!failure.getMessage().contains("SOURCE fragment.deal UTF-16 ["+excerpt.startScalarOffset()+","+excerpt.endScalarOffset()+")\n"+excerpt.text())))
                        throw new AssertionError("Exact source excerpt lost: "+failure.getMessage());
                }
            }
            String response=FragmentMechanisms.invoke("batch","{\"requests\":["+request("analyzeFunctions","{\"source\":"+quote(malformed)+"}")+"]}");
            if(response.contains("Invalid fragment syntax: []")||!response.contains("FRAGMENT_SYNTAX"))throw new AssertionError(response);
        }
        // Fragment failures carry the producer's structured advice, which terminal toString omits.
        for(String malformed:List.of("function probe(): void { let pending: number = ; }",
                "function probe(): void { for (let i: number = 0; i <; i++) {} }",
                "class Item { value: number = 1; }")) {
            var parsed=new deal.parser.Parser(new deal.lexer.Lexer(malformed,"functions.fragment.deal").tokenize().tokens(),"functions.fragment.deal").parse();
            var guided=parsed.diagnostics().stream().filter(d->d.facts()!=null && !d.facts().guidance().isEmpty()).toList();
            if(guided.isEmpty())throw new AssertionError("Fixture has no compiler guidance: "+malformed);
            try { FragmentSyntax.parse(malformed,"functions.fragment.deal");throw new AssertionError("Malformed input admitted"); }
            catch(IllegalArgumentException failure) {
                for(var diagnostic:guided) {
                    if(!failure.getMessage().contains(diagnostic.toString()))throw new AssertionError("Diagnostic lost: "+failure.getMessage());
                    for(var guidance:diagnostic.facts().guidance())
                        if(!failure.getMessage().contains("GUIDANCE "+diagnostic.code()+": "+guidance))throw new AssertionError("Compiler guidance lost: "+failure.getMessage());
                }
                if(!failure.getMessage().contains("SOURCE functions.fragment.deal UTF-16 ["))throw new AssertionError("Source excerpt lost: "+failure.getMessage());
            }
        }
        String repeated="import * as session from \"embedding/session\";\n";
        var analysed=FragmentAnalysis.functions(repeated+repeated+"export function probe(state: AppState): number { return state.ns.toSorted((a: number,b: number): number => a-b).length; }",Map.of("ns","number[]"));
        if(!analysed.toString().contains("intrinsics=[Array.prototype.toSorted]"))throw new AssertionError("Repeated composition import lost compiler facts: "+analysed);
        // Current loop syntax must not hide borrowed writes, including an update reached by continue.
        for(String body:List.of(
                "for (let i = 0; i < state.ns.length; i++) state.ns[i] = 9;",
                "for (let i = 0; i < 1; state.ns[0]++) { i++; continue; }",
                "let held: number[]; held = state.ns; for (let i = 0; i < 1; i++) held[0] = 9;")) {
            var loop=FragmentAnalysis.functions("export function probe(state: AppState): void {"+body+"}",Map.of("ns","number[]"));
            if(((List<?>)((Map<?,?>)loop.get("probe")).get("borrowedWrites")).isEmpty())throw new AssertionError("Loop hid borrowed write: "+loop);
        }
        var localLoop=FragmentAnalysis.functions("export function probe(state: AppState): number { let ns: number[] = []; for (let i = 0; i < 2; i++) ns.push(i); return ns.length; }",Map.of("ns","number[]"));
        var localFacts=(Map<?,?>)localLoop.get("probe");
        if(!((List<?>)localFacts.get("writes")).isEmpty()||!((List<?>)localFacts.get("borrowedWrites")).isEmpty())throw new AssertionError("Fresh loop container treated as borrowed: "+localLoop);
        // Compiler effects cover computed keys and may-alias joins; fresh copies are not borrowed.
        var clock=(Map<?,?>)FragmentAnalysis.functions("function probe(): Record<string, unknown> { return {[String(Date.now())]: 1}; }").get("probe");
        if(!clock.get("calls").toString().contains("Date.now")||!((Collection<?>)clock.get("unknowns")).isEmpty())throw new AssertionError(clock);
        var joined=(Map<?,?>)FragmentAnalysis.functions("function probe(state: AppState, flag: boolean): number { let xs: number[] = []; flag ? xs = state.ns : xs = []; xs[0] = 9; return 0; }",Map.of("ns","number[]")).get("probe");
        if(((Collection<?>)joined.get("borrowedWrites")).isEmpty())throw new AssertionError(joined);
        var copied=(Map<?,?>)FragmentAnalysis.functions("function probe(state: AppState): number { let xs = state.ns.slice(); xs[0] = 9; return xs.length; }",Map.of("ns","number[]")).get("probe");
        if(!((Collection<?>)copied.get("writes")).isEmpty()||!((Collection<?>)copied.get("borrowedWrites")).isEmpty())throw new AssertionError(copied);
        try {
            FragmentQualifier.qualify("","export function helper():number{return 1;} export function caller():number{let f_helper:()=>number=():number=>2;return helper();}","export view Panel(): View {}",Map.of("helper","f_helper"),Map.of(),Map.of());
            throw new AssertionError("Capture admitted");
        }catch(IllegalArgumentException rejection){if(!rejection.getMessage().contains("capture"))throw rejection;}
        var partial=(Map<?,?>)FragmentAnalysis.functions("function probe(state: AppState): AppState { return {value: state.other+1}; }",Map.of("value","number","other","number","untouched","number")).get("probe");
        if(!partial.get("reads").equals(List.of("state.other")))throw new AssertionError("Synthetic preservation dependency: "+partial);
        var explicit=(Map<?,?>)FragmentAnalysis.functions("function probe(state: AppState): AppState { return {value: state.other+1, untouched: state.untouched}; }",Map.of("value","number","other","number","untouched","number")).get("probe");
        if(!((Collection<?>)explicit.get("reads")).contains("state.untouched"))throw new AssertionError("Authored preservation read erased: "+explicit);
        var forged=(Map<?,?>)FragmentAnalysis.functions("function probe(state: AppState): AppState { return {value: /*embedding-preservation*/state.other}; }",Map.of("value","number","other","number")).get("probe");
        if(!forged.get("reads").equals(List.of("state.other")))throw new AssertionError("Authored marker erased dependency: "+forged);
        var reused=(Map<?,?>)FragmentAnalysis.functions("function helper(state: AppState): number { return state.other; } function probe(state: AppState): AppState { return {value: helper(state)}; }",Map.of("value","number","other","number")).get("probe");
        if(!((Collection<?>)reused.get("reads")).contains("state.other"))throw new AssertionError("Transitive authored read erased: "+reused);
        var trailing=FragmentQualifier.prepare("function probe(state: AppState): AppState { return {value: 1,}; }",Map.of("value","number","other","number"),new HashSet<>(),List.of("value","other"));
        FragmentSyntax.valid(trailing);
        var invalidFact=(Map<?,?>)FragmentAnalysis.functions("function probe(): number { return 1; } function broken(): number { return missing; }").get("probe");
        if(!Boolean.TRUE.equals(invalidFact.get("indirect")))throw new AssertionError("Invalid source established summary safety: "+invalidFact);
        String valid="{\"source\":\"state.value + 1\",\"expected\":\"number\",\"names\":{},\"fields\":{\"value\":\"f_value\"},\"types\":{\"value\":\"number\"},\"variables\":{\"state\":\"AppState\"}}";
        String invalid=valid.replace("state.value + 1","(");
        String batch="{\"requests\":["+request("expression",valid)+","+request("expression",invalid)+","+request("analyzeExpression","{\"source\":\"true\"}")+"]}";
        var session=new FragmentMechanisms.Session();
        String direct=FragmentMechanisms.invoke("expression",valid);
        if(!direct.equals(session.invoke("expression",valid)) || !direct.equals(session.invoke("expression",valid)))throw new AssertionError("Memo changed result");
        String other=valid.replace("f_value","f_other");
        if(session.invoke("expression",other).equals(direct))throw new AssertionError("Bindings omitted from memo key");
        String output=session.invoke("batch",batch);
        if(!output.equals(FragmentMechanisms.invoke("batch",batch)))throw new AssertionError("Batch/cache mismatch");
        if(!output.contains(quote(direct)) || !output.contains("FRAGMENT_SYNTAX") || !output.contains("\\\"reads\\\""))throw new AssertionError("Missing success/failure/continuation results: "+output);
        for(int i=0;i<2;i++)try { session.invoke("expression",invalid);throw new AssertionError("Invalid syntax admitted"); }catch(IllegalArgumentException expected) { }
        try { session.invoke("batch","{\"requests\":["+request("batch","{}")+"]}");throw new AssertionError("Recursive batch admitted"); }catch(FragmentSyntax.Fault expected) { }
        // Who a failure is attributable to is the compiler producer's own answer, never the exception
        // class or its text. A request missing its required context is a fault of this mechanism, so it
        // is not reported as a diagnostic about the fragment source.
        try { FragmentMechanisms.invoke("describe","{}");throw new AssertionError("Missing context admitted"); }
        catch(FragmentSyntax.Diagnostic failure) { throw new AssertionError("Missing context became source feedback: "+failure.getMessage()); }
        catch(FragmentSyntax.Fault expected) { }
        String unissuedSpelling="{\"declarations\":\"\",\"helpers\":"+quote("export function probe(): number { return 1; }")+",\"view\":"+quote("export view Main(): View { ui.Text(text: \"hi\") }")+",\"names\":{\"probe\":\"not a name\"},\"fields\":{},\"types\":{}}";
        // A compiler verdict that falls on a module this mechanism did not receive from the caller is a
        // fault of the declaration context it was given, not a diagnostic about the supplied source.
        String brokenClosure=quote("export function value(): number { let x: number = ; }");
        var hostBefore=FragmentSyntax.HOST.get();
        try {
            FragmentSyntax.HOST.set(Map.of("host/broken.d.deal", "export function value(): number { let x: number = ; }"));
            try { FragmentMechanisms.invoke("qualify",unissuedSpelling);throw new AssertionError("Broken declaration context admitted"); }
            catch(FragmentSyntax.Diagnostic failure) { throw new AssertionError("Compiler context became source feedback: "+failure.getMessage()); }
            catch(FragmentSyntax.Fault expected) { }
        } finally { FragmentSyntax.HOST.set(hostBefore); }
        // An unlocated verdict the compiler places in no other module stays the supplied source's own
        // verdict, so an authored spelling the printer refuses is still source feedback.
        try { FragmentMechanisms.invoke("qualify",unissuedSpelling);throw new AssertionError("Unissued spelling admitted"); }
        catch(FragmentSyntax.Diagnostic expected) { }
        // A genuine authored defect is still this mechanism's source diagnostic.
        try { FragmentMechanisms.invoke("describe","{\"classes\":\"\",\"fields\":\"\",\"functions\":"+quote("export function probe(): number { let x: number = ; }")+",\"view\":\"\"}");throw new AssertionError("Authored syntax defect admitted"); }
        catch(FragmentSyntax.Diagnostic expected) { }
        // One batch item's evidenced source diagnostic stays that item's verdict; a fault of the mechanism
        // or its compiler context inside one item is the call's failure, never a per-item source verdict.
        String faulted="{\"requests\":["+request("expression",valid)+","+request("describe","{}")+"]}";
        try { FragmentMechanisms.invoke("batch",faulted);throw new AssertionError("Batch fault became a per-item verdict"); }
        catch(FragmentSyntax.Fault expected) { }
        // The line transport a long-lived harness uses: one call per line, the same results as one
        // process per call, a failure answered on its own line and no result retained between calls.
        // It runs through the real process entries so what the harness consumes is what is tested.
        String first=FragmentMechanisms.invoke("expression",valid),second=FragmentMechanisms.invoke("expression",other);
        Process oneShot=new ProcessBuilder("java","-cp",System.getProperty("java.class.path"),"FragmentMechanisms","expression").redirectError(ProcessBuilder.Redirect.INHERIT).start();
        try(java.io.Writer requests=new java.io.OutputStreamWriter(oneShot.getOutputStream(),java.nio.charset.StandardCharsets.UTF_8)) { requests.write(valid); }
        String oneShotResult=new String(oneShot.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
        if(oneShot.waitFor()!=0)throw new AssertionError("One-shot process entry exited "+oneShot.exitValue());
        if(!oneShotResult.equals(first))throw new AssertionError("One-shot process entry changed the result: "+oneShotResult);
        String view="// 😀 preserved\r\nimport * as ui from \"./platform.dealui-pack\";\r\n// @ui-root\r\nexport view Main(): View { ui.Column() {ui.Text(text: \"} 😀\")} }\r\n// trailing comment }";
        String nodes="ui.Text(text: \"Missing generic need\")\n";
        String appended=FragmentMechanisms.invoke("appendViewNodes","{\"source\":"+quote(view)+",\"nodes\":"+quote(nodes)+"}");
        Process transport=new ProcessBuilder("java","-cp",System.getProperty("java.class.path"),"FragmentMechanisms","serve").redirectError(ProcessBuilder.Redirect.INHERIT).start();
        try(java.io.Writer requests=new java.io.OutputStreamWriter(transport.getOutputStream(),java.nio.charset.StandardCharsets.UTF_8)) {
            requests.write(request("expression",valid)+"\n"+request("expression",invalid)+"\n"+request("expression",valid)+"\n"+request("appendViewNodes","{\"source\":"+quote(view)+",\"nodes\":"+quote(nodes)+"}")+"\n"+request("expression",other)+"\n"+request("describe","{}")+"\n"+"{\"function\":\"qualify\",\"input\":"+quote(unissuedSpelling)+",\"modules\":{\"host/broken.d.deal\":"+brokenClosure+"},\"reset\":true}\n");
        }
        byte[] streamed=transport.getInputStream().readAllBytes();
        if(transport.waitFor()!=0)throw new AssertionError("Line transport exited "+transport.exitValue());
        String wire=new String(streamed,java.nio.charset.StandardCharsets.UTF_8);
        if(!wire.endsWith("\n"))throw new AssertionError("Line transport replied without its line terminator: "+wire);
        String[] answered=wire.split("\n",-1);
        if(answered.length!=8 || !answered[7].isEmpty())throw new AssertionError("Line transport answered "+(answered.length-1)+" of 7 requests: "+wire);
        if(!answered[0].equals("{\"ok\":true,\"value\":"+quote(first)+"}"))throw new AssertionError("Line transport changed the result: "+answered[0]);
        if(!answered[1].startsWith("{\"ok\":false,\"fault\":\"source\",\"error\":\"")||answered[1].contains("\"value\""))throw new AssertionError("Line transport admitted invalid syntax: "+answered[1]);
        if(!answered[2].equals(answered[0]))throw new AssertionError("Line transport did not repeat an unchanged result: "+answered[2]);
        // One reply must stay one line even when the result carries CR/LF of its own.
        if(!answered[3].equals("{\"ok\":true,\"value\":"+quote(appended)+"}"))throw new AssertionError("Line transport framed a multiline result wrongly: "+answered[3]);
        if(!answered[4].equals("{\"ok\":true,\"value\":"+quote(second)+"}"))throw new AssertionError("Line transport lost the last result: "+answered[4]);
        // The two failures a mechanism owns report framework responsibility, so a harness reading this
        // line can never turn them into source repair feedback.
        for(int index:new int[]{5,6}) if(!answered[index].startsWith("{\"ok\":false,\"fault\":\"framework\",\"error\":\"")||answered[index].contains("\"value\""))throw new AssertionError("Line transport reported a mechanism fault as source: "+answered[index]);
        if(!appended.replace("\n"+nodes,"").equals(view) || !appended.contains(nodes+"} }\r\n// trailing"))throw new AssertionError("Root insertion changed original bytes: "+appended);
        String delegated="// 😀 preserved\r\nimport * as widgets from \"./platform.dealui-pack\";\r\nexport view Panel(): View { widgets.Column() {} }\r\n// @ui-root\r\nexport view Main(): View { Panel() }\r\n// after";
        String wrapped=FragmentRegions.appendViewNodes(delegated,"widgets.Text(text: \"Missing\")\n");
        if(!wrapped.contains("widgets.Column() {\nPanel()\nwidgets.Text(text: \"Missing\")\n}"))throw new AssertionError("Delegated root not wrapped: "+wrapped);
        if(!wrapped.startsWith(delegated.substring(0,delegated.indexOf("Panel() }"))) || !wrapped.endsWith(" }\r\n// after"))throw new AssertionError("Unrelated delegated source changed");
        try {FragmentRegions.appendViewNodes("export view Main(): View {}",nodes);throw new AssertionError("Unrooted view accepted");}catch(FragmentSyntax.Fault expected) { }
        System.out.println("syntax transport: batch equals individual results, per-item failure ordering, evidenced source/framework responsibility, binding-sensitive memo, both process entries and multiline line framing passed");
    }
}

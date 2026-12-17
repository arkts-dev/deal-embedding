import deal.ast.*;
import deal.codegen.jvm.JvmJson;
import deal.codegen.jvm.JvmRuntime;
import java.lang.reflect.RecordComponent;
import java.util.*;

/** JSON transport for compiler syntax mechanisms. No composition, admission or recovery policy. */
public final class FragmentMechanisms {
    private FragmentMechanisms() {}
    /** One generation invocation; memoizes mechanism strings and bounded checked compiler artifacts,
     * never compiled DEAL admission verdicts. */
    public static final class Session {
        private final Map<String,String> values = new LinkedHashMap<>();
        private int retained;
        private final Map<String,String> modules;
        public Session() { this(Map.of()); }
        public Session(Map<String,String> modules) { this.modules=Map.copyOf(modules); }
        private final Map<Map<String,String>,deal.amend.SourceSnapshot> snapshots=new LinkedHashMap<>();
        private final Map<FragmentSyntax.TransformKey,deal.amend.SourceSnapshot> transforms=new LinkedHashMap<>();
        public String invoke(String function, String input) {
            var previous=FragmentSyntax.HOST.get();var previousSnapshots=FragmentSyntax.SNAPSHOTS.get();var previousTransforms=FragmentSyntax.TRANSFORMS.get();
            FragmentSyntax.HOST.set(modules);FragmentSyntax.SNAPSHOTS.set(snapshots);FragmentSyntax.TRANSFORMS.set(transforms);
            try { return invokeInContext(function,input); } finally { FragmentSyntax.HOST.set(previous);FragmentSyntax.SNAPSHOTS.set(previousSnapshots);FragmentSyntax.TRANSFORMS.set(previousTransforms); }
        }
        private String invokeInContext(String function,String input) {
            String key = function+"\n"+input;
            String cached = values.get(key);
            if (cached != null) return cached;
            String result = FragmentMechanisms.invoke(function,input,this::invoke);
            int size = key.length()+result.length();
            if (!function.equals("batch") && retained+size <= 524288) { values.put(key,result); retained+=size; }
            return result;
        }
    }
    public static String invoke(String function, String input) {
        return invoke(function,input,FragmentMechanisms::invoke);
    }
    /**
     * The UI checker's memory proof admits a checked host call only when its declaration result is
     * scalar; a validated structured reply is fresh decoded data owned by the caller. Replace only the
     * check copy's structured provider calls with a local fresh-result helper so the view/action plan is
     * checked against the same declarations while the original source, compiled afterwards, keeps the
     * real call. No runtime behavior is emitted from this projection.
     */
    public static String neutralProviderCalls(String source, Map<String,String> declarations) {
        try { return neutralize(source,declarations); }
        catch (FragmentSyntax.Diagnostic | FragmentSyntax.Fault error) { return source; }
    }
    private static String neutralize(String source, Map<String,String> declarations) {
        Map<String,Map<String,FunctionDeclaration>> functions=new LinkedHashMap<>();
        for(var entry:declarations.entrySet()) {
            Map<String,FunctionDeclaration> byName=new LinkedHashMap<>();
            for(var statement:FragmentSyntax.parse(entry.getValue(),entry.getKey()+".d.deal").statements()) {
                var declaration=FragmentSyntax.unwrap(statement);
                if(declaration instanceof FunctionDeclaration function)byName.put(function.name(),function);
            }
            functions.put(entry.getKey(),byName);
        }
        ProgramNode program=FragmentSyntax.parse(source);
        Map<String,String> aliases=new LinkedHashMap<>();
        for(var statement:program.statements())if(statement instanceof ImportDeclaration imported&&functions.containsKey(imported.modulePath()))aliases.put(imported.alias(),imported.modulePath());
        if(aliases.isEmpty())return source;
        List<CallExpr> calls=new ArrayList<>();
        walk(program,node->{if(node instanceof CallExpr call&&call.callee() instanceof MemberAccessExpr member&&member.object() instanceof IdentifierExpr object&&aliases.containsKey(object.name())&&functions.get(aliases.get(object.name())).containsKey(member.field()))calls.add(call);});
        TreeMap<Integer,String[]> edits=new TreeMap<>(Comparator.reverseOrder());
        Map<String,String> helpers=new LinkedHashMap<>();
        List<String> emitted=new ArrayList<>();
        Set<String> used=new HashSet<>();
        int next=0;
        for(var call:calls) {
            var member=(MemberAccessExpr)call.callee();
            var object=(IdentifierExpr)member.object();
            FunctionDeclaration declaration=functions.get(aliases.get(object.name())).get(member.field());
            String result=FragmentSyntax.type(declaration.returnType());
            if(scalar(result))continue;
            int length=member.span().endScalarOffset()-member.span().startScalarOffset();
            String key=aliases.get(object.name())+"#"+member.field()+"#"+Integer.toString(length);
            String helper=helpers.get(key);
            if(helper==null) {
                do {
                    String base="p"+Integer.toString(next++);
                    helper=base.length()>=length?base.substring(0,length):base+"_".repeat(length-base.length());
                } while(used.contains(helper)||source.contains(helper));
                used.add(helper); helpers.put(key,helper);
                var parameters=new ArrayList<String>();
                for(var parameter:declaration.params())parameters.add(parameter.name()+": "+FragmentSyntax.type(parameter.type()));
                String fresh=result.endsWith("[]")?"[]":"{}";
                emitted.add("async function "+helper+"("+String.join(", ",parameters)+"): Promise<"+result+"> { return ((JSON.parse(\""+fresh+"\") as unknown) as "+result+"); }");
            }
            if(helper.length()!=length)throw new IllegalStateException("Provider result helper length changed");
            edits.put(member.span().startScalarOffset(),new String[]{helper,String.valueOf(member.span().endScalarOffset())});
        }
        if(edits.isEmpty())return source;
        StringBuilder result=new StringBuilder(source);
        for(var entry:edits.entrySet())result.replace(entry.getKey(),Integer.parseInt(entry.getValue()[1]),entry.getValue()[0]);
        // Append the checking helpers after every authored byte so authored lines, offsets and slices
        // stay exactly the source the compiler accepted and diagnostics localize to authored bytes.
        for(var line:emitted)result.append('\n').append(line);
        return result.toString();
    }
    private static boolean scalar(String type) {
        return Set.of("number","string","boolean","null","void","undefined","never").contains(type);
    }
    private static void walk(Object node, java.util.function.Consumer<Object> visit) {
        visit.accept(node);
        if(node==null)return;
        if(node instanceof List<?> list) { for(var item:list)walk(item,visit); return; }
        if(node instanceof Optional<?> option) { if(option.isPresent())walk(option.get(),visit); return; }
        if(node instanceof Either.Left<?,?> left) { walk(left.value(),visit); return; }
        if(node instanceof Either.Right<?,?> right) { walk(right.value(),visit); return; }
        if(!(node instanceof Record))return;
        for(RecordComponent component:node.getClass().getRecordComponents()) {
            if(component.getName().equals("span"))continue;
            try { walk(component.getAccessor().invoke(node),visit); } catch(ReflectiveOperationException error) { throw new IllegalStateException(error); }
        }
    }
    private static Map<String,Object> request(String json) {
        try { return object(decode(JvmJson.decode(json,"record",new deal.semantic.ir.SourceOrigin("syntax transport",deal.semantic.ir.SourceSpan.synthetic("syntax transport"),deal.semantic.ir.SourceOriginKind.SYNTHETIC,new deal.semantic.ir.AnchorId(0),null),"syntax transport",Map.of()))); }
        catch (FragmentSyntax.Fault error) { throw error; }
        catch (RuntimeException error) { throw new FragmentSyntax.Fault("Invalid syntax transport request: "+(error.getMessage()==null?error.getClass().getSimpleName():error.getMessage()),error); }
    }
    private static String invoke(String function, String input, java.util.function.BiFunction<String,String,String> call) {
        Map<String,Object> value = request(input);
        if (function.equals("batch")) {
            List<Object> results = new ArrayList<>();
            if (!(value.get("requests") instanceof List<?> requests)) throw new FragmentSyntax.Fault("Expected syntax batch requests");
            for (Object item : requests) {
                Map<String,Object> request = object(item);
                String operation = text(request,"function");
                if (!Set.of("describe","qualify","expression","analyzeFunctions","analyzeExpression","elaborateExpression").contains(operation)) throw new FragmentSyntax.Fault("Unknown batched syntax mechanism");
                // One item's evidenced source diagnostic stays that item's own verdict. A fault of this
                // mechanism, its context or the compiler is not a per-item verdict at all: the batch is
                // one call and its failure is reported as that call's failure.
                try { results.add(Map.of("value",call.apply(operation,text(request,"input")),"code","","message","")); }
                catch (FragmentSyntax.Diagnostic | deal.ui.UiDiagnostic error) {
                    results.add(Map.of("value","","code","FRAGMENT_SYNTAX","message",error.getMessage() == null ? "Invalid fragment syntax" : error.getMessage()));
                }
            }
            return encode(results);
        }
        if (function.equals("appendViewNodes")) return FragmentRegions.appendViewNodes(text(value,"source"),text(value,"nodes"));
        if (function.equals("expression")) return FragmentQualifier.expression(text(value,"source"),strings(value,"names"),strings(value,"fields"),strings(value,"types"),text(value,"expected"),strings(value,"variables"),value.containsKey("context")?text(value,"context"):"");
        return encode(switch(function) {
            case "imports" -> FragmentSyntax.parse(text(value,"source")).statements().stream().filter(statement -> statement instanceof deal.ast.ImportDeclaration).map(statement -> ((deal.ast.ImportDeclaration)statement).modulePath()).toList();
            case "analyzeFunctions" -> FragmentAnalysis.functions(text(value,"source"),value.containsKey("types")?strings(value,"types"):Map.of());
            case "elaborateExpression" -> FragmentAnalysis.elaborate(text(value,"source"),strings(value,"types"),text(value,"context"),text(value,"expected"),strings(value,"variables"),strings(value,"names"),strings(value,"fields"));
            case "analyzeExpression" -> FragmentAnalysis.expression(text(value,"source"),value.containsKey("types")?strings(value,"types"):Map.of(),value.containsKey("context")?text(value,"context"):"");
            case "describe" -> FragmentRegions.describe(text(value,"classes"),text(value,"fields"),text(value,"functions"),text(value,"view"));
            case "qualify" -> FragmentQualifier.qualify(text(value,"declarations"),text(value,"helpers"),text(value,"view"),strings(value,"names"),strings(value,"fields"),strings(value,"types"),value.containsKey("preserved") ? ((List<?>)value.get("preserved")).stream().map(item -> (String)item).toList() : List.of(),value.containsKey("writable") ? ((List<?>)value.get("writable")).stream().map(item -> (String)item).toList() : new ArrayList<>(strings(value,"fields").keySet()));
            default -> throw new FragmentSyntax.Fault("Unknown syntax mechanism");
        });
    }
    private static Object decode(Object value) {
        if (value == null) return null;
        if (value instanceof JvmRuntime.Table table) { Map<String,Object> out = new LinkedHashMap<>(); table.entries.forEach((key,item)->out.put(key,decode(item))); return out; }
        if (value instanceof JvmRuntime.Array array) { List<Object> out = new ArrayList<>(); for(int i=0;i<array.length;i++)out.add(decode(array.elements.get(i))); return out; }
        return value;
    }
    @SuppressWarnings("unchecked") private static Map<String,Object> object(Object value) {
        if (!(value instanceof Map<?,?>)) throw new FragmentSyntax.Fault("Expected syntax transport object"); return (Map<String,Object>)value;
    }
    private static String text(Map<String,Object> value,String key) { if (!(value.get(key) instanceof String text))throw new FragmentSyntax.Fault("Expected syntax text: "+key);return text; }
    private static Map<String,String> strings(Map<String,Object> value,String key) { Map<String,String> out = new LinkedHashMap<>(); object(value.get(key)).forEach((name,item)->{if(!(item instanceof String text))throw new FragmentSyntax.Fault("Expected name binding");out.put(name,text);});return out; }
    private static String encode(Object value) {
        if(value==null)return "null";
        if(value instanceof String text)return "\""+JvmJson.escapeString(text)+"\"";
        if(value instanceof Number || value instanceof Boolean)return value.toString();
        if(value instanceof Map<?,?> map)return map.entrySet().stream().map(e->encode(e.getKey())+":"+encode(e.getValue())).collect(java.util.stream.Collectors.joining(",","{","}"));
        if(value instanceof Collection<?> list)return list.stream().map(FragmentMechanisms::encode).collect(java.util.stream.Collectors.joining(",","[","]"));
        throw new FragmentSyntax.Fault("Unsupported syntax transport value");
    }
    /** One bounded compiler-artifact lifetime per transport scope. A changed declaration closure or
     * explicit reset drops the previous Session; neither failures nor admission verdicts are retained. */
    static final class TransportSession {
        private Session current;
        Session acquire(Map<String,String> modules, boolean reset) {
            if (reset || current == null || !current.modules.equals(modules)) current = new Session(modules);
            return current;
        }
    }
    /** Line-delimited mechanisms. The harness owns the scope and resets it at generation boundaries;
     * EOF/process death releases it. Module contents, not module names alone, identify the closure. A
     * failed call carries the responsibility its mechanism evidenced: only a diagnostic about the
     * supplied fragment source is `source`, everything else is this transport's own fault. */
    private static void serve() throws java.io.IOException {
        java.io.BufferedReader lines = new java.io.BufferedReader(new java.io.InputStreamReader(System.in,java.nio.charset.StandardCharsets.UTF_8));
        java.io.PrintStream replies = new java.io.PrintStream(System.out,true,java.nio.charset.StandardCharsets.UTF_8);
        var scope = new TransportSession();
        for (String line = lines.readLine(); line != null; line = lines.readLine()) {
            Map<String,Object> reply = new LinkedHashMap<>();
            try {
                Map<String,Object> value = request(line);
                reply.put("ok",true); reply.put("value",scope.acquire(value.containsKey("modules")?strings(value,"modules"):Map.of(),Boolean.TRUE.equals(value.get("reset"))).invoke(text(value,"function"),text(value,"input")));
            } catch (RuntimeException error) {
                boolean source = error instanceof FragmentSyntax.Diagnostic || error instanceof deal.ui.UiDiagnostic;
                reply.put("ok",false); reply.put("fault",source ? "source" : "framework"); reply.put("error",error.getClass().getSimpleName()+": "+(error.getMessage()==null ? "Invalid fragment syntax" : error.getMessage()));
            }
            replies.print(encode(reply)+"\n"); replies.flush();
        }
    }
    public static void main(String[] args) throws Exception {
        if (args.length==1 && args[0].equals("serve")) { serve(); return; }
        System.out.print(invoke(args[0],new String(System.in.readAllBytes(),java.nio.charset.StandardCharsets.UTF_8)));
    }
}

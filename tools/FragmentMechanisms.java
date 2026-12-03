import deal.codegen.jvm.JvmJson;
import deal.codegen.jvm.JvmRuntime;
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

import deal.ast.*;
import deal.amend.*;
import deal.checker.ModuleResolver;
import deal.types.Type;
import deal.lexer.Lexer;
import deal.parser.Parser;
import java.nio.file.*;
import java.util.*;

/** Compiler syntax transport. No embedding printer, name resolver or flow analysis. */
public final class FragmentSyntax {
    private FragmentSyntax() {}
    static final String MODULE="fragment.deal";
    static final ModuleResolver NONE=new ModuleResolver() {
        public Map<String,Type> resolveModule(String module,String from,Set<String> active) throws ModuleNotFoundException { throw new ModuleNotFoundException(module); }
        public deal.checker.Symbol.ClassSymbol resolveClassSymbol(String name,String module,String from) throws ModuleNotFoundException { throw new ModuleNotFoundException(module); }
    };
    public static ProgramNode parse(String source) { return parse(source,MODULE); }
    public static ProgramNode parse(String source,String file) {
        var lexed=new Lexer(source,file).tokenize();var parsed=new Parser(lexed.tokens(),file).parse();
        var diagnostics=new ArrayList<>(lexed.diagnostics());diagnostics.addAll(parsed.diagnostics());
        if(!diagnostics.isEmpty()) {
            StringBuilder evidence=new StringBuilder("Invalid fragment syntax: "+diagnostics);
            var retained=new HashSet<deal.diagnostics.DiagnosticExcerpt>();
            for(var diagnostic:diagnostics) {
                if(diagnostic.facts()!=null)for(var guidance:diagnostic.facts().guidance())evidence.append("\nGUIDANCE ").append(diagnostic.code()).append(": ").append(guidance);
                var excerpt=deal.diagnostics.DiagnosticExcerpt.fromSource(file,source,diagnostic.range());
                if(excerpt!=null&&retained.add(excerpt))evidence.append("\nSOURCE ").append(file).append(" UTF-16 [").append(excerpt.startScalarOffset()).append(',').append(excerpt.endScalarOffset()).append(")\n").append(excerpt.text());
            }
            throw new IllegalArgumentException(evidence.toString());
        }
        return parsed.program();
    }
    static StatementNode unwrap(StatementNode n){return n instanceof ExportDeclaration e?e.declaration():n;}
    static String name(Object n){return switch(n){case FunctionDeclaration f->f.name();case ClassDeclaration c->c.name();case ClassField f->f.name();case Parameter p->p.name();case VariableDeclaration v->v.name();case ImportDeclaration i->i.alias();case ForOfStatement f->f.varName();default->null;};}
    static <N> NodeRef<N> ref(SourceSnapshot s,N node){
        @SuppressWarnings("unchecked") var result=(NodeRef<N>)s.nodes().keySet().stream().filter(r->s.node(r)==node).findFirst().orElseThrow();return result;
    }
    static BindingRef binding(SourceSnapshot s,Object declaration){return s.references().stream().filter(r->r.kind()==ReferenceKind.DECLARATION&&s.node(r.occurrence())==declaration).map(r->r.target().orElseThrow()).findFirst().orElseThrow();}
    static String print(SourceSnapshot s,Object n){return SourcePrinter.print(s,ref(s,n),new PrintContext(Map.of(),Map.of())).source();}
    static void valid(SourceSnapshot s){if(s.diagnostics().stream().anyMatch(d->d.severity().equals("error")))throw new IllegalArgumentException("Checked fragment rejected: "+s.diagnostics());}
    record TransformKey(Revision revision,List<SourceEdit> edits) {}
    static final ThreadLocal<Map<TransformKey,SourceSnapshot>> TRANSFORMS=ThreadLocal.withInitial(LinkedHashMap::new);
    static SourceSnapshot transform(SourceSnapshot s,List<SourceEdit> edits){
        var key=new TransformKey(s.revision(),List.copyOf(edits));var cache=TRANSFORMS.get();var previous=cache.get(key);if(previous!=null)return previous;
        var result=SourceTransform.apply(s,edits);if(!result.accepted())throw new IllegalArgumentException("Checked fragment transformation rejected: "+result.diagnostics());
        if(cache.size()>=24)cache.remove(cache.keySet().iterator().next());cache.put(key,result.snapshot());return result.snapshot();
    }
    static String appState(Map<String,String> types){var out=new StringBuilder("class AppState {\n");types.forEach((n,t)->out.append(n).append(": ").append(t).append(";\n"));return out.append("}\n").toString();}
    /** Complete source closure supplied by the host; local test tools read the same declarations. */
    static final ThreadLocal<Map<String,String>> HOST=ThreadLocal.withInitial(Map::of);
    // Invocation-owned compiler artifacts only; admission verdicts never enter this cache.
    static final ThreadLocal<Map<Map<String,String>,SourceSnapshot>> SNAPSHOTS=ThreadLocal.withInitial(LinkedHashMap::new);
    static SourceSnapshot checked(Map<String,String> sources){
        var key=Map.copyOf(sources);var cache=SNAPSHOTS.get();var previous=cache.get(key);
        if(previous!=null)return previous;
        var result=SourceAnalysis.check(key,NONE);
        if(cache.size()>=24)cache.remove(cache.keySet().iterator().next());
        cache.put(key,result);return result;
    }
    static Map<String,String> modules(){
        var out=new LinkedHashMap<>(HOST.get());
        for(var e:Map.of("embedding/graphics","api/graphics.d.deal","embedding/day","api/day.d.deal","embedding/probe","api/probe.d.deal","embedding/session","core/host/session.d.deal","host/storage","dependencies/deal-ui/ui/host/storage.d.deal").entrySet()){
            Path p=Path.of(e.getValue());if(Files.isRegularFile(p))try{out.putIfAbsent(e.getKey()+".d.deal",Files.readString(p));}catch(java.io.IOException error){throw new IllegalStateException(error);}
        }
        return out;
    }
    static SourceSnapshot check(String source,Map<String,String> types){
        var original=parse(source);var statements=new ArrayList<StatementNode>();var imports=new HashSet<String>();
        for(var n:original.statements())if(!(n instanceof ImportDeclaration i)||imports.add(i.alias()+"\n"+i.modulePath()))statements.add(n);
        String text=source;
        var retained=Collections.newSetFromMap(new IdentityHashMap<StatementNode,Boolean>());retained.addAll(statements);
        for(int i=original.statements().size()-1;i>=0;i--){var n=original.statements().get(i);if(!retained.contains(n)){var span=((ImportDeclaration)n).span();text=text.substring(0,span.startScalarOffset())+text.substring(span.endScalarOffset());}}
        if(statements.stream().map(FragmentSyntax::unwrap).noneMatch(n->n instanceof ClassDeclaration c&&c.name().equals("AppState")))text+="\n"+appState(types);
        var sources=modules();sources.put(MODULE,text);return checked(sources);
    }
    static SourceSnapshot rename(SourceSnapshot s,Map<String,String> names,Map<String,String> fields){
        var edits=new ArrayList<SourceEdit>();
        for(var n:s.modules().get(MODULE).ast().statements()){
            Object d=unwrap(n);String old=name(d);
            if(old!=null&&names.containsKey(old)&&!old.equals(names.get(old)))edits.add(new SourceEdit.Rename(binding(s,d),names.get(old)));
            if(d instanceof ClassDeclaration c&&c.name().equals("AppState"))for(var f:c.fields())if(fields.containsKey(f.name())&&!f.name().equals(fields.get(f.name())))edits.add(new SourceEdit.Rename(binding(s,f),fields.get(f.name())));
        }
        return edits.isEmpty()?s:transform(s,edits);
    }
    public static String qualify(String source,Map<String,String> names){
        if(names.isEmpty())return SourcePrinter.print(parse(source)).source();
        var s=check(source,Map.of());valid(s);s=rename(s,names,Map.of());return s.modules().get(MODULE).source();
    }
    /** The public compiler printer's unchecked construction overload handles syntax-only regions. */
    public static String type(TypeNode type){
        String text=SourcePrinter.print(new ProgramNode(type.span(),List.of(new VariableDeclaration(type.span(),"fragmentType",Optional.of(type),null)))).source();
        return text.substring(text.indexOf(':')+1,text.lastIndexOf(';')).strip();
    }
    public static String expression(ExpressionNode expression,String source){
        // Parsing supplied exact bytes keeps authored template/optional-chain spelling and UTF-16 spans.
        var snapshot=SourceAnalysis.check(Map.of(MODULE,source),NONE);
        var candidate=snapshot.nodes().keySet().stream().filter(r->snapshot.node(r) instanceof ExpressionNode e&&e.span().startScalarOffset()==expression.span().startScalarOffset()&&e.span().endScalarOffset()==expression.span().endScalarOffset()).findFirst().orElseThrow();
        return SourcePrinter.print(snapshot,candidate,new PrintContext(Map.of(),Map.of())).source();
    }
}

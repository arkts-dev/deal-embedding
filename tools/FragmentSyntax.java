import deal.ast.*;
import deal.amend.*;
import deal.checker.ModuleResolver;
import deal.diagnostics.CompilerDiagnostic;
import deal.diagnostics.DiagnosticClassification;
import deal.types.Type;
import deal.lexer.Lexer;
import deal.parser.Parser;
import java.nio.file.*;
import java.util.*;

/** Compiler syntax transport. No embedding printer, name resolver or flow analysis. */
public final class FragmentSyntax {
    private FragmentSyntax() {}
    static final String MODULE="fragment.deal";
    /** A failure the compiler evidenced as a diagnostic about the fragment source this mechanism was
     * given. Only this responsibility makes a compiler diagnostic eligible for source repair (docs/spec-v0.9.md#checking). */
    public static final class Diagnostic extends IllegalArgumentException {
        public Diagnostic(String message) { super(message); }
        public Diagnostic(String message,Throwable cause) { super(message,cause); }
    }
    /** A failure of the mechanism or of the compiler context it was given: its own request, the host
     * declaration closure, the compiler contract or the transport. It reports no diagnostic about the
     * supplied fragment source, so it is never source repair evidence. */
    public static final class Fault extends RuntimeException {
        public Fault(String message) { super(message); }
        public Fault(String message,Throwable cause) { super(message,cause); }
    }
    /** Who a failure is attributable to, read from the compiler producer rather than from message text.
     * A diagnostic the producer locates in a module this mechanism did not receive from the caller is a
     * verdict about the host declaration context, and one it classifies against another contract than
     * the source contract is a compiler, runtime or host contract fault: neither is a diagnostic about
     * the supplied fragment source. A diagnostic the producer leaves unlocated stays that source's own
     * verdict, as before, so no verdict is dropped for want of a range. An unproven failure is never
     * reported as source repair evidence (deal DiagnosticCode/DiagnosticClassification). */
    static void evidence(List<CompilerDiagnostic> diagnostics,String supplied,String message) {
        for(var diagnostic:diagnostics) {
            if(!diagnostic.severity().equals("error"))continue;
            String file=diagnostic.range().file();
            if(!file.isEmpty()&&!file.equals(supplied))throw new Fault(message);
            var classification=DiagnosticClassification.forCode(diagnostic.code());
            if(!file.isEmpty()&&classification!=null&&classification.responsibility()!=DiagnosticClassification.Responsibility.SOURCE_CONTRACT)throw new Fault(message);
        }
        throw new Diagnostic(message);
    }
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
            evidence(diagnostics,file,evidence.toString());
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
    static void valid(SourceSnapshot s){if(s.diagnostics().stream().anyMatch(d->d.severity().equals("error")))evidence(s.diagnostics(),MODULE,"Checked fragment rejected: "+s.diagnostics());}
    record TransformKey(Revision revision,List<SourceEdit> edits) {}
    static final ThreadLocal<Map<TransformKey,SourceSnapshot>> TRANSFORMS=ThreadLocal.withInitial(LinkedHashMap::new);
    static SourceSnapshot transform(SourceSnapshot s,List<SourceEdit> edits){
        var key=new TransformKey(s.revision(),List.copyOf(edits));var cache=TRANSFORMS.get();var previous=cache.get(key);if(previous!=null){cache.remove(key);cache.put(key,previous);return previous;}
        var result=SourceTransform.apply(s,edits);if(!result.accepted())evidence(result.diagnostics(),MODULE,"Checked fragment transformation rejected: "+result.diagnostics());
        if(cache.size()>=24)cache.remove(cache.keySet().iterator().next());cache.put(key,result.snapshot());return result.snapshot();
    }
    static String appState(Map<String,String> types){var out=new StringBuilder("class AppState {\n");types.forEach((n,t)->out.append(n).append(": ").append(t).append(";\n"));return out.append("}\n").toString();}
    /** Complete source closure supplied by the host; local test tools read the same declarations. */
    static final ThreadLocal<Map<String,String>> HOST=ThreadLocal.withInitial(Map::of);
    // Invocation-owned compiler artifacts only; admission verdicts never enter this cache.
    static final ThreadLocal<Map<Map<String,String>,SourceSnapshot>> SNAPSHOTS=ThreadLocal.withInitial(LinkedHashMap::new);
    static SourceSnapshot checked(Map<String,String> sources){
        var key=Map.copyOf(sources);var cache=SNAPSHOTS.get();var previous=cache.get(key);
        // Retain the recently reused closure, not just the most recently inserted one.
        // Expression revisions churn this bounded cache; FIFO discarded the shared
        // partial helper context even while every expression was still using it.
        if(previous!=null){cache.remove(key);cache.put(key,previous);return previous;}
        var result=SourceAnalysis.check(key,NONE);
        if(cache.size()>=24)cache.remove(cache.keySet().iterator().next());
        cache.put(key,result);return result;
    }
    static Map<String,String> modules(){
        var out=new LinkedHashMap<>(HOST.get());
        for(var e:Map.of("embedding/graphics","api/graphics.d.deal","embedding/day","api/day.d.deal","embedding/probe","api/probe.d.deal","embedding/session","core/host/session.d.deal","embedding/policy","core/embedding-policy.deal","host/storage","dependencies/deal-ui/ui/host/storage.d.deal").entrySet()){
            Path p=Path.of(e.getValue());if(Files.isRegularFile(p))try{out.putIfAbsent(e.getKey()+(e.getKey().equals("embedding/policy")?".deal":".d.deal"),Files.readString(p));}catch(java.io.IOException error){throw new IllegalStateException(error);}
        }
        return out;
    }
    static SourceSnapshot check(String source,Map<String,String> types){
        var original=parse(source);var statements=new ArrayList<StatementNode>();var imports=new HashSet<String>();
        for(var n:original.statements())if(!(n instanceof ImportDeclaration i)||imports.add(i.alias()+"\n"+i.modulePath()))statements.add(n);
        // Fragment regions can contribute imports independently. One canonical module layout puts
        // their exact source slices first, deduplicating only identical module/alias pairs. This is
        // private elaboration, never an edit of the revision-bound authored source.
        boolean declaration=false,lateImport=false;
        for(var n:original.statements())if(n instanceof ImportDeclaration){if(declaration)lateImport=true;}else declaration=true;
        String text=source;
        if(lateImport){
            var body=new StringBuilder(source);var header=new StringBuilder();
            for(var n:statements)if(n instanceof ImportDeclaration)header.append(source,n.span().startScalarOffset(),n.span().endScalarOffset()).append('\n');
            for(int i=original.statements().size()-1;i>=0;i--){var n=original.statements().get(i);if(n instanceof ImportDeclaration)body.delete(n.span().startScalarOffset(),n.span().endScalarOffset());}
            text=header.append(body).toString();
        }else if(statements.size()!=original.statements().size()){
            var retained=Collections.newSetFromMap(new IdentityHashMap<StatementNode,Boolean>());retained.addAll(statements);
            for(int i=original.statements().size()-1;i>=0;i--){var n=original.statements().get(i);if(!retained.contains(n))text=text.substring(0,n.span().startScalarOffset())+text.substring(n.span().endScalarOffset());}
        }
        if(statements.stream().map(FragmentSyntax::unwrap).noneMatch(n->n instanceof ClassDeclaration c&&c.name().equals("AppState")))text+="\n"+appState(types);
        var sources=modules();sources.put(MODULE,text);return checked(sources);
    }
    /** Reader aliases are a projection onto one field, not two declarations renamed identically.
     * Print compiler-bound occurrences onto one local representative, remove only redundant identity
     * preservation, then check the projected closure before applying ordinary injective renames. */
    static SourceSnapshot projectReaders(SourceSnapshot source,Map<String,String> fields){
        var representatives=new LinkedHashMap<String,String>();var aliases=new LinkedHashMap<String,String>();
        for(var entry:fields.entrySet()){
            String prior=representatives.putIfAbsent(entry.getValue(),entry.getKey());
            if(prior!=null)aliases.put(entry.getKey(),prior);
        }
        if(aliases.isEmpty())return source;
        valid(source);
        var spellings=new LinkedHashMap<BindingRef,String>();
        for(var statement:source.modules().get(MODULE).ast().statements())if(unwrap(statement) instanceof ClassDeclaration c&&c.name().equals("AppState"))
            for(var field:c.fields())if(aliases.containsKey(field.name())){
                String representative=aliases.get(field.name());
                var target=c.fields().stream().filter(f->f.name().equals(representative)).findFirst().orElseThrow();
                if(!deal.types.Types.equals(source.binding(binding(source,field)).type(),source.binding(binding(source,target)).type()))throw new Diagnostic("Converging readers have different checked types");
                spellings.put(binding(source,field),representative);
            }
        String printed=SourcePrinter.print(source,ref(source,source.modules().get(MODULE).ast()),new PrintContext(spellings,Map.of())).source();
        // This intermediate syntax intentionally has duplicate projected declarations. It grants no
        // safety proof. Ranges and contextual construction identity still come from the compiler.
        var modules=modules();modules.put(MODULE,printed);var intermediate=checked(modules);
        var removals=new TreeMap<Integer,Integer>(Comparator.reverseOrder());
        for(var statement:intermediate.modules().get(MODULE).ast().statements())if(unwrap(statement) instanceof ClassDeclaration c&&c.name().equals("AppState")){
            var seen=new HashSet<String>();for(var field:c.fields())if(!seen.add(field.name()))removals.put(field.span().startScalarOffset(),field.span().endScalarOffset());
        }
        var originalLiterals=source.nodes().keySet().stream().filter(r->r.module().equals(MODULE)).map(source::node).filter(n->n instanceof ObjectLiteralExpr).map(n->(ObjectLiteralExpr)n).sorted(Comparator.comparingInt(n->n.span().startScalarOffset())).toList();
        var printedLiterals=intermediate.nodes().keySet().stream().filter(r->r.module().equals(MODULE)).map(intermediate::node).filter(n->n instanceof ObjectLiteralExpr).map(n->(ObjectLiteralExpr)n).sorted(Comparator.comparingInt(n->n.span().startScalarOffset())).toList();
        if(originalLiterals.size()!=printedLiterals.size())throw new IllegalStateException("Reader projection changed construction topology");
        var contextual=source.modules().get(MODULE).checks().constructedClassDecls();
        for(int index=0;index<originalLiterals.size();index++)if(contextual.containsKey(originalLiterals.get(index))&&contextual.get(originalLiterals.get(index)).name().equals("AppState")){
            var literal=printedLiterals.get(index);
            var groups=new LinkedHashMap<String,List<Property>>();for(var p:literal.properties())groups.computeIfAbsent(p.name(),k->new ArrayList<>()).add(p);
            for(var group:groups.values())if(group.size()>1){
                // Only unchanged copy-through can collapse. Never discard an authored assignment.
                String receiver=null;
                for(var p:group){
                    if(!(p.value() instanceof MemberAccessExpr m)||!m.field().equals(p.name())||!(m.object() instanceof IdentifierExpr id)||receiver!=null&&!receiver.equals(id.name()))throw new Diagnostic("Converging readers cannot supply a field: "+p.name());
                    receiver=((IdentifierExpr)((MemberAccessExpr)p.value()).object()).name();
                }
                for(var p:group.subList(1,group.size())){
                    int start=p.span().startScalarOffset(),end=p.span().endScalarOffset();
                    var tokens=new deal.lexer.Lexer(printed.substring(end,literal.span().endScalarOffset()),MODULE).tokenize().tokens();
                    if(!tokens.isEmpty()&&tokens.getFirst().lexeme().equals(","))end+=tokens.getFirst().startScalarOffset()+1;
                    // A final removal leaves the preceding comma as a valid trailing comma.
                    // Removing it instead would overlap the preceding alias's following separator.
                    removals.put(start,end);
                }
            }
        }
        var text=new StringBuilder(printed);for(var range:removals.entrySet())text.delete(range.getKey(),range.getValue());
        modules.put(MODULE,text.toString());var projected=checked(modules);valid(projected);return projected;
    }
    static SourceSnapshot rename(SourceSnapshot s,Map<String,String> names,Map<String,String> fields){
        s=projectReaders(s,fields);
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

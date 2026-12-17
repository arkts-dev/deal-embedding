import deal.ast.*;
import deal.amend.*;
import deal.types.Type;
import deal.ui.UiModel;
import java.util.*;
import java.util.stream.Collectors;

/** Embedding state/view projection over compiler-owned bindings and checked transformations. */
public final class FragmentQualifier {
    private final Map<String,String> names,fields;
    private final Set<String> imports=new HashSet<>();
    private final List<String> roots=new ArrayList<>();
    private final Set<String> viewActions=new LinkedHashSet<>();
    private FragmentQualifier(Map<String,String> names,Map<String,String> fields){this.names=Map.copyOf(names);this.fields=Map.copyOf(fields);}
    private String name(String value){return names.getOrDefault(value,value);}
    private static String indent(int level){return "  ".repeat(level);}
    public static Map<String,Object> qualify(String declarations,String helpers,String view,Map<String,String> names,Map<String,String> fields,Map<String,String> types){
        return qualify(declarations,helpers,view,names,fields,types,List.of(),new ArrayList<>(fields.keySet()));
    }
    public static Map<String,Object> qualify(String declarations,String helpers,String view,Map<String,String> names,Map<String,String> fields,Map<String,String> types,List<String> preserved,List<String> writable){
        var adapter=new FragmentQualifier(names,fields);
        var first=FragmentSyntax.parse(declarations);var second=FragmentSyntax.parse(helpers);
        var declarationsNames=new HashSet<String>();
        for(var n:first.statements()){var d=FragmentSyntax.unwrap(n);if(d instanceof ImportDeclaration i)adapter.imports.add(i.alias());else declarationsNames.add(FragmentSyntax.name(d));}
        var unissued=new LinkedHashSet<String>();
        var source=prepare(declarations+"\n"+helpers,types,unissued,writable);
        FragmentSyntax.valid(source);
        source=FragmentSyntax.rename(source,names,fields);
        var preservation=new TreeMap<Integer,String>(Comparator.reverseOrder());
        if(!preserved.isEmpty()) {
            // Global composed fields need no local nominal replicas: append their unchanged reads only
            // to checked AppState literals, after the local binding-preserving projection.
            for(var e:source.modules().get(FragmentSyntax.MODULE).checks().constructedClassDecls().entrySet())if(e.getKey() instanceof ObjectLiteralExpr literal&&e.getValue().name().equals("AppState")){
                var owner=source.modules().get(FragmentSyntax.MODULE).ast().statements().stream().map(FragmentSyntax::unwrap).filter(n->n instanceof FunctionDeclaration f&&contains(f.span(),literal.span())).map(n->(FunctionDeclaration)n).findFirst().orElseThrow();
                String parameter=owner.params().stream().filter(p->p.type() instanceof NamedType t&&t.name().equals("AppState")).map(Parameter::name).findFirst().orElseThrow(()->new FragmentSyntax.Diagnostic("AppState construction outside owner reducer requires full initialization"));
                var supplied=new HashSet<String>();literal.properties().forEach(p->supplied.add(p.name()));
                var extra=new ArrayList<String>();for(String field:preserved)if(supplied.add(field))extra.add(quote(field)+": "+parameter+'.'+field);
                if(!extra.isEmpty()){
                    String original=FragmentSyntax.print(source,literal);
                    var tokens=new deal.lexer.Lexer(original,FragmentSyntax.MODULE).tokenize().tokens().stream().filter(t->t.type()!=deal.ast.TokenType.EOF).toList();
                    boolean comma=tokens.size()>1&&tokens.get(tokens.size()-2).lexeme().equals(",");
                    preservation.put(literal.span().endScalarOffset()-1,(literal.properties().isEmpty()||comma?"":", ")+String.join(", ",extra));
                }
            }
        }
        var outDeclarations=new StringBuilder();var outHelpers=new StringBuilder();
        var helperBodies=new LinkedHashMap<String,Object>();
        for(var n:source.modules().get(FragmentSyntax.MODULE).ast().statements()){
            var d=FragmentSyntax.unwrap(n);if(d instanceof ImportDeclaration||d instanceof ClassDeclaration c&&c.name().equals("AppState"))continue;
            String original=FragmentSyntax.name(d);boolean firstRegion=declarationsNames.stream().anyMatch(old->names.getOrDefault(old,old).equals(original));
            // With no print-context edits the checked printer retains the node's exact source slice.
            // Address each closing brace by its compiler UTF-16 range, never by matching literal text.
            var printed=new StringBuilder(FragmentSyntax.print(source,n));
            int start=n.span().startScalarOffset(),end=n.span().endScalarOffset();
            for(var patch:preservation.entrySet())if(patch.getKey()>=start&&patch.getKey()<end){
                int at=patch.getKey()-start;
                if(printed.charAt(at)!='}')throw new IllegalStateException("AppState preservation range does not end at a closing brace");
                printed.insert(at,patch.getValue());
            }
            if(!firstRegion && d instanceof FunctionDeclaration function) {
                var body=function.body().span();
                // Preservation inserts fields only inside the function body; its opening brace
                // does not move within this printed declaration.
                helperBodies.put(function.name(),List.of(
                    outHelpers.length()+body.startScalarOffset()-start,
                    outHelpers.length()+body.endScalarOffset()-start+printed.length()-(end-start)));
            }
            (firstRegion?outDeclarations:outHelpers).append(printed).append('\n');
        }
        Map<String,String> qualifiedTypes=new LinkedHashMap<>();types.forEach((key,value)->qualifiedTypes.put(key,qualifiedType(value,names)));
        return Map.of("declarations",outDeclarations.toString(),"helpers",outHelpers.toString(),"view",adapter.view(FragmentRegions.parseView(view)),"types",qualifiedTypes,"unissuedWrites",new ArrayList<>(unissued),"viewActions",new ArrayList<>(adapter.viewActions),"roots",adapter.roots,"helperBodies",helperBodies);
    }
    /** Normalize embedding's partial state updates before checking. The compiler identifies each
     * contextual AppState construction; every omitted member is preserved from its owner parameter.
     * This is composition layout, not a second type or expression printer. */
    static SourceSnapshot prepare(String text,Map<String,String> types,Set<String> unissued,List<String> writable){
        return prepare(text,types,unissued,writable,false);
    }
    // Dependency checking substitutes only unobserved composer-added preservation with typed
    // analysis placeholders. Safety/emission always use real owner reads; this is never executed.
    static SourceSnapshot prepare(String text,Map<String,String> types,Set<String> unissued,List<String> writable,boolean dependencies){
        return prepare(text,types,unissued,writable,dependencies,Map.of());
    }
    // The two checking projections retain the same AppState construction order. Match only within
    // this invocation, never carry node references or offsets between their different revisions.
    static List<ObjectLiteralExpr> constructions(SourceSnapshot source){
        return source.modules().get(FragmentSyntax.MODULE).checks().constructedClassDecls().entrySet().stream()
            .filter(e->e.getKey() instanceof ObjectLiteralExpr&&e.getValue().name().equals("AppState"))
            .map(e->(ObjectLiteralExpr)e.getKey()).sorted(Comparator.comparingInt(n->n.span().startScalarOffset())).toList();
    }
    static Map<Integer,Set<String>> observedPreservation(SourceSnapshot safety,Collection<EffectSummary> effects){
        var literals=constructions(safety);var indices=new IdentityHashMap<Object,Integer>();
        for(int i=0;i<literals.size();i++)indices.put(literals.get(i),i);
        var observed=new HashMap<Integer,Set<String>>();
        for(var effect:effects)for(var read:effect.reads())if(read.root() instanceof HeapRoot.Allocation allocation&&allocation.site().module().equals(FragmentSyntax.MODULE)){
            Integer index=indices.get(safety.node(allocation.site()));if(index==null||read.steps().isEmpty())continue;
            var fields=observed.computeIfAbsent(index,k->new HashSet<>());
            switch(read.steps().getFirst()){
                case PathStep.Field f->fields.add(FragmentSyntax.name(safety.node(safety.binding(f.declaration()).declaration())));
                case PathStep.Key k->fields.add(k.value());
                case PathStep.Element ignored->fields.addAll(literals.get(index).properties().stream().map(Property::name).toList());
            }
        }
        return observed;
    }
    static SourceSnapshot prepare(String text,Map<String,String> types,Set<String> unissued,List<String> writable,boolean dependencies,Map<Integer,Set<String>> observed){
        var source=FragmentSyntax.check(text,types);
        var constructions=source.modules().get(FragmentSyntax.MODULE).checks().constructedClassDecls();
        var insertions=new TreeMap<Integer,String>(Comparator.reverseOrder());
        var functions=new ArrayList<FunctionDeclaration>();
        for(var ref:source.nodes().keySet()) {
            if(!ref.module().equals(FragmentSyntax.MODULE))continue;
            Object node=source.node(ref);
            if(node instanceof FunctionDeclaration function) functions.add(function);
        }
        var literals=constructions(source);
        for(int index=0;index<literals.size();index++){
            var literal=literals.get(index);var declaration=constructions.get(literal);
            var owner=functions.stream().filter(f->contains(f.body().span(),literal.span())).min(Comparator.comparingInt(f->f.span().endScalarOffset()-f.span().startScalarOffset())).orElseThrow(()->new FragmentSyntax.Diagnostic("AppState construction requires owner context"));
            var parameter=owner.params().stream().filter(p->p.type() instanceof NamedType n&&n.name().equals("AppState")).findFirst();
            var supplied=new HashSet<String>();var values=new ArrayList<String>();
            for(var p:literal.properties()){
                if(p.key()!=null)throw new FragmentSyntax.Diagnostic("Computed AppState field is not an issued owner field");
                supplied.add(p.name());
                boolean unchanged=p.value() instanceof MemberAccessExpr m&&m.field().equals(p.name())&&m.object() instanceof IdentifierExpr id&&parameter.isPresent()&&id.name().equals(parameter.get().name());
                if(!writable.contains(p.name())&&!unchanged)unissued.add(p.name());
            }
            for(var field:declaration.fields())if(!supplied.contains(field.name())){
                if(parameter.isEmpty())throw new FragmentSyntax.Diagnostic("AppState construction outside owner reducer requires full initialization: "+owner.name()+" missing "+field.name()+" at "+literal.span().startScalarOffset());
                String value=parameter.get().name()+"."+field.name();
                if(dependencies&&!observed.getOrDefault(index,Set.of()).contains(field.name())){
                    // A throwing helper makes every later authored read unreachable. A checked
                    // unknown assertion instead has a normal analysis continuation and no resource
                    // origin. It may throw, so this projection is neither executable nor safety
                    // evidence; the real preservation snapshot alone supplies those facts.
                    value="((null as unknown) as "+FragmentSyntax.type(field.type())+")";
                }
                values.add(quote(field.name())+": "+value);
            }
            if(!values.isEmpty()){
                String original=FragmentSyntax.print(source,literal);
                var tokens=new deal.lexer.Lexer(original,FragmentSyntax.MODULE).tokenize().tokens().stream().filter(t->t.type()!=deal.ast.TokenType.EOF).toList();
                boolean comma=tokens.size()>1&&tokens.get(tokens.size()-2).lexeme().equals(",");
                insertions.put(literal.span().endScalarOffset()-1,(supplied.isEmpty()||comma?"":", ")+String.join(", ",values));
            }
        }
        // These are compiler node ranges, applied only to the private checking projection. The authored
        // revision-bound editing path never passes here. Checked SourceTransform owns subsequent edits.
        if(insertions.isEmpty())return source;
        var projected=new StringBuilder(source.modules().get(FragmentSyntax.MODULE).source());
        for(var e:insertions.entrySet())projected.insert(e.getKey().intValue(),e.getValue());
        var modules=FragmentSyntax.modules();modules.put(FragmentSyntax.MODULE,projected.toString());return FragmentSyntax.checked(modules);
    }
    /** Normalize the shared helper context before appending an expression entry. Rechecking each
     * expression against the original partial reducers creates the same missing-field diagnostics
     * (and their revision hashes) repeatedly. This retains compiler-owned construction identity and
     * rechecks the full final closure; dependency placeholders remain a separate private projection. */
    static SourceSnapshot prepareExpression(String context,String entry,Map<String,String> types,boolean dependencies,Map<Integer,Set<String>> observed){
        var writable=new ArrayList<>(types.keySet());
        var normalized=prepare(context,types,new LinkedHashSet<>(),writable,dependencies,observed);
        return prepare(normalized.modules().get(FragmentSyntax.MODULE).source()+"\n"+entry,types,new LinkedHashSet<>(),writable,dependencies,observed);
    }
    private static boolean contains(Span outer,Span inner){return outer.startScalarOffset()<=inner.startScalarOffset()&&outer.endScalarOffset()>=inner.endScalarOffset();}
    public static String expression(String text,Map<String,String> names,Map<String,String> fields,Map<String,String> types,String expected,Map<String,String> variables){return expression(text,names,fields,types,expected,variables,"");}
    public static String expression(String text,Map<String,String> names,Map<String,String> fields,Map<String,String> types,String expected,Map<String,String> variables,String context){
        String parameters=variables.entrySet().stream().map(e->e.getKey()+": "+e.getValue()).collect(Collectors.joining(", "));
        var source=prepareExpression(context,"function fragmentExpression("+parameters+"): "+expected+" { return "+text+"; }",types,false,Map.of());
        FragmentSyntax.valid(source);source=FragmentSyntax.rename(source,names,fields);
        var f=source.modules().get(FragmentSyntax.MODULE).ast().statements().stream().map(FragmentSyntax::unwrap).filter(n->n instanceof FunctionDeclaration fn&&fn.name().equals("fragmentExpression")).map(n->(FunctionDeclaration)n).findFirst().orElseThrow();
        return FragmentSyntax.print(source,((ReturnStatement)f.body().statements().getFirst()).expr().orElseThrow());
    }
    public static String qualifiedType(String value,Map<String,String> names){
        // UI retains core TypeNodes. Print through the compiler; checked binding transforms are used
        // for executable DEAL. UI nominal names are issued by composition, never lexical local names.
        TypeNode node=((VariableDeclaration)FragmentSyntax.parse("let fragmentType: "+value+";").statements().getFirst()).typeAnnotation().orElseThrow();
        return FragmentSyntax.type(uiTypeNode(node,names));
    }
    private static TypeNode uiTypeNode(TypeNode t,Map<String,String> names){return switch(t){
        case NamedType n->new NamedType(n.span(),names.getOrDefault(n.name(),n.name()));
        case QualifiedType q->new QualifiedType(q.span(),names.getOrDefault(q.moduleName(),q.moduleName()),names.getOrDefault(q.typeName(),q.typeName()));
        case ArrayType a->new ArrayType(a.span(),uiTypeNode(a.elementType(),names),a.readonly());
        case NullableType n->new NullableType(n.span(),uiTypeNode(n.innerType(),names),n.undefinedMember());
        case FunctionType f->new FunctionType(f.span(),f.params().stream().map(p->new FunctionTypeParam(p.span(),p.name(),uiTypeNode(p.type(),names))).toList(),uiTypeNode(f.returnType(),names),f.isAsync());
    };}
    private String view(UiModel.ViewModule module) {
        StringBuilder out = new StringBuilder();
        for (var item : module.views()) {
            // A fragment-declared root is reported as a fact of this mechanism; compiled ownership policy
            // decides whether the composition may carry it.
            if (item.root()) { roots.add(item.name()); continue; }
            Map<String,UiModel.TypeRef> scope = new LinkedHashMap<>(); item.parameters().forEach(p -> scope.put(p.name(),p.type()));
            out.append(item.exported()?"export ":"").append("view ").append(name(item.name())).append("(").append(item.parameters().stream().map(p -> p.name() + ": " + uiType(p.type())).collect(Collectors.joining(", "))).append("): View {\n");
            for (var node : item.nodes()) out.append(uiNode(node,scope,1));
            out.append("}\n");
        }
        return out.toString();
    }
    private String uiType(UiModel.TypeRef type) {
        // UiParser now preserves core function annotations as well as collection/nullish layers.
        // Qualify their actual type nodes, not a dotted-string approximation of a nominal leaf.
        return qualifiedType(type.sourceType(type.name()),names);
    }
    private String stateField(String field) {
        String resolved=fields.get(field);
        if(resolved==null)throw new FragmentSyntax.Diagnostic("Unissued AppState field: "+field);
        return resolved;
    }
    private String uiPath(UiModel.PathExpr expression, Map<String,UiModel.TypeRef> scope) {
        var parts = new ArrayList<>(expression.parts());
        UiModel.TypeRef receiver = scope.get(parts.getFirst());
        if (receiver == null) parts.set(0,name(parts.getFirst()));
        if (receiver != null && receiver.dimensions()==0 && (receiver.name().equals("AppState") || receiver.name().endsWith(".AppState")) && parts.size()>1) parts.set(1,stateField(parts.get(1)));
        return String.join(".",parts);
    }
    private String uiExpr(UiModel.Expr expression, Map<String,UiModel.TypeRef> scope) {
        return switch(expression) {
            case UiModel.PathExpr p -> uiPath(p,scope);
            case UiModel.Literal l -> l.value() instanceof String text ? quote(text) : String.valueOf(l.value());
            case UiModel.Unary u -> "(" + u.operator() + uiExpr(u.operand(),scope) + ")";
            case UiModel.Binary b -> "(" + uiExpr(b.left(),scope) + " " + b.operator() + " " + uiExpr(b.right(),scope) + ")";
            case UiModel.Has h -> "has(" + uiPath(h.path(),scope) + ")";
            case UiModel.Action a -> {
                String[] parts = a.name().split("\\."); String action = parts.length==2 ? name(parts[0])+"."+name(parts[1]) : name(a.name());
                viewActions.add(parts.length==2 ? parts[1] : a.name());
                yield "action " + action + a.fields().entrySet().stream().map(e -> e.getKey() + ": " + uiExpr(e.getValue(),scope)).collect(Collectors.joining(", "," {", "}"));
            }
        };
    }
    private String uiNode(UiModel.Node node, Map<String,UiModel.TypeRef> scope, int level) {
        String prefix = indent(level);
        return prefix + switch(node) {
            case UiModel.Call c -> {
                String[] parts = c.name().split("\\."); String called = parts.length==2 ? name(parts[0])+"."+(imports.contains(parts[0])?parts[1]:name(parts[1])) : name(c.name());
                String start = called + c.arguments().entrySet().stream().map(e -> e.getKey()+": "+uiExpr(e.getValue(),scope)).collect(Collectors.joining(", ","(",")"));
                if (c.childBlock()==null) yield start+"\n";
                yield start+" {\n"+c.children().stream().map(n -> uiNode(n,scope,level+1)).collect(Collectors.joining())+prefix+"}\n";
            }
            case UiModel.When w -> uiWhen(w,scope,level);
            case UiModel.ForEach f -> {
                var local = new LinkedHashMap<>(scope); local.put(f.item().name(),f.item().type());
                yield "ForEach("+uiPath(f.source(),scope)+", "+f.item().name()+": "+uiType(f.item().type())+", key: "+uiPath(f.key(),local)+") {\n"+f.children().stream().map(n -> uiNode(n,local,level+1)).collect(Collectors.joining())+prefix+"}\n";
            }
        };
    }
    private String uiWhen(UiModel.When when, Map<String,UiModel.TypeRef> scope, int level) {
        String prefix = indent(level);
        String branch = "When("+uiExpr(when.condition(),scope)+") {\n"
                +when.thenNodes().stream().map(n -> uiNode(n,scope,level+1)).collect(Collectors.joining())+prefix+"}";
        if (when.elseNodes().size()==1 && when.elseNodes().getFirst() instanceof UiModel.When next)
            return branch+" Else "+uiWhen(next,scope,level);
        if (!when.elseNodes().isEmpty())
            branch += " Else {\n"+when.elseNodes().stream().map(n -> uiNode(n,scope,level+1)).collect(Collectors.joining())+prefix+"}";
        return branch+"\n";
    }
    private static String literal(String text) { return quote(text); }
    private static String quote(String text) {
        var span=Span.synthetic("fragment-literal");
        var literal=new LiteralExpr(span,new LiteralValue.StringLiteral(text));
        String source=SourcePrinter.print(new ProgramNode(span,List.of(new ExpressionStatement(span,literal)))).source().strip();
        return source.substring(0,source.length()-1);
    }
}

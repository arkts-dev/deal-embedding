import deal.ast.*;
import deal.amend.*;
import java.util.*;

/** Projection of checked compiler effect facts into embedding's resource vocabulary.
 * No local alias tables, call resolver, allocation model or flow fixed point lives here. */
public final class FragmentAnalysis {
    private FragmentAnalysis() {}
    public static Map<String,Object> functions(String source){return functions(source,Map.of());}
    public static Map<String,Object> functions(String source,Map<String,String> types){
        return analyze(source,types,null);
    }
    private static Map<String,Object> analyze(String source,Map<String,String> types,String rootName){
        var snapshot=FragmentQualifier.prepare(source,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()));
        return analyze(source,types,rootName,snapshot);
    }
    private static Map<String,Object> analyze(String source,Map<String,String> types,String rootName,SourceSnapshot snapshot){
        return analyze(source,types,rootName,snapshot,observed->FragmentQualifier.prepare(source,types,new LinkedHashSet<>(),new ArrayList<>(types.keySet()),true,observed));
    }
    private static Map<String,Object> analyze(String source,Map<String,String> types,String rootName,SourceSnapshot snapshot,java.util.function.Function<Map<Integer,Set<String>>,SourceSnapshot> dependencyProjection){
        // Keep the full checked closure, but ask the compiler only for the requested entry's
        // transitive effects. Function analysis still requests every declared entry.
        var roots=roots(snapshot,rootName);
        var effects=EffectAnalysis.summarize(snapshot,new LinkedHashSet<>(roots.values()));
        var out=new LinkedHashMap<String,Object>();roots.forEach((name,binding)->out.put(name,project(snapshot,binding,effects.get(binding))));
        // Invalid source may still expose a forbidden call, but its compiler unknowns remain in
        // the safety summary. Never turn invalid facts into a purity/write-completeness proof.
        if(snapshot.diagnostics().stream().anyMatch(d->d.severity().equals("error"))){
            // No function in an invalid checking closure can establish admission safety, even when
            // its individual effect summary happens to contain no compiler unknown.
            out.values().forEach(value->{ @SuppressWarnings("unchecked") var fact=(Map<String,Object>)value; fact.put("indirect",true); });
            return out;
        }
        var dependencies=dependencyProjection.apply(FragmentQualifier.observedPreservation(snapshot,effects.values()));
        FragmentSyntax.valid(dependencies);
        var dependencyRoots=roots(dependencies,rootName);
        dependencyRoots.keySet().retainAll(roots.keySet());
        var dependencyEffects=EffectAnalysis.summarize(dependencies,new LinkedHashSet<>(dependencyRoots.values()));
        dependencyRoots.forEach((name,binding)->{ @SuppressWarnings("unchecked") var fact=(Map<String,Object>)out.get(name);fact.put("reads",reads(dependencies,binding,dependencyEffects.get(binding))); });
        return out;
    }
    static Map<String,BindingRef> roots(SourceSnapshot snapshot,String rootName){
        var roots=new LinkedHashMap<String,BindingRef>();
        for(var n:snapshot.modules().get(FragmentSyntax.MODULE).ast().statements())if(FragmentSyntax.unwrap(n) instanceof FunctionDeclaration f&&(rootName==null||f.name().equals(rootName)))roots.put(f.name(),FragmentSyntax.binding(snapshot,f));
        return roots;
    }
    public static Map<String,Object> expression(String source){return expression(source,Map.of());}
    public static Map<String,Object> expression(String source,Map<String,String> types){return expression(source,types,"");}
    public static Map<String,Object> expression(String source,Map<String,String> types,String context){
        String rootName="fragmentExpression";
        while(context.contains(rootName)||source.contains(rootName))rootName+="_";
        return analyze(context+"\nfunction "+rootName+"(state: AppState): unknown { return "+source+"; }",types,rootName).get(rootName) instanceof Map<?,?> m?copy(m):Map.of();
    }
    /** One checked expression revision supplies both safety facts and binding-aware emission. */
    public static Map<String,Object> elaborate(String expression,Map<String,String> types,String context,String expected,Map<String,String> variables,Map<String,String> names,Map<String,String> fields){
        String root="fragmentExpression";while(context.contains(root)||expression.contains(root))root+="_";
        String parameters=variables.entrySet().stream().map(e->e.getKey()+": "+e.getValue()).collect(java.util.stream.Collectors.joining(", "));
        String declaration="function "+root+"("+parameters+"): "+expected+" { return "+expression+"; }";
        String text=context+"\n"+declaration;
        var snapshot=FragmentQualifier.prepareExpression(context,declaration,types,false,Map.of());
        FragmentSyntax.valid(snapshot);
        var facts=copy((Map<?,?>)analyze(text,types,root,snapshot,observed->FragmentQualifier.prepareExpression(context,declaration,types,true,observed)).get(root));
        snapshot=FragmentSyntax.rename(snapshot,names,fields);
        String entry=root;
        var fn=snapshot.modules().get(FragmentSyntax.MODULE).ast().statements().stream().map(FragmentSyntax::unwrap).filter(n->n instanceof FunctionDeclaration f&&f.name().equals(entry)).map(n->(FunctionDeclaration)n).findFirst().orElseThrow();
        facts.put("source",FragmentSyntax.print(snapshot,((ReturnStatement)fn.body().statements().getFirst()).expr().orElseThrow()));
        return facts;
    }
    private static Map<String,Object> copy(Map<?,?> values){var result=new LinkedHashMap<String,Object>();values.forEach((k,v)->result.put((String)k,v));return result;}
    private static String bindingName(SourceSnapshot s,BindingRef b){return FragmentSyntax.name(s.node(s.binding(b).declaration()));}
    private static boolean state(SourceSnapshot s,BindingRef b){return s.node(s.binding(b).declaration()) instanceof Parameter p&&p.type() instanceof NamedType n&&n.name().equals("AppState");}
    private static String path(SourceSnapshot s,AccessPath path){
        if(!(path.root() instanceof HeapRoot.Binding root))return null;
        String name=state(s,root.binding())?"state":bindingName(s,root.binding());if(name==null)return null;
        var out=new StringBuilder(name);
        for(var step:path.steps())switch(step){
            case PathStep.Field f->out.append('.').append(bindingName(s,f.declaration()));
            case PathStep.Key k->out.append('.').append(k.value());
            case PathStep.Element ignored->out.append("[]");
        }
        return out.toString();
    }
    private static boolean local(SourceSnapshot s,BindingRef root,BindingRef function){
        var d=s.node(s.binding(root).declaration());
        // Transitive summaries retain lexical slots of invoked helpers too. A binding-only local
        // write is not a heap/resource write; captured outer writes remain visible in their own root.
        if(!(d instanceof VariableDeclaration||d instanceof ForOfStatement||d instanceof Parameter))return false;
        var range=s.nodes().get(s.binding(root).declaration());
        return s.modules().get(root.module()).ast().statements().stream().map(FragmentSyntax::unwrap).anyMatch(n->n instanceof FunctionDeclaration f&&f.span().startScalarOffset()<=range.startScalarOffset()&&f.span().endScalarOffset()>=range.endScalarOffset());
    }
    private static boolean contains(Span a,Span b){return a.startScalarOffset()<=b.startScalarOffset()&&a.endScalarOffset()>=b.endScalarOffset();}
    private static Map<String,Object> project(SourceSnapshot s,BindingRef function,EffectSummary effect){
        var reads=reads(s,function,effect);var writes=new TreeSet<String>();var borrowed=new TreeSet<String>();var calls=new TreeSet<String>();var intrinsics=new TreeSet<String>();var unresolved=new TreeSet<String>();
        for(var write:effect.writes()){
            if(write.root() instanceof HeapRoot.Allocation)continue;
            var b=((HeapRoot.Binding)write.root()).binding();
            if(write.steps().isEmpty()&&local(s,b,function))continue;
            String p=path(s,write);writes.add(p==null?"*":p);
            if(state(s,b))borrowed.add(p==null?"*":p);
        }
        for(var call:effect.calls()){
            if(call.dispatch()==Dispatch.INTRINSIC&&call.complete()){
                String id=call.intrinsicId().orElseThrow();calls.add(id);intrinsics.add(id);
            }else{
                var targets=new LinkedHashSet<>(call.candidates());
                // Project the compiler's flow-sensitive alias edges, not a local assignment analysis.
                boolean changed;do{changed=false;for(var a:effect.aliases())if(a.slot().root() instanceof HeapRoot.Binding slot&&targets.contains(slot.binding()))for(var target:a.targets())if(target.root() instanceof HeapRoot.Binding b&&target.steps().isEmpty())changed|=targets.add(b.binding());}while(changed);
                for(var b:targets){
                    if(!(s.node(s.binding(b).declaration()) instanceof FunctionDeclaration))continue;
                    String name=bindingName(s,b);if(name==null)continue;
                    if(!b.module().equals(FragmentSyntax.MODULE)){
                        String module=b.module();String prefix=null;
                        for(var n:s.modules().get(FragmentSyntax.MODULE).ast().statements())if(n instanceof ImportDeclaration i&&(module.equals(i.modulePath())||module.equals(i.modulePath()+".d.deal")))prefix=i.alias();
                        name=prefix==null?module+"."+name:prefix+"."+name;
                    }
                    calls.add(name);
                }
                // A captured function's static call target can be incomplete while effect analysis
                // resolves its binding/heap origins. The compiler's unknown fact decides uncertainty.
                // Uncertainty belongs to its compiler-reported call site, not every
                // unresolved static CallTarget in the transitive summary. A resolved
                // helper can reach an external declaration without losing its identity.
            }
        }
        for(var unknown:effect.unknowns())if(unknown.kind()==UnknownKind.UNRESOLVED_CALL&&s.node(unknown.at()) instanceof CallExpr call){
            var target=s.resolvedCall(FragmentSyntax.ref(s,call));
            var candidates=new LinkedHashSet<>(target.candidates());
            for(var alias:effect.aliases())if(s.node(alias.at())==call.callee())for(var value:alias.targets())if(value.root() instanceof HeapRoot.Binding b&&value.steps().isEmpty())candidates.add(b.binding());
            if(candidates.isEmpty()||candidates.stream().anyMatch(b->!(s.node(s.binding(b).declaration()) instanceof FunctionDeclaration)))unresolved.add(FragmentSyntax.print(s,call.callee()));
        }
        var unknowns=effect.unknowns().stream().map(u->u.kind().name()).distinct().sorted().toList();
        var guards=new StateChanges(s,(FunctionDeclaration)s.node(s.binding(function).declaration()),effect);
        guards.inspect();
        // Every compiler-reported state write must remain visible even if no direct syntactic site
        // names it (helper calls/aliases): the scene projection then has no proof of a dominating guard.
        for(var p:writes)if(p.startsWith("state.")&&guards.writes.values().stream().noneMatch(v->v.contains(p)))guards.writes.computeIfAbsent("",k->new TreeSet<>()).add(p);
        return new LinkedHashMap<>(Map.ofEntries(Map.entry("reads",new ArrayList<>(reads)),Map.entry("writes",new ArrayList<>(writes)),Map.entry("borrowedWrites",new ArrayList<>(borrowed)),Map.entry("calls",new ArrayList<>(calls)),Map.entry("intrinsics",new ArrayList<>(intrinsics)),Map.entry("unresolved",new ArrayList<>(unresolved)),Map.entry("unknowns",unknowns),Map.entry("indirect",!unknowns.isEmpty()||!unresolved.isEmpty()),Map.entry("supplies",new ArrayList<>(guards.supplies)),Map.entry("writesByGuard",guards.writes),Map.entry("suppliesByGuard",guards.byGuard)));
    }
    private static List<String> reads(SourceSnapshot s,BindingRef function,EffectSummary effect){
        var reads=new TreeSet<String>();
        for(var read:effect.reads()){
            String p=path(s,read);if(p==null)continue;
            if(read.steps().isEmpty()&&read.root() instanceof HeapRoot.Binding b&&s.node(s.binding(b.binding()).declaration()) instanceof FunctionDeclaration)continue;
            if(read.root() instanceof HeapRoot.Binding b&&local(s,b.binding(),function)&&!state(s,b.binding()))continue;
            if(p.equals("state"))continue;
            reads.add(p.replace("[]",""));
        }
        // The compiler records a module receiver as a read of the namespace, and the
        // selected function value as an alias at the member expression. Preserve that
        // exact member identity too: a namespace read alone does not identify a function.
        for(var alias:effect.aliases())if(s.node(alias.at()) instanceof MemberAccessExpr)
            for(var target:alias.targets())if(target.root() instanceof HeapRoot.Binding b&&target.steps().isEmpty()&&!b.binding().module().equals(FragmentSyntax.MODULE)&&s.node(s.binding(b.binding()).declaration()) instanceof FunctionDeclaration){
                String module=b.binding().module();
                for(var n:s.modules().get(FragmentSyntax.MODULE).ast().statements())if(n instanceof ImportDeclaration i&&(module.equals(i.modulePath())||module.equals(i.modulePath()+".d.deal")))reads.add(i.alias()+"."+bindingName(s,b.binding()));
            }
        return new ArrayList<>(reads);
    }
    /** Embedding-specific update projection: contextual AppState literals supply resource values.
     * Branch predicates are syntax evidence for scene admission, not a second alias/effect analysis. */
    private static final class StateChanges {
        final SourceSnapshot source;final FunctionDeclaration function;final EffectSummary effect;
        final Map<Object,Set<AccessPath>> origins=new IdentityHashMap<>();
        final Set<AccessPath> locatedReturns=new HashSet<>();
        final Set<String> supplies=new TreeSet<>();final Map<String,Set<String>> byGuard=new TreeMap<>(),writes=new TreeMap<>();
        final Map<Object,BindingRef> targets=new IdentityHashMap<>();
        StateChanges(SourceSnapshot source,FunctionDeclaration function,EffectSummary effect){
            this.source=source;this.function=function;this.effect=effect;
            for(var reference:source.references()) reference.target().ifPresent(target->targets.put(source.node(reference.occurrence()),target));
            for(var alias:effect.aliases())origins.computeIfAbsent(source.node(alias.at()),k->new HashSet<>()).addAll(alias.targets());
        }
        String resource(ExpressionNode n){
            var target=targets.get(n);
            if(n instanceof MemberAccessExpr m&&m.object() instanceof IdentifierExpr id&&target!=null){
                var receiver=targets.get(id);
                if(receiver!=null&&state(source,receiver))return "state."+bindingName(source,target);
            }
            return null;
        }
        void atom(ExpressionNode n,boolean positive,Set<String> out){
            String path=resource(n);if(path!=null){out.add((positive?"":"!")+path);return;}
            if(n instanceof UnaryExpr u&&u.op()==UnaryOp.NOT){atom(u.expr(),!positive,out);return;}
            if(n instanceof BinaryExpr b){
                if(b.op()==(positive?BinaryOp.AND:BinaryOp.OR)){atom(b.left(),positive,out);atom(b.right(),positive,out);}
                else if((b.op()==BinaryOp.EQ||b.op()==BinaryOp.NEQ)&&b.right() instanceof LiteralExpr l&&l.value() instanceof LiteralValue.BooleanLiteral v)atom(b.left(),positive==(b.op()==BinaryOp.EQ? v.value():!v.value()),out);
            }
        }
        void inspect(){
            block(function.body(),new TreeSet<>());
            // Return origins also cover helper calls and control flow for which syntax supplies no
            // guard proof. Never lose those supplies, and never invent a dominating predicate.
            for(var origin:effect.returns())if(!locatedReturns.contains(origin))supply(origin,Set.of());
        }
        void supply(AccessPath origin,Set<String> guard){
            if(!origin.steps().isEmpty()||!(origin.root() instanceof HeapRoot.Allocation allocation))return;
            Object node=source.node(allocation.site());
            if(!(node instanceof ObjectLiteralExpr literal))return;
            var owner=source.modules().get(allocation.site().module()).checks().constructedClassDecls().get(literal);
            if(owner==null||!owner.name().equals("AppState"))return;
            for(var p:literal.properties()){
                String path="state."+p.name();if(path.equals(resource(p.value())))continue;
                supplies.add(path);record(byGuard,guard,path);
            }
        }
        void returned(ExpressionNode value,Set<String> guard){
            if(value instanceof ConditionalExpr choice){
                var yes=new TreeSet<>(guard);atom(choice.condition(),true,yes);returned(choice.consequent(),yes);
                var no=new TreeSet<>(guard);atom(choice.condition(),false,no);returned(choice.alternate(),no);
                return;
            }
            for(var origin:origins.getOrDefault(value,Set.of()))if(effect.returns().contains(origin)){
                locatedReturns.add(origin);supply(origin,guard);
            }
        }
        void record(Map<String,Set<String>> map,Set<String> guard,String path){map.computeIfAbsent(String.join("&",guard),k->new TreeSet<>()).add(path);}
        boolean block(Block block,Set<String> guard){
            for(var n:block.statements()){
                if(n instanceof IfStatement branch){
                    var yes=new TreeSet<>(guard);atom(branch.condition(),true,yes);boolean exits=block(branch.thenBlock(),yes);
                    var no=new TreeSet<>(guard);atom(branch.condition(),false,no);
                    boolean otherExits=false;
                    if(branch.elseBranch().isPresent()){
                        var other=branch.elseBranch().get();
                        if(other instanceof Either.Right<IfStatement,Block> r)otherExits=block(r.value(),no);
                        else otherExits=block(new Block(branch.span(),List.of(((Either.Left<IfStatement,Block>)other).value())),no);
                    }
                    if(exits&&otherExits)return true;if(exits)guard=no;
                }else if(n instanceof ReturnStatement returned){
                    Set<String> returnGuard=guard;
                    returned.expr().ifPresent(value->returned(value,returnGuard));return true;
                }else if(n instanceof ThrowStatement)return true;
                else if(n instanceof Block nested){if(block(nested,new TreeSet<>(guard)))return true;}
                else if(n instanceof ExpressionStatement e&&e.expr() instanceof AssignmentExpr a){String path=resource(a.target());if(path!=null)record(writes,guard,path);}
                // No loop/catch path is treated as a scene guard proof. Generic effects still cover it.
            }
            return false;
        }
    }
}

import deal.ast.*;
import deal.diagnostics.DiagnosticExcerpt;
import deal.diagnostics.DiagnosticRange;
import deal.diagnostics.RangeOrigin;
import deal.lexer.Lexer;
import deal.ui.UiModel;
import deal.ui.UiParser;
import java.nio.file.Path;
import java.util.*;

/** Compiler-parsed facts for the documented custom regions; no generation or recovery decisions. */
public final class FragmentRegions {
    private FragmentRegions() {}
    private static String slice(String source, int start, int end) {
        return source.substring(start,end);
    }
    /** The parser's own bounded excerpt of the source it rejected, in that region's coordinates.
     *  Every rejected region states one, including a verdict whose diagnostic carries no excerpt of
     *  its own (an unbalanced field, an unterminated declaration, executable top-level code), so
     *  repair stagnation is read over unchanged offending source instead of text that moves with an
     *  unrelated edit (docs/spec-v0.8.md:523). */
    private static String excerpt(String file, String source, DiagnosticRange range) {
        var excerpt = DiagnosticExcerpt.fromSource(file,source,range);
        if (excerpt == null) return "";
        return "\nSOURCE "+file+" UTF-16 ["+excerpt.startScalarOffset()+","+excerpt.endScalarOffset()+")\n"+excerpt.text();
    }
    private static DiagnosticRange range(String file, int start, int end) {
        return new DiagnosticRange(file,1,1,1,1,start,end,end-start,RangeOrigin.SOURCE);
    }
    /** Preserve the UI parser's existing identity/location at the early fragment boundary. The view this
     * mechanism was given is the source the verdict is about, so its diagnostic stays source feedback. */
    static UiModel.ViewModule parseView(String source) {
        try { return UiParser.parseViews(Path.of("fragment.dealui"),source); }
        catch (deal.ui.UiDiagnostic error) {
            int start=offset(source,error.line(),error.column());
            int end=Math.min(source.length(),offset(source,error.endLine(),error.endColumn())+1);
            int from=source.lastIndexOf('\n',Math.max(0,start-1))+1;
            int to=source.indexOf('\n',end);
            if(to<0)to=source.length();
            throw new FragmentSyntax.Diagnostic(error.file()+":"+error.line()+":"+error.column()+"-"+error.endLine()+":"+error.endColumn()+": "+error.code()+": "+error.getMessage()
                    +"\nSOURCE "+error.file()+" UTF-16 ["+from+","+to+")\n"+source.substring(from,to),error);
        }
    }
    /** A view node set is appended to an already accepted pair. A pair that is no longer in the issued
     * root shape, a missing pack import or an insertion that no longer parses is a fact of this
     * mechanism and its context, never a diagnostic about authored source. */
    private static deal.ui.UiModel.ViewModule acceptedView(String source) {
        try { return UiParser.parseViews(Path.of("experience.dealui"),source); }
        catch (deal.ui.UiDiagnostic error) { throw new FragmentSyntax.Fault("Accepted view no longer parses: "+error.code()+": "+error.getMessage(),error); }
    }
    /** Insert nodes in the parsed root view, preserving every original UTF-16 source unit. */
    public static String appendViewNodes(String source, String nodes) {
        var module = acceptedView(source);
        var roots = module.views().stream().filter(UiModel.View::root).toList();
        if (roots.size()!=1) throw new FragmentSyntax.Fault("Expected one root view");
        var root=roots.getFirst();
        if (root.nodes().size()!=1 || !(root.nodes().getFirst() instanceof UiModel.Call call)) throw new FragmentSyntax.Fault("Expected one root view call");
        // Composer may delegate its root to a fragment view. Add a sibling notice in a new
        // container rather than treating that valid call as an absent child block.
        if (call.childBlock()==null) {
            String alias=module.imports().stream().filter(i -> i.specifier().equals("./platform.dealui-pack"))
                    .map(UiModel.Import::alias).findFirst().orElseThrow(() -> new FragmentSyntax.Fault("Missing UI pack import"));
            int start=offset(source,call.span().line(),call.span().column());
            int end=offset(source,call.span().endLine(),call.span().endColumn())+1;
            String result=source.substring(0,start)+alias+".Column() {\n"+source.substring(start,end)+"\n"+nodes+"}\n"+source.substring(end);
            acceptedView(result);
            return result;
        }
        var span = call.childBlock();
        int offset=offset(source,span.endLine(),span.endColumn());
        if (offset>=source.length() || source.charAt(offset)!='}') throw new FragmentSyntax.Fault("Invalid root view terminator");
        String result=source.substring(0,offset)+"\n"+nodes+source.substring(offset);
        acceptedView(result);
        return result;
    }
    private static int offset(String source, int line, int column) {
        int offset=0;
        for(int current=1;current<line;current++) {
            int next=source.indexOf('\n',offset);
            if(next<0)throw new FragmentSyntax.Fault("Invalid view range");
            offset=next+1;
        }
        return offset+column-1;
    }
    private static void viewElements(UiModel.Node node, List<String> all, List<String> top, boolean direct) {
        switch (node) {
            case UiModel.Call call -> {
                all.add(call.name());
                if (direct) top.add(call.name());
                for (UiModel.Node child : call.children()) viewElements(child, all, top, false);
            }
            case UiModel.When when -> {
                for (UiModel.Node branch : when.thenNodes()) viewElements(branch, all, top, direct);
                for (UiModel.Node branch : when.elseNodes()) viewElements(branch, all, top, direct);
            }
            case UiModel.ForEach each -> {
                for (UiModel.Node child : each.children()) viewElements(child, all, top, direct);
            }
        }
    }
    private static String simple(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? name : name.substring(dot+1);
    }
    /** Sections a whole view carries: every Section reachable from the root without crossing another
     *  Section, so a nested section belongs to the section that holds it (the root included) and a
     *  wrapper container cannot hide a third one. Structure decides, never the source text. */
    private static int sectionCount(UiModel.Node node) {
        return switch (node) {
            case UiModel.Call call -> simple(call.name()).equals("Section") ? 1
                    : call.children().stream().mapToInt(FragmentRegions::sectionCount).sum();
            case UiModel.When when -> when.thenNodes().stream().mapToInt(FragmentRegions::sectionCount).sum()
                    + when.elseNodes().stream().mapToInt(FragmentRegions::sectionCount).sum();
            case UiModel.ForEach each -> each.children().stream().mapToInt(FragmentRegions::sectionCount).sum();
        };
    }
    /** Every element name in a view, the element names at the view's root level and the view's own
     *  section count, as compiler-parsed facts. The root level is the view's own root element and every
     *  further top-level node, the elements directly under the first top-level container, and the
     *  elements a root-level condition or loop holds, so the root element is read at its own level and a
     *  structural rule never has to read the source text. */
    private static Map<String,Object> viewFacts(UiModel.View view) {
        List<String> all = new ArrayList<>(), top = new ArrayList<>();
        List<UiModel.Node> nodes = view.nodes();
        int sections = 0;
        if (!nodes.isEmpty() && nodes.getFirst() instanceof UiModel.Call root) {
            all.add(root.name());
            // The view's own root element is a root-level element, never the container that holds the
            // root level: a rule about the elements at the root has to see the element the view is.
            top.add(root.name());
            for (UiModel.Node child : root.children()) { viewElements(child, all, top, true); }
            // The root call is counted as the section that holds the others when it is itself a Section,
            // so rooting a whole chat at Section cannot hide the section it is.
            sections += sectionCount(root);
            for (int index = 1; index < nodes.size(); index++) { viewElements(nodes.get(index), all, top, true); sections += sectionCount(nodes.get(index)); }
        } else {
            for (UiModel.Node node : nodes) { viewElements(node, all, top, true); sections += sectionCount(node); }
        }
        return Map.of("name",view.name(),"exported",view.exported(),"root",view.root(),"elements",all,"children",top,"sections",sections,
            "parameters",view.parameters().stream().map(p -> Map.of("name",p.name(),"type",p.type().name())).toList());
    }
    public static Map<String,Object> describe(String classes, String fields, String functions, String view) {
        List<Object> declared = new ArrayList<>(), imports = new ArrayList<>(), callable = new ArrayList<>(), state = new ArrayList<>();
        for (String region : List.of("classes","functions")) {
            String source = region.equals("classes") ? classes : functions;
            for (StatementNode statement : FragmentSyntax.parse(source,region+".fragment.deal").statements()) {
                boolean exported = statement instanceof ExportDeclaration;
                StatementNode node = exported ? ((ExportDeclaration)statement).declaration() : statement;
                if (node instanceof ClassDeclaration c) {
                    declared.add(Map.of("name",c.name(),"exported",exported,"fields",c.fields().stream().map(f -> Map.of("name",f.name(),"type",FragmentSyntax.type(f.type()),"optional",f.optional())).toList()));
                } else if (node instanceof FunctionDeclaration f) {
                    callable.add(Map.of("name",f.name(),"exported",exported,"async",f.isAsync(),"result",FragmentSyntax.type(f.returnType()),"parameters",f.params().stream().map(p -> Map.of("name",p.name(),"type",FragmentSyntax.type(p.type()))).toList()));
                } else if (node instanceof ImportDeclaration i) imports.add(Map.of("alias",i.alias(),"module",i.modulePath()));
                else throw new FragmentSyntax.Diagnostic("Custom declaration region contains executable top-level syntax"+excerpt(region+".fragment.deal",source,statement.span().range()));
            }
        }
        var lexed = new Lexer(fields,"fields.fragment.deal").tokenize();
        if (!lexed.diagnostics().isEmpty()) {
            StringBuilder invalid = new StringBuilder("Invalid field syntax: ").append(lexed.diagnostics());
            for (var diagnostic : lexed.diagnostics()) invalid.append(excerpt("fields.fragment.deal",fields,diagnostic.range()));
            throw new FragmentSyntax.Diagnostic(invalid.toString());
        }
        int depth = 0, start = 0;
        for (var token : lexed.tokens()) {
            switch (token.type()) {
                case LBRACE,LPAREN,LBRACKET -> depth++;
                case RBRACE,RPAREN,RBRACKET -> depth--;
                default -> {}
            }
            if (depth < 0) throw new FragmentSyntax.Diagnostic("Unbalanced field syntax"+excerpt("fields.fragment.deal",fields,token.range("fields.fragment.deal")));
            if (token.type() == TokenType.SEMICOLON && depth == 0) {
                int fieldStart = start; int fieldEnd = token.endScalarOffset();
                String field = slice(fields,fieldStart,fieldEnd); start = fieldEnd;
                String fieldSource="let " + field;
                var parsed = FragmentSyntax.parse(fieldSource,"fields.fragment.deal").statements();
                if (parsed.size() != 1 || !(parsed.getFirst() instanceof VariableDeclaration v) || v.typeAnnotation().isEmpty() || v.initializer()==null) throw new FragmentSyntax.Diagnostic("Expected name: Type = expression field"+excerpt("fields.fragment.deal",fields,range("fields.fragment.deal",fieldStart,fieldEnd)));
                state.add(Map.of("name",v.name(),"type",FragmentSyntax.type(v.typeAnnotation().get()),"initial",FragmentSyntax.expression(v.initializer(),fieldSource)));
            }
        }
        if (depth != 0 || !slice(fields,start,fields.length()).isBlank()) throw new FragmentSyntax.Diagnostic("Unterminated field declaration"+excerpt("fields.fragment.deal",fields,range("fields.fragment.deal",start,fields.length())));
        UiModel.ViewModule parsedView = parseView(view);
        return Map.of("classes",declared,"imports",imports,"functions",callable,"fields",state,
            "viewImports",parsedView.imports().stream().map(i -> Map.of("alias",i.alias(),"module",i.specifier())).toList(),
            "views",parsedView.views().stream().map(FragmentRegions::viewFacts).toList());
    }
}

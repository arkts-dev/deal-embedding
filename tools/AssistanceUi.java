import deal.ui.*;
import java.nio.file.*;
import java.util.*;

/** Compile the framework-owned suggestion UI with its private, non-app capability inventory. */
public final class AssistanceUi {
    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]), output = Path.of(args[1]), distribution = Path.of(args[2]);
        Path src = output.resolve("src"); Files.createDirectories(src);
        String deal = Files.readString(root.resolve("core/assistance.deal"));
        String view = Files.readString(root.resolve("ui/assistance/suggestion.dealui"));
        Path app = src.resolve("experience.deal"), ui = src.resolve("experience.dealui"), pack = output.resolve("platform.dealui-pack");
        Files.writeString(app, deal); Files.writeString(ui, view);
        try(var files=Files.walk(distribution.resolve("ui"))){for(Path file:files.toList()){
            Path target=src.resolve("ui").resolve(distribution.resolve("ui").relativize(file));
            if(Files.isDirectory(file))Files.createDirectories(target);else Files.copy(file,target,StandardCopyOption.REPLACE_EXISTING);
        }}
        String packSource = Files.readString(root.resolve("ui/platform.dealui-pack")); Files.writeString(pack, packSource);
        Files.writeString(output.resolve("assistance.d.deal"),"export function open(): Promise<null>;\nexport function dismiss(): Promise<null>;\n");
        Files.copy(root.resolve("api/graphics.d.deal"),output.resolve("graphics.d.deal"),StandardCopyOption.REPLACE_EXISTING);
        Files.writeString(output.resolve("deal.json"),"{\"languageVersion\":\"1.6\",\"backend\":\"js\",\"moduleRoots\":[\"src\",\""+output.toAbsolutePath().relativize(distribution.toAbsolutePath()).toString().replace("\\","/")+"\"],\"externals\":{\"embedding/assistance\":{\"declaration\":\"assistance.d.deal\"},\"embedding/graphics\":{\"declaration\":\"graphics.d.deal\"}}}");
        var result = UiSourceGenerator.generate(ui, view, app, deal, Map.of("./platform.dealui-pack", UiParser.parsePack(pack,packSource)), distribution, Map.of("embedding/graphics",Files.readString(root.resolve("api/graphics.d.deal"))));
        Files.writeString(app, UiSourceGenerator.compilerSource(deal) + result.augmentation());
        Files.writeString(src.resolve("experience_entry.deal"),result.source());
    }
}

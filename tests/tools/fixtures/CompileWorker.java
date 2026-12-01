import java.io.*;
import java.net.*;
import java.nio.channels.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;

/** Test-only, sequential transport around the unchanged one-compilation entry. No results retained. */
public final class CompileWorker {
    private static String read(DataInputStream input) throws IOException {
        int length = input.readInt();
        if (length < 0 || length > 16 * 1024 * 1024) throw new IOException("Invalid compiler frame length");
        byte[] bytes = input.readNBytes(length);
        if (bytes.length != length) throw new EOFException("Truncated compiler frame");
        return new String(bytes, StandardCharsets.UTF_8);
    }
    private static void write(DataOutputStream output, String text) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        output.writeInt(bytes.length); output.write(bytes);
    }
    public static void main(String[] args) throws Exception {
        Path socket = Path.of(args[0]);
        try (var server = ServerSocketChannel.open(StandardProtocolFamily.UNIX)) {
            server.bind(UnixDomainSocketAddress.of(socket));
            // The harness owns stdin. Its exit/EOF closes the listening socket even without a stop call.
            Thread owner = new Thread(() -> {
                try { while (System.in.read() != -1) {} }
                catch (IOException ignored) {}
                System.exit(0); // also stop a compile in flight when its owning harness disappears
            }, "compiler-owner");
            owner.setDaemon(true); owner.start();
            System.out.println("READY"); System.out.flush();
            while (server.isOpen()) {
                try (var client = server.accept();
                     var input = new DataInputStream(Channels.newInputStream(client));
                     var output = new DataOutputStream(Channels.newOutputStream(client))) {
                    String[] request = new String[5];
                    for (int i = 0; i < request.length; i++) request[i] = read(input);
                    var stdout = new ByteArrayOutputStream(); var stderr = new ByteArrayOutputStream();
                    PrintStream previousOut = System.out, previousErr = System.err;
                    int status = 0;
                    try (var out = new PrintStream(stdout, true, StandardCharsets.UTF_8);
                         var err = new PrintStream(stderr, true, StandardCharsets.UTF_8)) {
                        System.setOut(out); System.setErr(err);
                        try { CompileComposer.main(request); }
                        catch (Exception | AssertionError failure) { status = 1; failure.printStackTrace(err); }
                        finally { System.setOut(previousOut); System.setErr(previousErr); }
                    }
                    output.writeInt(status);
                    write(output, stdout.toString(StandardCharsets.UTF_8));
                    write(output, stderr.toString(StandardCharsets.UTF_8));
                    output.flush();
                } catch (AsynchronousCloseException closed) {
                    if (server.isOpen()) throw closed;
                }
                // A disconnected/malformed client or a fatal VM error terminates the worker. Never retry.
            }
        } finally { Files.deleteIfExists(socket); }
    }
}

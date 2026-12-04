import java.io.*;
import java.lang.reflect.Method;
import java.net.URI;
import java.net.URL;
import java.net.URLClassLoader;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * KAGE release signing, run on the owner's own computer. Needs only a Java Development Kit (17 or newer).
 *
 *   java KageRelease.java keygen                 create the upload key (once, ever) in ~/KAGE-signing
 *   java KageRelease.java sign kage-build-12     sign that GitHub build's App Bundle and make a release APK
 *   java KageRelease.java sign path/to/app.aab   the same, from an unsigned .aab already on this computer
 *   java KageRelease.java info                   show the upload key's certificate fingerprints
 *
 * The password is typed when asked: it is never written into a file you keep, a command line, the repo or GitHub.
 * The keystore stays in ~/KAGE-signing (override with KAGE_SIGNING_DIR). Back it up (with its password, kept
 * separately in a password manager): every future update on Google Play must be signed with this same key.
 */
public class KageRelease {
    static final String REPO = "ritwikdasgupta2805-max/ritwiksportfolio";
    static final String PACKAGE = "com.ritwik.kage";
    static final String ALIAS = "kage-upload";
    static final String BUNDLETOOL_VERSION = "1.18.3";
    static final String BUNDLETOOL_SHA256 = "a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29";

    static Path home() {
        String d = System.getenv("KAGE_SIGNING_DIR");
        return d != null ? Paths.get(d) : Paths.get(System.getProperty("user.home"), "KAGE-signing");
    }
    static Path keystore() { return home().resolve("kage-upload.p12"); }

    public static void main(String[] args) throws Exception {
        if (args.length == 0) { usage(); return; }
        switch (args[0]) {
            case "keygen" -> keygen();
            case "sign" -> { if (args.length < 2) { usage(); return; } sign(args[1]); }
            case "info" -> info();
            default -> usage();
        }
    }

    static void usage() {
        System.out.println("""
            KAGE release signing
              java KageRelease.java keygen               create the upload key (once)
              java KageRelease.java sign <build-tag>     e.g. sign kage-build-12 (downloads that build)
              java KageRelease.java sign <file.aab>      sign an unsigned App Bundle on this computer
              java KageRelease.java info                 show the upload certificate's fingerprints
            Signing folder: %s""".formatted(home()));
    }

    // ───────────────────────────── keygen
    static void keygen() throws Exception {
        Files.createDirectories(home());
        restrict(home(), true);
        if (Files.exists(keystore())) {
            die("An upload key already exists at " + keystore() + ". It is never replaced by this tool.");
        }
        System.out.println("Creating KAGE's upload key in " + home());
        String who = ask("Name to put on the certificate (e.g. your name or studio): ");
        if (who.isBlank()) who = "KAGE";
        char[] p1 = password("Choose a keystore password (at least 8 characters): ");
        if (p1.length < 8) die("Too short.");
        char[] p2 = password("Type it again: ");
        if (!Arrays.equals(p1, p2)) die("The two passwords differ.");
        Map<String, String> env = Map.of("KAGE_KS_PASS", new String(p1));
        run(env, tool("keytool"), "-genkeypair", "-v",
            "-keystore", keystore().toString(), "-storetype", "PKCS12",
            "-storepass:env", "KAGE_KS_PASS", "-keypass:env", "KAGE_KS_PASS",
            "-alias", ALIAS, "-keyalg", "RSA", "-keysize", "4096", "-validity", "10950",
            "-dname", "CN=" + who.replace(",", " ") + ", O=KAGE");
        restrict(keystore(), false);
        Path pem = home().resolve("kage-upload-certificate.pem");
        run(env, tool("keytool"), "-exportcert", "-rfc", "-keystore", keystore().toString(),
            "-storepass:env", "KAGE_KS_PASS", "-alias", ALIAS, "-file", pem.toString());
        Arrays.fill(p1, '\0'); Arrays.fill(p2, '\0');
        System.out.println("\nDone.\n  Upload key:          " + keystore()
            + "\n  Upload certificate:  " + pem + " (public; safe to share with Google if asked)"
            + "\nBack up kage-upload.p12 now (e.g. to an encrypted drive or cloud folder), and keep the password in a"
            + "\npassword manager. Losing either means asking Google Play support to reset the upload key.");
        info();
    }

    static void info() throws Exception {
        if (!Files.exists(keystore())) die("No upload key yet. Run: java KageRelease.java keygen");
        char[] p = password("Keystore password: ");
        run(Map.of("KAGE_KS_PASS", new String(p)), tool("keytool"), "-list", "-v", "-keystore", keystore().toString(),
            "-storepass:env", "KAGE_KS_PASS", "-alias", ALIAS);
        Arrays.fill(p, '\0');
    }

    // ───────────────────────────── sign
    static void sign(String what) throws Exception {
        if (!Files.exists(keystore())) die("No upload key yet. Run: java KageRelease.java keygen");
        Path aab;
        String label;
        Path out;
        if (what.endsWith(".aab") && Files.exists(Paths.get(what))) {
            aab = Paths.get(what).toAbsolutePath();
            label = aab.getFileName().toString().replaceAll("\\.aab$", "");
            out = home().resolve("releases").resolve(label);
            Files.createDirectories(out);
        } else {
            label = what;
            out = home().resolve("releases").resolve(label);
            Files.createDirectories(out);
            String base = "https://github.com/" + REPO + "/releases/download/" + what + "/";
            System.out.println("Downloading build " + what + " …");
            Path sums = download(base + "SHA256SUMS.txt", out.resolve("SHA256SUMS.txt"));
            aab = download(base + "kage-release-unsigned.aab", out.resolve("kage-release-unsigned.aab"));
            String want = null;
            for (String line : Files.readAllLines(sums)) {
                String[] parts = line.trim().split("\\s+");
                if (parts.length == 2 && parts[1].replace("*", "").equals("kage-release-unsigned.aab")) want = parts[0];
            }
            if (want == null || !want.equalsIgnoreCase(sha256(aab))) die("The downloaded bundle does not match its checksum. Not signing.");
            System.out.println("  checksum OK");
        }
        Path bundletool = bundletool();

        // what is being signed
        String pkg = bundletoolOut(bundletool, "dump", "manifest", "--bundle=" + aab, "--xpath=/manifest/@package").trim();
        String vc = bundletoolOut(bundletool, "dump", "manifest", "--bundle=" + aab, "--xpath=/manifest/@android:versionCode").trim();
        String vn = bundletoolOut(bundletool, "dump", "manifest", "--bundle=" + aab, "--xpath=/manifest/@android:versionName").trim();
        System.out.println("Bundle: " + pkg + "  version " + vn + " (code " + vc + ")");
        if (!PACKAGE.equals(pkg)) die("Unexpected package " + pkg + " (expected " + PACKAGE + "). Not signing.");

        char[] pw = password("Keystore password: ");
        Map<String, String> env = Map.of("KAGE_KS_PASS", new String(pw));
        Path pwFile = Files.createTempFile("kage-ks", ".txt");
        try {
            restrict(pwFile, false);
            Files.writeString(pwFile, new String(pw), StandardCharsets.UTF_8);

            // 1. the App Bundle for Google Play: signed with jarsigner, as Google documents for .aab files
            Path signed = out.resolve("KAGE-" + vn + "-" + vc + ".aab");
            Files.copy(aab, signed, StandardCopyOption.REPLACE_EXISTING);
            run(env, tool("jarsigner"), "-keystore", keystore().toString(), "-storepass:env", "KAGE_KS_PASS",
                "-digestalg", "SHA-256", "-sigalg", "SHA256withRSA", signed.toString(), ALIAS);
            String v = runOut(env, tool("jarsigner"), "-verify", "-strict", "-keystore", keystore().toString(),
                "-storepass:env", "KAGE_KS_PASS", signed.toString(), ALIAS);
            if (!v.contains("jar verified")) die("jarsigner could not verify the signed bundle:\n" + v);
            System.out.println("  App Bundle signed and verified");

            // 2. a release APK for installing directly on a phone: the universal APK Google Play would build from
            //    this same bundle, signed with the same upload key
            Path apks = out.resolve("universal.apks");
            Files.deleteIfExists(apks);
            run(Map.of(), java(), "-jar", bundletool.toString(), "build-apks", "--mode=universal",
                "--bundle=" + signed, "--output=" + apks, "--ks=" + keystore(), "--ks-key-alias=" + ALIAS,
                "--ks-pass=file:" + pwFile, "--key-pass=file:" + pwFile);
            Path apk = out.resolve("KAGE-" + vn + "-" + vc + "-release.apk");
            try (ZipInputStream z = new ZipInputStream(Files.newInputStream(apks))) {
                for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                    if (e.getName().equals("universal.apk")) Files.copy(z, apk, StandardCopyOption.REPLACE_EXISTING);
                }
            }
            Files.deleteIfExists(apks);
            verifyApk(bundletool, apk);
        } finally {
            Files.deleteIfExists(pwFile);
            Arrays.fill(pw, '\0');
        }
        System.out.println("\nReady in " + out
            + "\n  KAGE-" + vn + "-" + vc + ".aab           upload this to Google Play Console"
            + "\n  KAGE-" + vn + "-" + vc + "-release.apk   install this on a phone to test");
    }

    /** checks the APK's v1/v2/v3 signatures with Google's apksig (inside bundletool) */
    static void verifyApk(Path bundletool, Path apk) throws Exception {
        try (URLClassLoader cl = new URLClassLoader(new URL[] { bundletool.toUri().toURL() }, KageRelease.class.getClassLoader())) {
            Class<?> builder = cl.loadClass("com.android.apksig.ApkVerifier$Builder");
            Object b = builder.getConstructor(File.class).newInstance(apk.toFile());
            Object verifier = builder.getMethod("build").invoke(b);
            Object result = verifier.getClass().getMethod("verify").invoke(verifier);
            Class<?> r = result.getClass();
            boolean ok = (boolean) r.getMethod("isVerified").invoke(result);
            boolean v1 = (boolean) r.getMethod("isVerifiedUsingV1Scheme").invoke(result);
            boolean v2 = (boolean) r.getMethod("isVerifiedUsingV2Scheme").invoke(result);
            boolean v3 = (boolean) r.getMethod("isVerifiedUsingV3Scheme").invoke(result);
            if (!ok) die("The release APK's signature did not verify: " + r.getMethod("getErrors").invoke(result));
            System.out.println("  release APK signed and verified (v1 " + v1 + ", v2 " + v2 + ", v3 " + v3 + ")");
        }
    }

    // ───────────────────────────── helpers
    static Path bundletool() throws Exception {
        Path jar = home().resolve("tools").resolve("bundletool-all-" + BUNDLETOOL_VERSION + ".jar");
        if (!Files.exists(jar) || !BUNDLETOOL_SHA256.equalsIgnoreCase(sha256(jar))) {
            Files.createDirectories(jar.getParent());
            System.out.println("Downloading Google's bundletool " + BUNDLETOOL_VERSION + " …");
            download("https://github.com/google/bundletool/releases/download/" + BUNDLETOOL_VERSION
                + "/bundletool-all-" + BUNDLETOOL_VERSION + ".jar", jar);
            if (!BUNDLETOOL_SHA256.equalsIgnoreCase(sha256(jar))) { Files.delete(jar); die("bundletool checksum mismatch."); }
        }
        return jar;
    }

    static Path download(String url, Path to) throws Exception {
        HttpClient c = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build();
        HttpResponse<Path> r = c.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofFile(to));
        if (r.statusCode() != 200) { Files.deleteIfExists(to); die("Download failed (" + r.statusCode() + "): " + url); }
        return to;
    }

    static String sha256(Path f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = Files.newInputStream(f)) {
            byte[] buf = new byte[1 << 16];
            for (int n; (n = in.read(buf)) > 0; ) md.update(buf, 0, n);
        }
        return HexFormat.of().formatHex(md.digest());
    }

    /** keytool / jarsigner from the JDK running this program */
    static String tool(String name) {
        Path bin = Paths.get(System.getProperty("java.home"), "bin");
        Path exe = bin.resolve(name + (System.getProperty("os.name").toLowerCase().contains("win") ? ".exe" : ""));
        if (!Files.exists(exe)) die(name + " not found in " + bin + ". Install a full JDK (e.g. Eclipse Temurin 21), not just a JRE.");
        return exe.toString();
    }

    static void run(Map<String, String> env, String... cmd) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(cmd).inheritIO();
        pb.environment().putAll(env);
        int code = pb.start().waitFor();
        if (code != 0) die("Failed (" + code + "): " + cmd[0].replaceAll(".*[/\\\\]", "") + " " + (cmd.length > 1 ? cmd[1] : ""));
    }

    static String runOut(Map<String, String> env, String... cmd) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(cmd).redirectErrorStream(true);
        pb.environment().putAll(env);
        Process p = pb.start();
        String s = new String(p.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        p.waitFor();
        return s;
    }

    /** bundletool's answer: its last line (the JVM may print notices such as "Picked up JAVA_TOOL_OPTIONS" first) */
    static String bundletoolOut(Path jar, String... args) throws Exception {
        List<String> cmd = new ArrayList<>(List.of(java(), "-jar", jar.toString()));
        cmd.addAll(List.of(args));
        String out = runOut(Map.of(), cmd.toArray(new String[0]));
        String last = "";
        for (String line : out.split("\\R")) {
            if (!line.isBlank() && !line.startsWith("Picked up ")) last = line.trim();
        }
        return last;
    }

    /** the java of the JDK running this program */
    static String java() {
        return tool("java");
    }

    static BufferedReader stdin;
    static String ask(String q) throws IOException {
        Console c = System.console();
        if (c != null) return c.readLine("%s", q);
        System.out.print(q);
        if (stdin == null) stdin = new BufferedReader(new InputStreamReader(System.in));
        String s = stdin.readLine();
        return s == null ? "" : s;
    }
    static char[] password(String q) throws IOException {
        Console c = System.console();
        if (c != null) { char[] p = c.readPassword("%s", q); return p == null ? new char[0] : p; }
        return ask(q).toCharArray(); // no terminal (piped input)
    }

    /** owner-only access where the file system supports it (macOS, Linux) */
    static void restrict(Path p, boolean dir) {
        try {
            Files.setPosixFilePermissions(p, PosixFilePermissions.fromString(dir ? "rwx------" : "rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // Windows: the file sits in the user's own profile folder
        }
    }

    static void die(String msg) {
        System.err.println("\n" + msg);
        System.exit(1);
    }
}

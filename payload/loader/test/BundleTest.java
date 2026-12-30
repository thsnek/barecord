package app.barecord.payload;

import java.io.*;
import java.nio.file.*;
import java.util.Arrays;
import java.util.zip.*;

public final class BundleTest {
    public static void main(String[] args) throws Exception {
        assert Bundle.host("com.discord", "com.discord");
        assert !Bundle.host("com.discord", "com.discord:push");
        assert !Bundle.host("other", "other");
        assert Bundle.main(true, "assets://index.android.bundle");
        assert Bundle.main(false, "/cache/index.android.bundle");
        assert !Bundle.main(false, "/cache/barecord.bundle");
        assert !Bundle.main(true, "assets://index.android.bundle.patch");
        File cache = new File(args[1]);
        try (ZipFile apk = new ZipFile(args[0])) {
            assert apk.getEntry("classes.dex") != null;
            assert apk.getEntry("assets/xposed_init") != null;
        }
        byte[] source = Files.readAllBytes(Paths.get("dist/barecord.bundle"));
        for (int i = 0; i < 2; i++) {
            File extracted = Bundle.extract(args[0], cache);
            assert Arrays.equals(source, Files.readAllBytes(extracted.toPath()));
        }
        File bad = new File(cache, "bad.zip");
        try (ZipOutputStream zip = new ZipOutputStream(new FileOutputStream(bad))) {
            zip.putNextEntry(new ZipEntry("assets/barecord.bundle"));
            source[8] = 96;
            zip.write(source);
        }
        try {
            Bundle.extract(bad.getPath(), cache);
            throw new AssertionError("Wrong bytecode accepted");
        } catch (IOException expected) {
            assert "Expected HBC 98".equals(expected.getMessage());
        }
        System.out.println("Loader package and extraction tests passed");
    }
}

package app.barecord.payload;

import java.io.*;
import java.util.zip.*;

final class Bundle {
    static boolean host(String name, String process) {
        return ("com.discord".equals(name) || "app.barecord".equals(name)
                || "com.barecord".equals(name)) && name.equals(process);
    }

    static boolean main(boolean asset, String path) {
        if (asset) return "assets://index.android.bundle".equals(path);
        return path != null && path.startsWith("/") && path.endsWith("/index.android.bundle");
    }

    // Keep the file available after return because React Native can queue reads.
    static synchronized File extract(String apk, File cache) throws IOException {
        if (apk == null || cache == null) throw new IOException("Missing module or cache");
        try (ZipFile zip = new ZipFile(apk)) {
            ZipEntry entry = zip.getEntry("assets/barecord.bundle");
            if (entry == null || entry.getSize() < 12 || entry.getSize() > 1024 * 1024)
                throw new IOException("Invalid bundle size");
            File tmp = File.createTempFile("barecord-", ".tmp", cache);
            try {
                try (DataInputStream in = new DataInputStream(zip.getInputStream(entry));
                     FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] bytes = new byte[(int) entry.getSize()];
                    in.readFully(bytes);
                    byte[] header = {(byte)198,31,(byte)188,3,(byte)193,3,25,31,98,0,0,0};
                    for (int i = 0; i < header.length; i++)
                        if (bytes[i] != header[i]) throw new IOException("Expected HBC 98");
                    out.write(bytes);
                }
                File target = new File(cache, "barecord.bundle");
                if (!tmp.setReadOnly() || !tmp.renameTo(target))
                    throw new IOException("Cannot publish bundle");
                return target;
            } finally {
                tmp.delete();
            }
        }
    }
}

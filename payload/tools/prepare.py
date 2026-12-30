"""Remove only the pinned manifest's attribution permission declarations."""
import argparse
import pathlib
import struct
import subprocess
import tempfile
import zipfile

PERMISSIONS = {
    "com.google.android.gms.permission.AD_ID",
    "android.permission.ACCESS_ADSERVICES_ATTRIBUTION",
    "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
    "com.samsung.android.mapsagent.permission.READ_APP_INFO",
    "com.huawei.appmarket.service.commondata.permission.GET_COMMON_DATA",
}


def strip_permissions(data):
    def u32(offset):
        return struct.unpack_from("<I", data, offset)[0]

    if u32(0) != 0x80003 or u32(4) != len(data) or u32(8) != 0x1c0001 or u32(24) & 256:
        raise ValueError("Expected the pinned binary XML with UTF-16 strings")

    def string(index):
        if index >= u32(16):
            raise ValueError("Invalid string index")
        offset = 8 + u32(28) + u32(36 + index * 4)
        size = struct.unpack_from("<H", data, offset)[0]
        return data[offset + 2:offset + 2 + size * 2].decode("utf-16le")

    out = bytearray(data[:8])
    removed = set()
    pos = 8
    while pos < len(data):
        kind, header, size = struct.unpack_from("<HHI", data, pos)
        if size < 8 or pos + size > len(data):
            raise ValueError("Invalid XML chunk")
        if kind == 0x102 and string(u32(pos + 20)) == "uses-permission":
            start, stride, count = struct.unpack_from("<HHH", data, pos + 24)
            attrs = [pos + header + start + stride * i for i in range(count)]
            names = [string(u32(a + 16)) for a in attrs
                     if string(u32(a + 4)) == "name" and data[a + 15] == 3]
            if len(names) == 1 and names[0] in PERMISSIONS:
                end = pos + size
                if u32(end) != 0x100103 or u32(end + 4) != 24 or u32(end + 20) != u32(pos + 20):
                    raise ValueError("Expected an empty permission element")
                removed.add(names[0])
                pos = end + 24
                continue
        out.extend(data[pos:pos + size])
        pos += size
    if removed != PERMISSIONS:
        raise ValueError("Permission set differs from Discord 359.24")
    struct.pack_into("<I", out, 4, len(out))
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new output file")
    badging = subprocess.check_output(["aapt", "dump", "badging", args.original], text=True)
    if not badging.startswith("package: name='com.discord' versionCode='359024'"):
        parser.error("Requires the original com.discord 359024 APK")
    with tempfile.TemporaryDirectory() as folder, zipfile.ZipFile(args.original) as apk:
        tmp = pathlib.Path(folder) / "unsigned.apk"
        manifest = strip_permissions(apk.read("AndroidManifest.xml"))
        with zipfile.ZipFile(tmp, "w") as dest:
            for info in apk.infolist():
                name = info.filename
                if name.startswith("META-INF/") and name.upper().endswith((".RSA", ".DSA", ".EC", ".SF", ".MF")):
                    continue
                dest.writestr(info, manifest if name == "AndroidManifest.xml" else apk.read(info))
        subprocess.run(["zipalign", "-P", "16", "4", tmp, args.output], check=True)
    print("Prepared unsigned input for local patching. The original is unchanged.")


if __name__ == "__main__":
    main()

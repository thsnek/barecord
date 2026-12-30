#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_HOME:?Set ANDROID_HOME}
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
out="$PWD/dist/android"
mkdir -p "$out"
rm -f dist/barecord-payload-debug.apk
npm test

# Compile-only Xposed API. LSPatch supplies the implementation.
api="$out/api-82.jar"
if [[ ! -f $api ]]; then
    curl -fsSL https://api.xposed.info/de/robv/android/xposed/api/82/api-82.jar -o "$api"
fi
echo "f48c635f1c7469fdec0e00ad2ea0b7a6b2f5b55065784a35b7ca3a84615e8e25  $api" | sha256sum -c -
tmp=$(mktemp -d "$out/build.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/classes" "$tmp/assets"
cp loader/assets/xposed_init dist/barecord.bundle "$tmp/assets/"
compiler=(javac --release 8)
if [[ -n ${ECJ_JAR:-} ]]; then compiler=(java -jar "$ECJ_JAR" -8 -proc:none); fi
"${compiler[@]}" -cp "$platform:$api" -d "$tmp/classes" loader/src/*.java
"$tools/d8" --min-api 24 --lib "$platform" --classpath "$api" --output "$tmp" "$tmp"/classes/app/barecord/payload/*.class
"$tools/aapt2" link -I "$platform" --manifest loader/AndroidManifest.xml -A "$tmp/assets" -o "$tmp/raw.apk"
(cd "$tmp" && zip -q raw.apk classes.dex)
"$tools/zipalign" 4 "$tmp/raw.apk" "$tmp/aligned.apk"
key="$out/debug.keystore"
if [[ ! -f $key ]]; then
    keytool -genkeypair -keystore "$key" -alias androiddebugkey -keyalg RSA -keysize 2048 \
        -storepass android -keypass android -validity 3650 -dname "CN=Barecord Debug"
fi
apk="$PWD/dist/barecord-payload-debug.apk"
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --out "$apk" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose "$apk"
"${compiler[@]}" -cp "$tmp/classes" -d "$tmp/classes" loader/test/BundleTest.java
java -ea -cp "$tmp/classes" app.barecord.payload.BundleTest "$apk" "$tmp"

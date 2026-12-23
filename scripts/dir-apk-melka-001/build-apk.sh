#!/usr/bin/env bash
# ============================================================================
# build-apk.sh — DIR-APK-MELKA-001 (گام دوم مالک · ۲ دی ۱۴۰۵)
# ساخت APK اپلیکیشن اندروید ملکا (WebView بومی) — بدون Gradle/AGP:
#   aapt2 compile+link → javac(17) → d8 → zip → zipalign → apksigner
# ابزارها: /home/z/android-sdk (build-tools 34 + android.jar API34)
# امضا: keystore مالک (melka-relay.jks — همان هویت امضای اپ رله)
# ============================================================================
set -euo pipefail

SDK=/home/z/android-sdk
JAVAC=/home/z/zulu17.54.21-ca-jdk17.0.13-linux_x64/bin/javac
BT="$SDK/build-tools/34"
PLATFORM="$SDK/platforms/android-34.jar"
PROJ=/home/z/my-project/melka-app-android
OUT="$PROJ/build"
KS=/home/z/my-project/melka-relay-android/melka-relay.jks
KS_PASS=melka-relay-store
KS_ALIAS=melka-relay

APK_NAME=melka-app.apk
rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/apk"

echo "— [1/6] aapt2 compile (منابع)"
"$BT/aapt2" compile --dir "$PROJ/res" -o "$OUT/res.zip"

echo "— [2/6] aapt2 link (مانیفست + R.java)"
"$BT/aapt2" link \
  -o "$OUT/apk/base.apk" \
  -I "$PLATFORM" \
  --manifest "$PROJ/AndroidManifest.xml" \
  --java "$OUT/gen" \
  --auto-add-overlay \
  "$OUT/res.zip"

echo "— [3/6] کامپایل جاوا (Zulu JDK17 — javac)"
find "$OUT/gen" "$PROJ/java" -name "*.java" > "$OUT/sources.txt"
"$JAVAC" -source 17 -target 17 -nowarn -encoding UTF-8 \
  -classpath "$PLATFORM" \
  -d "$OUT/classes" \
  @"$OUT/sources.txt"

echo "— [4/6] d8 (dex)"
find "$OUT/classes" -name "*.class" > "$OUT/classes.txt"
"$BT/d8" --release --min-api 26 \
  --lib "$PLATFORM" \
  --output "$OUT/apk" \
  $(cat "$OUT/classes.txt")

echo "— [5/6] بسته‌بندی + zipalign"
cd "$OUT/apk"
zip -q base.apk classes.dex
rm -f aligned.apk
"$BT/zipalign" -f -p 4 base.apk aligned.apk

echo "— [6/6] امضا (v1+v2+v3)"
"$BT/apksigner" sign \
  --ks "$KS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --ks-key-alias "$KS_ALIAS" \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT/$APK_NAME" aligned.apk

"$BT/apksigner" verify --print-certs "$OUT/$APK_NAME" | head -4

# تحویل: مخزن تحویل (قانون فایل v3 — سرو از مسیر /deliver/apk/) + پوشهٔ download
DELIVER=/home/z/my-project/deliver-store/apk
mkdir -p "$DELIVER"
cp "$OUT/$APK_NAME" "$DELIVER/$APK_NAME"
mkdir -p /home/z/my-project/download/DIR-APK-MELKA-001
cp "$OUT/$APK_NAME" /home/z/my-project/download/DIR-APK-MELKA-001/$APK_NAME
sha256sum "$OUT/$APK_NAME" | tee /home/z/my-project/download/DIR-APK-MELKA-001/sha256.txt
ls -la "$DELIVER/$APK_NAME"
echo "✅ APK آماده است: deliver-store/apk/$APK_NAME (سرو: /deliver/apk/$APK_NAME)"

#!/usr/bin/env bash
set -euo pipefail

MAC_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SRC_DIR="$MAC_DIR/apple-ai"
OUT_DIR="$MAC_DIR/bin"
OUT="$OUT_DIR/esims-apple-ai"

mkdir -p "$OUT_DIR"

SDK=""
for candidate in \
  "$(xcrun --sdk macosx --show-sdk-path 2>/dev/null)" \
  "/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk" \
  "/Library/Developer/CommandLineTools/SDKs/MacOSX27.2.sdk" \
  "/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk"; do
  if [ -d "$candidate/System/Library/Frameworks/FoundationModels.framework" ]; then
    SDK="$candidate"
    break
  fi
done

if [ -z "$SDK" ]; then
  if [ -x "$OUT" ]; then
    echo "[build-apple-ai] FoundationModels SDK not found, keeping existing binary at $OUT"
    exit 0
  fi
  echo "[build-apple-ai] Warning: FoundationModels SDK not found; skipping native Apple Intelligence helper."
  exit 0
fi

echo "[build-apple-ai] Compiling AppleIntelligenceHelper with SDK: $SDK"
swiftc -O -sdk "$SDK" -target arm64-apple-macosx26.0 -parse-as-library "$SRC_DIR"/*.swift -o "$OUT"
chmod +x "$OUT"
echo "[build-apple-ai] Built $OUT ($(du -h "$OUT" | awk '{print $1}'))"

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_ENV=production
npx --no-install expo prebuild --platform android --no-install
(cd android && ./gradlew :app:assembleRelease)
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
signer=$(find "$sdk/build-tools" -name apksigner -type f | sort | tail -1)
if [[ ! -x "$signer" ]]; then echo "请设置 ANDROID_HOME 并安装 Android Build Tools" >&2; exit 1; fi
# Keep a private signing identity across local builds, including clean prebuilds.
umask 077
mkdir -p .signing dist
if [[ ! -f .signing/homebox.p12 ]]; then
  openssl rand -hex 32 > .signing/password
  keytool -genkeypair -keystore .signing/homebox.p12 -storetype PKCS12 \
    -storepass:file .signing/password -alias homebox -keyalg RSA -keysize 3072 \
    -validity 10000 -dname "CN=Home Box Android"
fi
"$signer" sign --ks .signing/homebox.p12 --ks-pass file:.signing/password \
  --ks-key-alias homebox --out dist/homebox.apk android/app/build/outputs/apk/release/app-release.apk
"$signer" verify dist/homebox.apk

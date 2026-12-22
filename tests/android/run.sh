#!/usr/bin/env bash
# Sull'emulatore Android (GitHub Actions): installa l'APK di debug, apre FitOut e collega
# Playwright alla WebView vera (CDP) per controllare isolamento, ritaglio e tempi.
set -euo pipefail
APK=android/app/build/outputs/apk/debug/app-debug.apk
adb install -r "$APK"
adb shell pm grant app.fitout.wardrobe android.permission.POST_NOTIFICATIONS || true
adb shell am start -n app.fitout.wardrobe/.MainActivity
for i in $(seq 1 60); do
  SOCK=$(adb shell cat /proc/net/unix | grep -o 'webview_devtools_remote_[0-9]*' | head -1 || true)
  [ -n "$SOCK" ] && break
  sleep 2
done
echo "devtools socket: $SOCK"
adb forward tcp:9222 "localabstract:$SOCK"
mkdir -p test-results
if ! node tests/android/webview.mjs; then
  echo "---- logcat (WebView, crash, memoria) ----"
  PID=$(adb shell pidof app.fitout.wardrobe || true)
  echo "app pid: ${PID:-morta}"
  adb logcat -d | grep -E " (chromium|cr_[A-Za-z]+|Capacitor[^:]*|lowmemorykiller|lmkd|ActivityManager|DEBUG|libc)\s*:" \
    | grep -vE "NamespaceManager|TimedProcessReaper" | tail -150 | tee test-results/logcat.txt
  exit 1
fi

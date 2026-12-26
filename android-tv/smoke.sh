#!/bin/bash
# يفتح التطبيق على محاكي تلفزيون، ويتنقل بأزرار الريموت، ويتأكد أنه ما انهار
set -e
cd "$(dirname "$0")"
mkdir -p smoke
pkg=io.github.jabaliov.eldaheeh.tv
shot() { adb exec-out screencap -p > "smoke/$1.png"; }
key() { for k in "$@"; do adb shell input keyevent "KEYCODE_DPAD_$k"; sleep 1; done; }
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n $pkg/.MainActivity --ez text_covers true
sleep 12; shot home
key DOWN; shot browse
key CENTER; sleep 1; shot track
adb shell input keyevent KEYCODE_BACK; sleep 1
key DOWN DOWN CENTER; sleep 2; shot details
key DOWN CENTER; sleep 1; shot favorite
adb shell input keyevent KEYCODE_BACK; sleep 1
# التحديث من داخل التطبيق: خادم محلي يقدّم نسخة أحدث، ونضغط «حدّث الآن»
if [ -f update-test/new.apk ]; then
  (cd update-test && python3 -m http.server 8099 >/dev/null 2>&1 &)
  start() { adb shell am force-stop $pkg; adb shell am start -W -n $pkg/.MainActivity --ez text_covers true --es update_feed http://10.0.2.2:8099/latest.json; sleep 10; }
  start; shot update
  key CENTER; sleep 4; shot update-permission
  adb shell dumpsys activity activities | grep -m1 ResumedActivity || true
  adb shell appops set $pkg REQUEST_INSTALL_PACKAGES allow; sleep 2
  start; key CENTER; sleep 3; shot update-installing; sleep 12; shot update-after
  adb shell dumpsys package $pkg | grep -m1 versionName | tee smoke/version.txt
  grep -q 9.9.9 smoke/version.txt
  adb shell am start -W -n $pkg/.MainActivity --ez text_covers true; sleep 8; shot updated
fi
adb logcat -d > smoke/logcat.txt
adb shell pidof $pkg
! grep -q "FATAL EXCEPTION" smoke/logcat.txt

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
  python3 -m http.server 8099 -d update-test >/dev/null 2>&1 </dev/null & server=$!
  trap 'kill $server' EXIT
  version() { adb shell dumpsys package $pkg | grep -m1 versionName | tr -d ' \r'; }
  adb shell am force-stop $pkg
  adb shell am start -W -n $pkg/.MainActivity --ez text_covers true --es update_feed http://10.0.2.2:8099/latest.json
  sleep 10; shot update
  key CENTER; sleep 4; shot update-permission      # شاشة الإذن في إعدادات التلفزيون
  key CENTER; sleep 2; shot update-allowed
  adb shell appops get $pkg REQUEST_INSTALL_PACKAGES
  adb shell input keyevent KEYCODE_BACK; sleep 2; shot update-installing; sleep 15; shot update-after
  # بعض النسخ تقفل التطبيق بعد الإذن: يفتحه المستخدم ويضغط مرة ثانية
  if [ "$(version)" != versionName=9.9.9 ]; then
    echo "بعد الإذن: $(version)، نعيد الفتح"
    adb shell am start -n $pkg/.MainActivity --ez text_covers true --es update_feed http://10.0.2.2:8099/latest.json
    sleep 10; shot update-again; key CENTER; sleep 15; shot update-after2
  fi
  version; test "$(version)" = versionName=9.9.9
  adb shell am start -W -n $pkg/.MainActivity --ez text_covers true; sleep 8; shot updated
fi
adb logcat -d > smoke/logcat.txt
adb shell pidof $pkg
! grep -q "FATAL EXCEPTION" smoke/logcat.txt

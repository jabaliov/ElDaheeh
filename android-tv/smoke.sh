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
adb logcat -d > smoke/logcat.txt
adb shell pidof $pkg
! grep -q "FATAL EXCEPTION" smoke/logcat.txt

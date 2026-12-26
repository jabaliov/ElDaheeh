#!/bin/bash
# يبني نسخة التجربة، ونسخة 9.9.9 نختبر فيها التحديث من داخل التطبيق
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p update-test
ELDAHEEH_TV_VERSION=9.9.9 ./gradlew --no-daemon assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk update-test/new.apk
printf '{"version":"9.9.9","tv":{"file":"new.apk","size":%s,"sha256":"%s"}}' "$(stat -c %s update-test/new.apk)" "$(sha256sum update-test/new.apk | cut -d' ' -f1)" > update-test/latest.json
./gradlew --no-daemon assembleDebug

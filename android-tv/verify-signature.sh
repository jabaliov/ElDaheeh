#!/bin/bash
# يتأكد أن ملف APK موقّع بالمفتاح المتوقع
set -euo pipefail
tool="$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)"
"$tool" verify --print-certs "$1" | tee /dev/stderr | grep -qi "certificate SHA-256 digest: $2" || { echo "::error::التوقيع لا يطابق البصمة المتوقعة"; exit 1; }

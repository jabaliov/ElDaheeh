#!/bin/bash
# يولّد مفتاح توقيع ثابت لنسخة التلفزيون: bash android-tv/make-keystore.sh <مجلد خارج المستودع>
# ما يطبع أي سر. احفظ المجلد في مكان آمن: ضياعه يعني إن المستخدمين لازم يحذفون التطبيق عشان يحدّثونه.
set -euo pipefail
umask 077
out="${1:?حدّد مجلداً للمفتاح}"
mkdir -p "$out"
[ -e "$out/eldaheeh.p12" ] && { echo "فيه مفتاح في هذا المجلد. ما غيّرت شيئاً."; exit 1; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
openssl rand -hex 24 | tr -d '\n' > "$out/ELDAHEEH_KEYSTORE_PASSWORD.txt"
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes -subj "/CN=ElDaheeh TV" -keyout "$tmp/key.pem" -out "$tmp/cert.pem" 2>/dev/null
openssl pkcs12 -export -name eldaheeh -inkey "$tmp/key.pem" -in "$tmp/cert.pem" -out "$out/eldaheeh.p12" -passout "file:$out/ELDAHEEH_KEYSTORE_PASSWORD.txt"
openssl base64 -A -in "$out/eldaheeh.p12" > "$out/ELDAHEEH_KEYSTORE_B64.txt"
# البصمة عامة وليست سراً: يتأكد منها سير الإصدار
openssl x509 -in "$tmp/cert.pem" -outform DER | openssl dgst -sha256 -r | cut -d' ' -f1 > "$out/fingerprint.txt"
echo "البصمة: $(cat "$out/fingerprint.txt")"

#!/bin/bash
# بوابة آخر قطار: تفشل (exit غير صفر) لو أي فحص وقع.
# الاستخدام: bash qa/run.sh [مسار index.html]
set -u
FILE="${1:-index.html}"
FAIL=0
echo "== 1) الريبو (مفيش index (n).html، و index.html مرة واحدة)"
if [ -d .git ]; then
  stray=$(git ls-files | grep -E 'index \([0-9]+\)\.html')
  cnt=$(git ls-files | grep -c '^index\.html$')
  [ -n "$stray" ] && { echo "FAIL ملف مكرر: $stray"; FAIL=1; }
  [ "$cnt" = "1" ] || { echo "FAIL index.html مش مرة واحدة ($cnt)"; FAIL=1; }
else
  echo "SKIP مفيش .git هنا"
fi
echo "== 2) الختم (الهاش على المحتوى وفيه أصفار لازم يساوي الختم المكتوب)"
ST=qa/stamp.mjs; [ -f "$ST" ] || ST=qa/tools/stamp.mjs
if [ -f "$ST" ]; then
  node "$ST" --check "$FILE" || FAIL=1
else
  echo "FAIL stamp.mjs مش موجود"; FAIL=1
fi
echo "== 3) البيلد لازم يكون مكتوب في الملف"
grep -q "window.BUILD='v" "$FILE" || { echo "FAIL مفيش BUILD"; FAIL=1; }
if [ "$FAIL" != "0" ]; then echo "RESULT FAIL"; exit 1; fi
echo "RESULT OK"
exit 0

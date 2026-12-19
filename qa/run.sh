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
echo "== 4) الوضوح على ٣٦٠ (نص >= ١١px، HUD بعيد >= ٦px عن أي زر لمس)"
if [ -f qa/legible.mjs ]; then
  DIR=$(cd "$(dirname "$FILE")" && pwd); BASE=$(basename "$FILE")
  PORT=$((8200 + RANDOM % 600))
  python3 -m http.server $PORT --directory "$DIR" >/dev/null 2>&1 & SRV=$!
  for i in $(seq 1 25); do (exec 3<>/dev/tcp/127.0.0.1/$PORT) 2>/dev/null && break; sleep 0.3; done
  node qa/legible.mjs "http://localhost:$PORT/$BASE" || FAIL=1
  # كونترول: نفس الفحص على صندوق هدف مضيّق عمدًا — لازم يمسك القطع ويخرج بفشل
  if node qa/legible.mjs "http://localhost:$PORT/$BASE" --neg-cut >/tmp/negcut.txt 2>&1; then
    echo "FAIL الكونترول ما مسكش القطع"; FAIL=1
  else
    echo "كونترول القطع مسك ✓"
  fi
  if node qa/legible.mjs "http://localhost:$PORT/$BASE" --neg-overlap >/tmp/negov.txt 2>&1; then
    echo "FAIL كونترول التراكب ما مسكش"; FAIL=1
  else
    echo "كونترول التراكب مسك ✓"
  fi
  kill $SRV 2>/dev/null
else
  echo "FAIL qa/legible.mjs مش موجود"; FAIL=1
fi
echo "== 5) يتقال مرة واحدة (كل ميكانيكا سطر واحد في الدور)"
if [ -f qa/teach.mjs ]; then
  DIR2=$(cd "$(dirname "$FILE")" && pwd); BASE2=$(basename "$FILE")
  PORT2=$((8800 + RANDOM % 400))
  python3 -m http.server $PORT2 --directory "$DIR2" >/dev/null 2>&1 & SRV2=$!
  for i in $(seq 1 25); do (exec 3<>/dev/tcp/127.0.0.1/$PORT2) 2>/dev/null && break; sleep 0.3; done
  node qa/teach.mjs "http://localhost:$PORT2/$BASE2" || FAIL=1
  kill $SRV2 2>/dev/null
else
  echo "FAIL qa/teach.mjs مش موجود"; FAIL=1
fi
echo "== 6) الإدخال مش بيلتصق (كل إدخال يرجع صفر بعد السيب)"
if [ -f qa/inputlatch.mjs ]; then
  DIR3=$(cd "$(dirname "$FILE")" && pwd); BASE3=$(basename "$FILE")
  PORT3=$((9300 + RANDOM % 400))
  python3 -m http.server $PORT3 --directory "$DIR3" >/dev/null 2>&1 & SRV3=$!
  for i in $(seq 1 25); do (exec 3<>/dev/tcp/127.0.0.1/$PORT3) 2>/dev/null && break; sleep 0.3; done
  node qa/inputlatch.mjs "http://localhost:$PORT3/$BASE3" || FAIL=1
  node qa/inputlatch.mjs "http://localhost:$PORT3/$BASE3" --control || FAIL=1
  kill $SRV3 2>/dev/null
else
  echo "FAIL qa/inputlatch.mjs مش موجود"; FAIL=1
fi
if [ "$FAIL" != "0" ]; then echo "RESULT FAIL"; exit 1; fi
echo "RESULT OK"
exit 0

#!/usr/bin/env bash
# Native-library audit for KAGE's Android builds (64-bit and 16 KB page-size readiness).
# Usage: check-native.sh <apk-or-aab>... — lists every .so in each archive and in every resolved Gradle
# dependency (AAR/JAR), and for each one found checks its ABI and that every PT_LOAD segment is aligned
# to at least 16 KB (0x4000). Exits non-zero if a library fails the 16 KB check.
set -uo pipefail
fail=0
work=$(mktemp -d)
check_so() { # <path-to-.so> <label>
  local so=$1 label=$2
  local cls; cls=$(readelf -h "$so" 2>/dev/null | awk -F: '/Class:/{gsub(/ /,"",$2);print $2}')
  local mach; mach=$(readelf -h "$so" 2>/dev/null | awk -F: '/Machine:/{sub(/^ +/,"",$2);print $2}')
  local minalign=""
  while read -r a; do
    local v=$((a))
    if [ -z "$minalign" ] || [ "$v" -lt "$minalign" ]; then minalign=$v; fi
  done < <(readelf -lW "$so" | awk '$1=="LOAD"{print $NF}')
  local ok="OK"
  if [ -z "$minalign" ] || [ "$minalign" -lt 16384 ]; then ok="NOT 16KB-ALIGNED"; fail=1; fi
  printf '  %s  [%s, %s, min LOAD align=%s]  %s\n' "$label" "$cls" "$mach" "${minalign:-?}" "$ok"
}
scan_zip() { # <zip> <label>
  local z=$1 label=$2 n=0
  local d="$work/$(basename "$z").x"
  mkdir -p "$d"
  while read -r entry; do
    n=$((n + 1))
    unzip -q -o "$z" "$entry" -d "$d"
    check_so "$d/$entry" "$label!$entry"
  done < <(unzip -Z1 "$z" 2>/dev/null | grep -E '\.so$')
  echo "  $label: $n native libraries"
}
echo "== Built archives"
for f in "$@"; do scan_zip "$f" "$(basename "$f")"; done
echo "== Resolved Gradle dependencies (AAR/JAR in the Gradle cache)"
total=0
while read -r dep; do
  c=$(unzip -Z1 "$dep" 2>/dev/null | grep -cE '\.so$' || true)
  total=$((total + 1))
  [ "${c:-0}" -gt 0 ] && scan_zip "$dep" "$(basename "$dep")"
done < <(find "${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1" -type f \( -name '*.aar' -o -name '*.jar' \) 2>/dev/null)
echo "  scanned $total dependency archives"
echo "== Project jniLibs folders"
find android node_modules/@capacitor -type d -name jniLibs 2>/dev/null | sed 's/^/  /' || true
find android node_modules/@capacitor -type f -name '*.so' 2>/dev/null | sed 's/^/  so: /' || true
rm -rf "$work"
[ $fail -eq 0 ] && echo "RESULT: no 16 KB page-size problems" || echo "RESULT: 16 KB page-size problems found"
exit $fail

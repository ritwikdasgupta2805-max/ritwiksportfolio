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
echo "== The app's own release dependencies (from KAGE_DEPS_REPORT, a Gradle 'dependencies' report)"
# Only libraries that ship inside the app count. (The Gradle cache also holds the build tools themselves,
# e.g. the Kotlin compiler with desktop .so files; those never reach the APK.)
total=0
cache="${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1"
if [ -n "${KAGE_DEPS_REPORT:-}" ] && [ -f "$KAGE_DEPS_REPORT" ]; then
  while read -r g n v; do
    for dep in "$cache/$g/$n/$v"/*/*.aar "$cache/$g/$n/$v"/*/*.jar; do
      [ -f "$dep" ] || continue
      case "$dep" in *-sources.jar|*-javadoc.jar) continue;; esac
      total=$((total + 1))
      c=$(unzip -Z1 "$dep" 2>/dev/null | grep -cE '\.so$' || true)
      [ "${c:-0}" -gt 0 ] && scan_zip "$dep" "$g:$n:$v"
    done
  done < <(grep -oE '[a-zA-Z0-9_.-]+:[a-zA-Z0-9_.-]+:[0-9][a-zA-Z0-9_.-]*( -> [0-9][a-zA-Z0-9_.-]*)?' "$KAGE_DEPS_REPORT" \
           | sed -E 's/^([^:]+):([^:]+):[^ ]+ -> (.+)$/\1:\2:\3/' | sort -u | tr ':' ' ')
  echo "  scanned $total dependency archives"
else
  echo "  (no dependency report given)"
fi
echo "== Project jniLibs folders"
find android node_modules/@capacitor -type d -name jniLibs 2>/dev/null | sed 's/^/  /' || true
find android node_modules/@capacitor -type f -name '*.so' 2>/dev/null | sed 's/^/  so: /' || true
rm -rf "$work"
[ $fail -eq 0 ] && echo "RESULT: no 16 KB page-size problems" || echo "RESULT: 16 KB page-size problems found"
exit $fail

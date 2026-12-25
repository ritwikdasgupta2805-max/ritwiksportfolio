#!/bin/bash
# Release: bump the version (service worker + stylesheet link) and refresh the list of files phones keep.
cd "$(dirname "$0")/.."
N=$(( $(grep -o "VERSION = 'v[0-9]*" sw.js | grep -o '[0-9]*$') + 1 ))
sed -i "s/VERSION = 'v[0-9]*'/VERSION = 'v$N'/" sw.js
sed -i "s/\(studio\|glass\).css?v=[0-9]*/\1.css?v=$N/g" index.html
LIST=$( { echo index.html; echo config.js; echo manifest.webmanifest; echo css/studio.css; echo css/glass.css; find js assets -type f | sort; } | sed "s/.*/  '&',/")
python3 - "$LIST" <<'P'
import sys, re
s = open('sw.js').read()
s = re.sub(r"// FILES-START.*?// FILES-END", "// FILES-START (written by dev/bump.sh)\nconst FILES = [\n" + sys.argv[1] + "\n];\n// FILES-END", s, flags=re.S)
open('sw.js', 'w').write(s)
P
echo "v$N"

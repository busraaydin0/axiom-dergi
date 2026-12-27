#!/bin/bash
# Mac için başlatıcı: çift tıklayın. Kapatmak için bu pencerede Ctrl+C.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "Node.js 22 veya üzeri gerekli: https://nodejs.org"; read -r -p "Kapatmak için Enter"; exit 1
fi
[ -d server/node_modules ] || (cd server && npm install) || exit 1
[ -d client/node_modules ] || (cd client && npm install) || exit 1
trap 'kill 0' EXIT
(cd server && npm start) &
(cd client && npm run dev -- --open) &
wait

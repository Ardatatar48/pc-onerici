#!/bin/sh
# macOS / Linux: çift tıkla (ya da terminalde: sh baslat.command)
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Node.js gerekli: https://nodejs.org (LTS) kurup tekrar dene."; open https://nodejs.org 2>/dev/null; exit 1; }
node server.js

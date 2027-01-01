#!/bin/bash
cd "$(dirname "$0")" || exit 1
node eski-kayitlari-tasi.mjs "$@"
read -r -p "Kapatmak için Enter"

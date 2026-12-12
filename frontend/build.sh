#!/usr/bin/env sh
set -eu

API_URL="${API_BASE_URL:-http://127.0.0.1:8000}"
printf 'window.SEATDESK_CONFIG = {\n  API_BASE: "%s"\n};\n' "$API_URL" > js/config.js

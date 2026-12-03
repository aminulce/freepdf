#!/usr/bin/env bash
# Serve FreePDF locally and open it: http://localhost:8080
cd "$(dirname "$0")"
PORT="${1:-8080}"
( sleep 1; xdg-open "http://localhost:$PORT/" >/dev/null 2>&1 || true ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1

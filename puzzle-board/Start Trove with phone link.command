#!/bin/bash
# Double-click to start Trove with a public link for phones.
# It starts the small server, opens a free Cloudflare link that works on any network (also mobile
# data, also on university Wi-Fi), shows that link in the board's QR code, and opens the house in Chrome.
# Wait for the big "OPEN THIS ON YOUR PHONE FIRST" box below, then try that link on your phone.
# Close this window to stop everything.
cd "$(dirname "$0")"
PORT=8080

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is missing. Install the LTS version from https://nodejs.org and double-click this again."
  read -r -p "Press Return to close."; exit 1
fi
if [ ! -x tools/cloudflared ] && ! command -v cloudflared >/dev/null 2>&1; then
  echo "cloudflared (the public link) is missing. See README.md, 'Getting phones connected'."
  echo "Starting without a public link: phones must be on the same Wi-Fi as this laptop."
  TUNNEL=
else
  TUNNEL=1
fi
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Something is already running on port $PORT (probably Trove in another window)."
  echo "Close that window first, then double-click this again."
  read -r -p "Press Return to close."; exit 1
fi

(sleep 2; open -a "Google Chrome" "http://localhost:$PORT/house.html" 2>/dev/null || open "http://localhost:$PORT/house.html") &
TUNNEL=$TUNNEL node server.js

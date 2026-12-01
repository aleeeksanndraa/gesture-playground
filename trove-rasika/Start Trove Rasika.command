#!/bin/bash
# Double-click to start Rasika's Trove house: runs the small local server and opens the house in Chrome.
# Needs Node.js (https://nodejs.org, the LTS download). Close this window to stop.
cd "$(dirname "$0")"
PORT=8095
(sleep 1.5; open -a "Google Chrome" "http://localhost:$PORT" 2>/dev/null || open "http://localhost:$PORT") &
node server.js

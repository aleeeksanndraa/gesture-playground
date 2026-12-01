# Trove, Rasika's version

My own copy of the Trove house, for changing the gestures, hand tracking and UI (buttons, hints,
labels, animations). The team's original in `../puzzle-board/` is untouched.

## Start it

1. Double-click **`Start Trove Rasika.command`** (the very first time: right-click → Open → Open).
2. Chrome opens **http://localhost:8095** by itself. If it doesn't, type that address in Chrome.
3. To stop: close the Terminal window that opened.

Or in Terminal, inside this folder: `node server.js`.

## Tweak it

- **`public/settings.js`**: colours, sizes, the phone question and gesture sensitivity. Save, then reload the page (Cmd+R).
- `public/house.html` (text and buttons), `public/css/house.css` (look), `public/js/house.js` (what gestures do),
  `public/js/gestures.js` (how a hand shape is recognised), `public/js/hands.js` (webcam tracking).

Keys: `X` adds 60 test pieces (only on screen), `B` back to the start screen, space steps in and out.

## Safe: local only

This copy cannot reach the team's shared online database:

- The online database address and key were removed from this folder (`public/js/api.js` only talks to the laptop).
- Photos from phones (QR code) and drawings are saved in `data/` on this laptop, which git ignores.
- The server tells the browser to refuse any connection to another website.

The hand-tracking engine and model are read, unchanged, from the shared `../vendor` and `../models`.

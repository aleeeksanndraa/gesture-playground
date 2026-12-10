# Trove: glass puzzle board

*Made of everyone's memories, kept lit by the next person.*

A big shared board, on a laptop, TV or projector, made of glass puzzle pieces. Visitors scan the QR
code on the board with their phone and get their own puzzle piece. They fill it with a photo, draw on
it, add stickers and send it. A second later it pops up big on the board and then settles into the
puzzle. The board can be turned and zoomed with hand gestures in front of the webcam.

HvA playground project. Hand tracking is shared from the repository root (`js/gestures.js`).

## Run it

You need [Node.js](https://nodejs.org) (the LTS download). Nothing to install with npm.

- **Mac:** double-click `Start Puzzle Board.command` (the first time: right-click → Open).
- **Anywhere:** in this folder run `node server.js`, then open http://localhost:8080 in Chrome.

The terminal shows two addresses: the board (`localhost`) and the one for phones, which is also in
the QR code. Press F on the board for fullscreen.

### Getting phones connected

The phone page opens in the browser, no app to install. There are two ways for phones to reach
the laptop:

1. **Same Wi-Fi (simplest, works offline).** Phones on the same network as the laptop can scan
   and send. University Wi-Fi (eduroam) usually blocks phones from reaching a laptop, so at HvA
   turn on your phone's or laptop's **hotspot** and put the laptop and visitors on that, or bring a
   small travel router.
2. **Public link (works on any network, also mobile data).** Double-click
   **`Start Trove with phone link.command`**. It starts the server, opens a free Cloudflare link and
   opens the house in Chrome. Wait for the box "OPEN THIS ON YOUR PHONE FIRST" in its window and open
   that link on your phone: if it loads, the QR code on the board (which now shows the same link) works.
   No account needed. The link changes every time you start.
   It needs `cloudflared` once: download `cloudflared-darwin-arm64.tgz` (Apple-chip Macs; `-amd64` for
   Intel) from https://github.com/cloudflare/cloudflared/releases/latest, unpack it, and put the
   `cloudflared` file in `puzzle-board/tools/` (git ignores that folder). `brew install cloudflared`
   works too. From a terminal: `TUNNEL=1 node server.js`.

The server prints which address it put in the QR code and whether phones can reach it. It never
uses a VPN or virtual adapter. If the laptop is not on Wi-Fi but shares its internet as its own
Wi-Fi network (Internet Sharing), phones must join that network. To force an address, set
`phoneAddress` (or `publicLink`) in `public/js/config.js`, or start with `PUBLIC_URL=https://… node server.js`.

### Where things are saved

Every piece is a JPEG in `data/pieces/`, listed in `data/pieces.json`. To start a fresh board,
stop the server and delete the `data` folder. To keep an old board, rename the folder.

## Online, without the laptop (GitHub Pages + Supabase)

The house and the phone page also run as plain static files on GitHub Pages, with the photos in a
free Supabase project instead of the laptop server:

- house: https://aleeeksanndraa.github.io/gesture-playground/piece-of-home/
- phone: https://aleeeksanndraa.github.io/gesture-playground/piece-of-home/phone.html (the QR code on the house)

Setup, once: create a Supabase project, run `supabase.sql` in its SQL Editor, and put the Project
URL and the publishable (anon) key in `public/js/config.js`. On github.io the pages then use
Supabase (`public/js/api.js`); with the Node server on the laptop nothing changes. New pieces reach
an open house within about 3 seconds. Anyone with the link can add a piece; nobody can change or
delete one from the page (do that in the Supabase dashboard).

## New: the house

Open http://localhost:8080/house for the light version: an almost-house made of small translucent
puzzle pieces that hovers above a glossy floor in a warm haze. Low down the puzzle is nearly
assembled; higher up pieces come loose, tilt away and drift around it, and the whole thing keeps
gently gathering itself. Every piece of home lights up one puzzle piece (the front wall fills first).
The light is iridescent, amber, coral, rose, violet and a little blue, and it shifts as you turn the
house. Step inside and the walls hold still: every photo sits sharp on its puzzle piece in the walls
around you, lit by a flickering, fire-like light.

**The glowing door:** the gap in the front wall holds a glass door (`public/js/door.js`) made of the same glass as the pieces, with a gentle light inside and a soft rainbow glare drifting across it (`doorInnerLight`, `doorGlare…`), with a fist icon in a pale-pink circle and "Make a fist & hold to open." on it. To go in: bring an open palm onto the door (the circle grows), then make a fist there and hold it for a second (a ring fills round the circle). A fist that arrives without the open palm first does nothing. The door works both ways: inside, the same door shows on the inner face and the same move steps you out. Its look, words and the hold time are the `door…` settings in `config.js`.

**Leaving an opened piece:** with a photo open, hold your palm open for a moment (`pieceLeaveSeconds`, 0.6 s) to come back out into the room. It only counts once your hand has been closed or relaxed on the opened piece, so the fist that opened it can't close it straight away.

**Right hand only (for now):** `trackHands: 'right'` in `config.js` ignores the left hand completely, so the two-hand moves in the table below (two fists, two hands together) are switched off. Set it to `'both'` to bring them back.

| | What it does |
| --- | --- |
| 🖐 hold up one open hand (start screen) | registers you as the player (your other hand joins when you raise it; `startHands: 2` in `config.js` asks for both hands again) and the loose pieces gather into the house. From then on only your hands are followed; people moving behind you are ignored. After 15 s without your hands (`playerReleaseSeconds` in `config.js`) the house goes back to the start for the next person, except while a piece is open (the piece screen with its QR code, or a photo), so there is time to scan the code and send a photo; the 15 s start again once it closes |
| 🖐 sweep an open hand (outside) | the pieces you pass blow away like in a wind and drift back into the house |
| 🖐 move your hand (outside) | the camera always faces the door; it leans a little up, down, left or right towards wherever your hands are, and back to the front when you drop them. A fist does nothing outside |
| 🖐 hold a hand on the ✕ (inside) | with a photo or a QR open, go back to the room; while drawing, finish (there is no round step-in / step-out button any more) |
| ✊✊ two fists, pull them apart (outside) | the camera moves up to the house as your fists separate; far enough apart and you go in. Open a hand halfway and it springs back. Only closed fists do this, not open palms |
| ✊✊ two fists, bring them together (inside) | the opposite: the camera backs off towards the door, then you step out. At a piece (its QR or photo open) the same move pulls the camera back from the piece and returns you to the room; open your hands halfway and it springs back. While drawing, it finishes the drawing |
| 🖐 open hand away from the middle (inside) | look around like a joystick with either hand: hold an open hand left of the middle and the camera keeps panning left (same for right, up and down), faster the further out it is; back to the middle and it stops. With both hands up, each pushes by its own distance from the middle and the pushes add up (same side: faster; opposite sides: they work against each other). Panning stops while a fist is closed, so the view holds still while you hold a piece |
| ✊ close your fist on a piece and hold it for a second (inside) | only pieces with a photo can be chosen (empty places are just glass); the piece under your hand lights up; close your fist on it and the glow fills up, then it opens. Two closed fists never open a piece (that is the step-out move). The camera zooms up to it while the rest of the house fades, and the photo opens (closing plays it all backwards) |
| ☝️ point the right index finger (drawing) | draw on the new piece; open hand to move without drawing |
| mouse | move to stir and lean the camera a little (outside), drag to look around (inside), scroll or double-click to step in, scroll inside to look up and down, click a piece with a photo to open it, drag to draw |
| `I` or space | step in / out (on the start screen: begin) |
| `Shift+Enter` | full screen on / off |
| `B` | back to the start screen / begin |
| `D` | debug view: the hand filter's active zone and every hand the camera sees (green = main hand, blue = second hand, red = ignored, with why). Only the user's two hands count: big enough (near the camera), inside the zone, the second one on the other side, similar size and close by; they stay locked on until out of sight for about 1 s. All thresholds are in `handFilter` in `config.js` |
| `X` / `Shift+X` | add 60 / 300 test pieces (only on screen) |

Font: Montserrat, in `public/type/` (SIL Open Font License).

Photos have a topic (people, animals, food, places, nature, things, moments) chosen on the phone. Outside,
thin threads in the topic's colour tie together pieces about the same thing; they glow brighter as the
house comes apart. New pieces fly in like falling stars. Online, run `supabase.sql` again (or just its
three `alter table` lines) to store topics, chosen places and drawings.

## On the board

The puzzle is not a flat sheet: it bulges towards you like part of a ball, and when you bring two open palms together it
curls all the way up into a sphere. Guide cards on the left of the screen light up for the
gesture you are making; the QR code sits on the right.

| | What it does |
| --- | --- |
| ✋ open hand | just a pointer; nothing moves, a hint under your hand says what to do |
| ✊ fist (grab) | you hold the puzzle like a ball: move your hand and it turns with it, 360° in any direction, no limits; open your hand to let go, grab again to keep turning |
| ✊✊ two fists | pull them apart or push them towards the camera to come closer, bring them together to go back; twist them like a steering wheel to turn the puzzle |
| ☝️ finger circles | draw circles in the air with your index finger and the puzzle swirls round like a whirlpool |
| 👐 two open palms | bring them together to roll the puzzle into a sphere, pull them apart to open the wall |
| drop your hands | everything stays exactly where you left it |
| mouse drag / scroll | turn / zoom (shift-drag to slide) |
| `L` or space | switch wall ↔ sphere |
| `F` | fullscreen |
| `R` | start over for the next person: everything goes back to the start screen, like a fresh page, without reloading (full screen stays on). Works from any screen, even with a piece open; nothing half-made is sent |
| `C` | show or hide the small camera preview |
| `D` | speed info (fps, pieces, draw calls, hand tracking) |
| `X` / `Shift+X` | add 60 / 500 test pieces (only on screen, not saved) |

A ring of small dots sits behind the puzzle (it becomes a shell of dots around the sphere). When a
new piece arrives, the dots next to it light up in the piece's colour.

The board never moves on its own: it stays where the last person left it. If you'd rather have it
drift slowly by itself when nobody is around (and switch between wall and sphere every 50
seconds), set `idleSeconds` in `public/js/config.js`, e.g. to 12.

The question, the idle times and more are in `public/js/config.js`.

## On the phone

1. **Upload a memory**: tap the pill on the empty glass piece and pick a photo (camera or library). It sits inside
   the glass; drag to move it, pinch to zoom.
2. **Draw** (optional): tap Draw and draw glowing lines on the piece with your finger; tap Draw again to move the photo.
   ↶ undoes the last line. 🗑 empties the piece (photo and drawing) and goes back to step 1.
3. **Send it to the house**: the photo, with your drawing, flies into the house. "Choose another memory" swaps the photo
   and keeps the drawing.

## How it works

```
phone (phone.html)  ── POST photo ──▶  server.js  ── live event ──▶  board (board.html)
                                         saves to data/
```

- `server.js`: plain Node, no packages. Serves the pages, saves pieces, sends every new piece to
  the board right away (Server-Sent Events), and makes the QR code.
- `public/js/puzzle.js`: the puzzle shapes. Pieces fill a square spiral from the middle, so the
  puzzle grows outwards. Each edge gets a tab that fits the neighbour.
- `public/js/board.js`: the board in three.js. The glass look (curved edge, the picture bending
  under it, shine and bright rim) is drawn by one shader. All pieces share a few big textures, so
  the whole board is ~10 draw calls even with 500+ pieces. With `pieceTexture: 256` a normal
  laptop holds about 1,500 pieces; set it to 128 for more.
- `public/js/hands.js`: webcam + MediaPipe hand tracking. It uses the model, library and gesture
  code from the Doodle Away folder above (`../models`, `../vendor`, `../js/gestures.js`), so keep
  this folder inside the repo.
- `public/js/phone.js`: the phone editor. `public/js/dots.js`: the dotted ring.

Everything (three.js, MediaPipe, the model, the QR code maker) is in the repo, so the board also
runs without internet.

### Later, if you want it online

For an online version (people adding pieces from home, a weekly archive), the server can be swapped
for a hosted database like Supabase: the phone uploads the JPEG to its storage and the board
listens for new rows. The pages wouldn't change much; only the `fetch('/api/…')` calls and the
`EventSource` in `board.js` would.

## Brand

The product is called **Trove** (it used to be Piece of Home, and the house was called stories).
The glass wordmark is `public/img/trove-wordmark.webp`, cut from the brand export. Type is
Instrument Serif (headlines, the count, the tagline, in italic) and Google Sans (everything else),
both self-hosted in `public/type/`. Live links: `/trove/` and `/trove/phone.html`; the old
`/piece-of-home/` links keep working, so printed QR codes stay valid.

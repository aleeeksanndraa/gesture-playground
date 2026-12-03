// ─────────────────────────────────────────────────────────────────────────────
//  Rasika's Trove house: settings
//  Change a value, save this file, then reload the page in the browser (Cmd+R).
//  Keep the quotes '…' around text and colours, and the comma at the end of each line.
//  Colours can be written as #rrggbb, or rgba(red, green, blue, see-through 0–1).
// ─────────────────────────────────────────────────────────────────────────────
export const SETTINGS = {

  // ── Words ──────────────────────────────────────────────────────────────────
  // The old question at the top of the phone page (not shown any more: the phone page follows the new Figma, see below).
  question: 'What makes you feel at home?',
  // The title on the start screen.
  landingTitle: 'What feels like home to you?',
  // The small label under the number in the top right corner.
  counterLabel: 'Stories added',

  // ── The phone page (after scanning the QR code; its layout comes from the Figma frame 333-1545) ──
  phoneLine: 'Choose an image that reminds you of home.',   // the line under the wordmark
  phoneChooseButton: 'choose your photo',                   // the glass pill
  phoneChosenLine: 'Drag the photo to choose what shows.',  // the line once a photo is in the piece
  phoneSendButton: 'send to the house',                     // the pill once a photo is in the piece
  phoneSentLine: 'Your piece is flying to the house. Look up at the screen.',   // the line after sending

  // ── The start screen (its layout comes from the Figma frame "Stories_Project" 333-1513) ──
  landingHint: 'hold up both hands to begin',   // the small line under the circle
  // how big the title, the hands circle and the small line are, compared with the Figma: 1 = the Figma size,
  // 0.6 = 40 % smaller (now), 0.8 = 20 % smaller. The title and circle stay in place; the small line stays snug under the circle.
  landingSize: 0.6,
  beginHandsTime: 1.5,   // seconds both open hands must be held up while the ring fills; then the house starts
  beginHandsLeave: 0.3,  // seconds the hands may drop out of view before the ring starts slipping back
  // true = the floating pieces on the start screen stay calm: no edges flaring up as they tumble, no sparkle
  // trails. They keep their resting glass look and slow floating; touching them still makes them glow.
  // false = the old live light on the start screen comes back, to compare.
  calmLanding: true,

  // ── Colours (buttons, labels and panels on the house page) ─────────────────
  colours: {
    text: '#fbe9ee',                              // main text and icons
    textSoft: 'rgba(251, 233, 238, 0.62)',        // secondary text (hints)
    textFaint: 'rgba(251, 233, 238, 0.38)',       // smallest labels
    glass: 'rgba(40, 16, 28, 0.32)',              // see-through panels behind text
    line: 'rgba(255, 200, 225, 0.16)',            // thin outlines of panels and buttons
    // the shimmering colour on rings and highlights (a gradient from left to right)
    shimmer: 'linear-gradient(110deg, #ff9a62, #ff5c9a 40%, #a77bff 75%, #6f9bff)',
    pageBackground: '#160a10',                    // behind everything (seen while loading)
  },

  // ── Sizes ──────────────────────────────────────────────────────────────────
  sizes: {
    // space between the screen edge and the logo, counter, QR code etc.
    // vmin = percent of the shorter side of the screen
    edgeSpace: '2.6vmin',
  },

  // ── Glass pieces: calm until touched ───────────────────────────────────────
  // true = calm: no random light (no sliding glint, no flame or fire flicker, no flash when a piece
  // lands or while it falls in). Pieces only light up where your hand or the mouse touches them.
  // false = the original random light effects come back, to compare.
  calmGlass: true,

  // ── Inside the house ────────────────────────────────────────────────────────
  // true = the light inside is steady: the same every time you step in, and it doesn't change when
  // you turn or move (no drifting colours, no shimmer, no flicker). false = the old moving light.
  // (it also fades out the big glow around the house, which from inside hung over your head and made
  // looking up a lighter pink than looking ahead)
  calmInside: true,
  insideBrightness: 0.8,   // how bright it is inside (1 = as before, 0.8 = a little dimmer, 0.6 = much dimmer)

  // ── How the pieces of the house sit together ───────────────────────────────
  // The space between neighbouring pieces, as a part of a piece's width. 0 = joined edge to edge (the
  // tabs slide into the notches); 0.055 = the old small gaps. Outside, the house still opens up a little.
  pieceGap: 0,

  // ── Touch glow: pieces light up where your hand (or the mouse) touches them ─
  touchGlow: 1,          // how strongly a touched piece glows (1 = normal, 0 = off, 1.5 = brighter)
  touchFadeIn: 0.15,     // seconds a piece takes to light up when your hand reaches it
  touchFadeOut: 0.8,     // seconds it takes to fade out after your hand leaves: longer = a longer glowing trail
  touchMaxPieces: 12,    // the most pieces that can glow at the same time (the oldest fade away first)

  // ── Choosing by holding an open palm (or resting the mouse) on a round item ─
  holdTime: 1.2,         // seconds the glowing ring takes to go once round; then the item is chosen
  holdGrace: 0.15,       // seconds before the ring starts, so just passing over an item does nothing
  holdLeave: 0.25,       // seconds your hand may slip off an item before the ring is cancelled
  holdHitPadding: 20,    // pixels around an item that still count as "on it" (forgiving for a shaky hand)
  holdRingGap: 10,       // how far the ring sits outside its item, in pixels
  undoRepeat: 0.6,       // holding on Undo keeps undoing, once every this many seconds

  // ── The edit-piece menu (click an empty place inside the house) ─
  // Its layout, sizes and look come from the Figma design "Stories_Project", frame 309-1424 (1331 × 800),
  // scaled evenly to fit the screen. To change the layout, change it in Figma and ask for an update.
  // There is no close button: press Esc to close it without sending anything.
  editTitle: 'What feels like home to you?',   // the title at the top
  editSubtitle: 'Scan the QR to add memories from your phone\nor draw anything you feel like.',   // the lines under it (\n starts a new line)
  editQrLight: true,     // true = a light QR code on the glass (as in Figma). If a phone can't read it, set false
                         // for the usual dark code on a white square.
  zoomIdleClose: 180,    // seconds with nobody there before the menu closes by itself (nothing is sent); 0 = never
  // The gradient brush: choose Draw (the squiggle button under the QR box) first, then drag on the piece.
  brushColours: ['#ff9a62', '#ff5c9a', '#a77bff', '#6f9bff'],   // the colours the line flows through, in order (from the Figma brush)
  brushColourLength: 0.6, // how long a line is before it has flowed through all the colours (1 = the width of the piece)
  brushWidth: 20,        // how thick the line is, in screen pixels (the soft glow spreads a little wider)
  brushGlow: 1,          // how much the line glows (1 = normal, 0.5 = softer, 1.5 = stronger, 0 = no halo)
  // Drawing with your hand: choose "Draw" (the cursor becomes a small dot at your fingertips), then pinch your
  // thumb and index finger together on the piece, move the pinched hand to draw, and open your fingers to stop. (How long to hold an open palm to
  // choose a button is `holdTime`, above.)
  drawPinchDelay: 0.1,   // seconds a pinch must be held before the line starts (stops a quick flicker drawing a dot)
  drawSmoothing: 10,     // how smooth and steady the line is, from 0 (follows every wobble) to 10 (very smooth).
                         // At 10 small shakes never reach the line; the line trails your fingers by a few pixels.
  drawReleaseDelay: 0.25, // seconds the fingers must stay open before the line stops (so a flicker doesn't break it)
  drawJumpLimit: 90,     // pixels: a sudden jump bigger than this in a single camera frame is ignored (a mis-read hand)
  drawHandLost: 0.4,     // if the camera loses your hand for longer than this many seconds, the line stops

  // ── Sound (made live in the browser, no audio files) ───────────────────────
  // It starts after your first click or key press (browsers don't allow sound before that). M mutes it.
  soundVolume: 0.7,      // overall volume of all the sound (0 = silent, 1 = full)
  soundBackground: 0.5,  // how loud the soft background piano is (0 = off, 1 = full)
  soundKey: 'C',         // the key the music is in: C, C#, D, D#, E, F, F#, G, G#, A, A# or B
  soundTempo: 64,        // how slow the piano is, in beats per minute (50 = slower and more spacious, 80 = livelier)
  soundFadeIn: 4,        // seconds the music takes to fade in after your first click or key press
  soundStartMuted: true,  // true = start silent until you press M. Once you've pressed M, this computer remembers your choice.
  // The glass clinks: every piece has its own soft glass clink (its own note and kind of glass: a small glass
  // tink, a wine-glass rim, two glass beads or a glass bowl), played when your hand (or the mouse) reaches it.
  chimeVolume: 0.15,     // how loud the glass clinks are (0 = off, 1 = full); a little quieter inside
  chimeChance: 1,        // how many touches make a sound (1 = every piece you touch, 0.5 = about half)
  chimeSoftness: 5000,   // how soft they sound: lower = softer and duller (3500), higher = brighter and crisper (7000)
  chimeRing: 0.35,       // how long they ring, in seconds (the wine glass and the bowl ring about twice as long)
  chimeScale: [0, 2, 4, 5, 7, 9, 11], // the notes they use, in steps above the key's note: the C major scale (with soundKey 'C')
  chimeLowest: 'G5',     // the lowest note (the bowl sounds an octave lower)
  chimeHighest: 'D7',    // the highest note (keep it below about 'E7' so it never gets piercing)
  chimeMaxAtOnce: 6,     // the most glass sounds ringing at the same time
  chimeGap: 0.08,        // the smallest gap between two clinks, in seconds (bigger = fewer in a quick sweep)

  // ── Moving around: pinch, drag, open ───────────────────────────────────────
  turnSpeed: 1,          // how fast the view turns when you drag a pinch (1 = the same as dragging the mouse)
  grabDelay: 0.1,        // seconds a pinch must be held steady before it grabs (stops tiny flickers counting)
  glideTime: 0.4,        // how long the view keeps gliding after you let go, in seconds (also for the mouse)
  // How far you can tilt, in degrees (also for the mouse and the scroll wheel).
  outsideTiltUp: 52,     // outside: looking down onto the house from above, at most this much
  outsideTiltDown: 3,    // outside: looking up at the house from below, at most this much
  insideLookUp: 63,      // inside: looking up towards the roof, at most this much
  insideLookDown: 49,    // inside: looking down towards the floor, at most this much

  // ── Hands ──────────────────────────────────────────────────────────────────
  // false = no webcam, only mouse and keyboard.
  gestures: true,

  // Which hand the camera follows: 'right' or 'left'. The other hand is ignored completely
  // (no cursor, no gestures, no dots drawn for it).
  trackedHand: 'right',
  // Set to true if the camera follows the wrong hand (some cameras swap left and right).
  // Check it: press D on the house, hold up one hand, and read "seeing: right hand" at the top.
  swapHandedness: false,
  // Two people both holding up a right hand: stay with the hand already followed, and only
  // switch to the other one after the first has been gone this many seconds.
  switchHandAfter: 0.5,


  // How sure the camera must be before it believes it sees a hand (0 to 1).
  // Lower = finds hands more easily, but may see "hands" that aren't there.
  handTracking: {
    findHand: 0.5,      // to notice a new hand
    keepHand: 0.4,      // to keep believing the hand is still there
    followHand: 0.4,    // to keep following its movement
  },

  // How gestures are recognised.
  gestureSensitivity: {
    // Pinch: how close thumb and index finger must be, compared to the size of the hand.
    // Bigger number = easier to pinch (but a loose fist may count as a pinch).
    pinchStart: 0.28,   // to start a pinch
    pinchRelease: 0.45, // fingers must open this far before the pinch lets go
    // Cursor smoothing. Lower "steadiness" = smoother but laggier cursor; higher = snappier but shakier.
    steadiness: 1.4,
    // How quickly the cursor catches up when the hand moves fast. Higher = less lag on fast moves.
    catchUp: 6,
    // When the cursor switches between your palm and your pointing fingertip (when you start or
    // stop drawing), it glides to the new spot over this many seconds instead of jumping.
    cursorGlide: 0.3,
  },
};

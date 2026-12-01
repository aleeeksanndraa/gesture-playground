// ─────────────────────────────────────────────────────────────────────────────
//  Rasika's Trove house: settings
//  Change a value, save this file, then reload the page in the browser (Cmd+R).
//  Keep the quotes '…' around text and colours, and the comma at the end of each line.
//  Colours can be written as #rrggbb, or rgba(red, green, blue, see-through 0–1).
// ─────────────────────────────────────────────────────────────────────────────
export const SETTINGS = {

  // ── Words ──────────────────────────────────────────────────────────────────
  // The question at the top of the phone page.
  question: 'What makes you feel at home?',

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

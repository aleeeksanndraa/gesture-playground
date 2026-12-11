// Settings for the board and the phone page. Change and reload.
export const CONFIG = {
  // ── Speed ──
  maxRenderPixels: 3,           // the most pixels (in millions) the 3D house is drawn with. A normal laptop stays as sharp as now;
                                // 4K and very large screens are capped here so they don't run slowly. Higher = sharper but slower (4 = 4K-ish, 2 = faster)
  edgeSmoothing: 'fast',        // how the edges of the glass are smoothed: 'fast' = one cheap step at the end (now; looks the same, about
                                // half the graphics work on big screens), 'best' = the old multisampling (slightly finer, much slower)
  // ── Screen ──
  hideCursorInFullscreen: true, // true = the mouse pointer is hidden while the house is in full screen; false = always shown
  // The question on the board (the phone page has its own words, below).
  question: 'What makes you feel at home?',
  hint: 'Scan to add your piece',

  // ── The start screen (its layout comes from the Figma frame "Stories_Project" 333-1513) ──
  landingTitle: 'What feels like home to you?',   // the big question at the top
  landingHint: 'hold up one hand to start',       // the small line under the circle (shown exactly as written, lowercase)
  // the round button with the open hand in it (its look is the shared handIcon style below)
  landingCircleColour: 'rgba(214, 120, 165, 0.42)',   // the glass's tint here: milky pink like the pieces (the last number = how strong)

  // ── Every hand icon and its glass circle (start screen and door) share this one look: bold white outline hands with
  // rounded ends (the reference icon set) inside a circle of the same milky, shimmering glass as the house pieces. ──
  handIcon: {
    size: 0.5,           // how big the hand is inside its circle, as a share of the circle's width
    colour: '#ffffff',   // the colour of the hand's lines
    lineWidth: 2,        // how thick the lines are, in screen pixels: the same for every hand icon (1.5 = finer, 2 = now, 3 = heavy)
    halo: 0.7,           // the soft dark-rose edge round the lines that keeps them readable on the glass: 0 = none, 0.8 = strong
    opacity: 1,          // 1 = fully solid lines
    backing: 0.32,       // a soft deeper-rose glow in the middle of the glass, behind the hand, so the white lines stand out: 0 = none, 0.5 = strong
    iridescence: 0.22,   // the soft rainbow shimmer in the glass, like the pieces: 0 = none, 0.4 = strong
    rim: 'rgba(255, 255, 255, 0.8)',   // the thin bright edge of the glass circle
    rimWidth: 1.5,       // how thick that edge is, in pixels
    blur: 8,             // how much the glass frosts what's behind it, in pixels (0 = perfectly clear)
    shine: 0.5,          // the gloss on the upper left of the glass: 0 = none, 1 = strong
    shadow: 0.2,         // the soft pink shadow under the circle: 0 = none, 0.4 = strong
  },
  // how big the question, the hand circle and the small line are, compared with the Figma: 1 = the Figma size,
  // 0.6 = 40 % smaller (now), 0.8 = 20 % smaller. The question and circle stay in place; the small line stays under the circle.
  landingSize: 0.6,
  counterLabel: 'Stories shared',   // the small label under the number in the top right corner (written as it shows)
  // true = the floating pieces on the start screen stay calm: nothing lights up or flickers by itself (no edges flaring
  // as they tumble, no sliding glint, no flicker or shimmer, no flash, no falling-star sparkle trails). They keep their
  // resting glass look and slow floating; touching them still makes them glow. false = the old live light, to compare.
  calmLanding: true,

  // ── The glowing door (fills the gap in the front wall; js/door.js) ──
  doorGlow: 1,                  // how bright the door is: 1 = as designed, 0.7 = dimmer, 1.3 = brighter
  doorCoreColour: '#fff6f8',    // the colour in the middle of the door (near-white)
  doorEdgeColour: '#ffb0cc',    // the colour it fades to at its edges (soft pink); also the colour of the bloom around it
  doorSheen: 0.35,              // the faint rainbow sheen on the glass: 0 = none, 0.35 = faint (now), 1 = strong
  doorBloomSize: 1,             // how far the soft light around the door spreads: 1 = as designed, 1.5 = wider
  doorBloomStrength: 0.3,       // how strong that soft light is: 0 = none, 0.3 = soft (now), 0.6 = strong
  doorBreathSeconds: 4.5,       // one slow breath (bright, dim, bright) takes this many seconds
  doorBreathAmount: 0.12,       // how much the brightness swells with each breath: 0 = steady, 0.12 = gentle (now), 0.3 = clear pulse
  doorHoverGlow: 0.25,          // how much brighter the door gets while the mouse or a hand is over it: 0 = no change, 0.25 = clear (now), 0.5 = strong
  doorHoverBloom: 1,            // how much the soft light around it swells then: 0 = no change, 1 = doubles (now), 2 = triples
  doorHoverFadeSeconds: 0.25,   // how quickly that glow fades in and out (seconds)
  doorIconHeight: 0.36,         // where the circle with the fist sits, from the top of the door: 0.36 = a little above the middle
  doorIconCircle: 0.3,          // the circle's size (its radius as a share of the door's width)
  doorCircleColour: 'rgba(194, 74, 131, 0.85)',   // the glass circle's tint on the door: deeper rose so the white fist shows on the bright door
  doorText: 'Make a fist &\nhold to open.',      // the words under the circle (\n starts a new line)
  doorTextColour: '#e0619e',    // the colour of the words (pink)
  doorTextSize: 0.095,          // how big the words are (as a share of the door's width)
  // the circle and words fade out as the door turns away from you: 1 = facing you straight on, 0 = side-on.
  // Fully shown above doorLabelFadeTo, gone below doorLabelFadeFrom. Inside the house they are always hidden.
  doorLabelFadeFrom: 0.35,
  doorLabelFadeTo: 0.75,
  // opening it: bring an open palm onto the door, then make a fist there and hold it
  doorHoldSeconds: 1,           // how long the fist has to be held (a ring fills round the circle meanwhile)
  doorHitPadding: 40,           // pixels around the door that still count as "on the door" (forgiving for a shaky hand)
  doorLeaveSeconds: 0.4,        // seconds your hand may slip off the door before it forgets the open palm
  doorKeepHoldOffDoor: true,    // true = once your fist hold has started, it keeps counting even if your hand drifts off the door
                                // (it only stops if you open your hand); false = the fist must stay on the door the whole time
  // the door works both ways: inside the house the same move (open palm, then a held fist) steps you out.
  // an opened piece (a photo): hold your palm open for this many seconds to come back out of it into the room.
  // It only counts once your hand has been closed or relaxed on the opened piece, so it can't close the moment it opens.
  pieceLeaveSeconds: 0.6,

  // ── Inside the house ──
  // How much space is left between the pieces once you are inside, as a share of one piece.
  // 0 = they touch edge to edge and every tab sits in its neighbour's notch. 0.055 = the old gap.
  // Outside the house the pieces keep their usual gap and their slow movement.
  insidePieceGap: 0,

  // ── The phone link (the address inside the QR code) ──
  // Leave both empty and the server finds the laptop's address by itself (it prints which one, and
  // whether phones can reach it). Restart the server after changing these.
  // phoneAddress: force the address, e.g. 'http://172.20.10.4:8080' when the laptop is on your phone's hotspot.
  phoneAddress: '',
  // publicLink: a public https address you already have (the phone-link start file makes one for you instead).
  publicLink: '',

  // ── The phone page (after scanning the QR code) ──
  phoneHeading: 'What feels like home to you?',             // the serif heading under the wordmark (on every moment, on two lines)
  phoneLine: 'Choose a memory that reminds you of home.',  // the small line under the heading
  phoneChooseButton: 'Upload a memory',                     // the glass pill on the empty piece that opens the photos
  phoneChosenLine: 'Choose a memory that reminds you of home.',   // the small line once a photo is in the piece
  phoneDrawButton: 'Draw',                                  // the pill that turns drawing on the piece on and off
  phoneAnotherButton: 'Choose another memory',              // the first wide pill once a photo is in the piece
  phoneSendButton: 'Send it to the house',                  // the second wide pill once a photo is in the piece
  phoneSentLine: 'Your piece is flying to the house. Look up at the screen.',   // the small line after sending
  phoneAgainButton: 'Add another memory',                   // the pill on the piece after sending, to start again

  // Start view: 'wall' (the puzzle) or 'sphere' (floating 3D gallery).
  startLayout: 'wall',
  // 0 = the board stays exactly where people left it. Set e.g. 12 to let it drift slowly by
  // itself after 12 s with nobody around, and switch wall/sphere every `autoSwitchSeconds`.
  idleSeconds: 0,
  autoSwitchSeconds: 50,

  // How strongly the floor reflects the house: 1 = a full mirror image, 0 = no reflection. Kept faint (0.3) so the
  // reflection doesn't look like a second house under the floor.
  floorReflection: 0.3,
  floorReflectionInside: 0.04,  // the same inside the house, on its puzzle floor: almost none
  // How bright the warm light on the floor under the house is (its rays and glow): 1 = the old brightness, 0.8 = 20 % dimmer.
  floorLight: 0.8,

  // Seconds a newly sent piece is shown big in the middle before it flies into the puzzle.
  showNewSeconds: 3,

  // Hand gestures (needs a webcam). Turn off to use only mouse and keyboard.
  gestures: true,
  // The house is played by one person at a time: they hold up one open hand to register, and
  // only their hands count from then on (their other hand joins when they raise it).
  // startHands: how many open hands it takes to start. 1 = one hand (now), 2 = both hands (the old way).
  // If you set 2, also change landingHint above to say so. Only works with trackHands: 'both'.
  startHands: 1,
  // trackHands: which of the visitor's hands the camera follows.
  // 'right' = only the right hand (now): the left hand is ignored completely, so every two-hand move is off.
  // 'both'  = both hands, as before (two fists to step in and out, two-hand camera moves).
  trackHands: 'right',
  // After this many seconds without seeing those hands the
  // house goes back to the start screen for the next person. Not while a piece is open (the piece screen
  // with its QR code, or a photo): there is time to scan and send a photo; the count starts once it closes.
  playerReleaseSeconds: 15,

  // Which hands in the camera count (people in the background are ignored). Press D to see the
  // active zone and every hand: green = main hand, blue = second hand, red = ignored (with why).
  // Sizes are the hand's palm size (wrist to middle-finger base, measured in 3D so it stays the same
  // when the hand tilts or turns) as a part of the camera picture's height: about 0.1 for a hand
  // 1 m from the camera, 0.05 at 2 m, 0.035 at 3 m.
  // Inside the house either open hand moves the camera; with both hands up the pointer (to open a piece)
  // prefers the right one. MediaPipe names hands as if the camera picture were mirrored; ours isn't, so its
  // "Right" is your left hand. If left and right come out swapped on your camera (check with D), set this to true.
  cameraMirrored: true,   // true on our camera: with false, left and right came out swapped

  handFilter: {
    numHands: 4,             // how many hands MediaPipe looks for (more than one person has, so passers-by can't crowd out the player)
    minHandSize: 0.05,       // smaller hands are too far away: ignored
    zone: { left: 0.15, right: 0.85, top: 0.02, bottom: 0.98 },   // the active zone, as you see the camera on screen (0..1); hands outside it are ignored
    secondSizeRatio: 0.65,   // the second hand must be at least this size compared with the main hand (and at most 1 / this)
    secondMaxDistance: 10,   // ... and at most this many hand sizes away from it (a hand size is about 9 cm). It must also be the other hand (left vs right).
    secondLockedMaxDistance: 20,   // once the second hand is locked on it may move this far from the main one (about an arm span), e.g. pulling two fists apart
    lockReleaseMs: 1000,     // the chosen hands are followed from frame to frame; out of sight this long and the lock lets go
    lockMaxJump: 2.5,        // a hand that comes back may have moved this many hand sizes and still be the same hand
    lockSizeRatio: 0.6,      // ... and be at least this size compared with before (and at most 1 / this)
    lockedMinSizeRatio: 0.6, // a hand already locked on is only dropped below this part of minHandSize (it may look smaller as you reach out)
    lockedZoneMargin: 0.08,  // ... and may go this far outside the active zone
  },

  // Texture size of one piece on the board (px). Lower = more pieces fit in GPU memory.
  // 256 is good for about 1,500 pieces on a normal laptop; 128 for many thousands.
  pieceTexture: 256,

  // The edit-piece menu: click an empty place inside the house (or hold an open hand on it).
  // Choosing in the menu: hold an open palm (or rest the mouse) on a round item; a click chooses at once.
  holdTime: 1.2,         // seconds the glowing ring takes to go once round; then the item is chosen
  holdGrace: 0.15,       // seconds before the ring starts, so just passing over an item does nothing
  holdLeave: 0.25,       // seconds your hand may slip off an item before the ring is cancelled
  holdHitPadding: 20,    // pixels around an item that still count as "on it" (forgiving for a shaky hand)
  holdRingGap: 10,       // how far the ring sits outside its item, in pixels
  holdRingClearance: 24, // the smallest space between two neighbouring rings, in pixels
  undoRepeat: 0.6,       // holding on Undo keeps undoing, once every this many seconds
  // Sizes and spaces in the menu.
  zoomItemSize: 90,      // how big the round items are, in pixels (at least 90)
  zoomDoneSize: 106,     // Done is a little bigger than the other items
  zoomPiecePadding: 40,  // free space around the big piece: to the boxes, to Trash and Done, to the top
  zoomBoxPadding: 14,    // space between a ring and the edge of its box
  zoomCameraSize: 128,   // the live camera circle, in pixels
  zoomIdleClose: 180,    // seconds with nobody there before the menu closes by itself (nothing is sent); 0 = never
  // The glow colours to draw with (the first one is chosen when the menu opens).
  drawColours: [
    { name: 'Pink', colour: '#ff4fa8' },
    { name: 'Orange', colour: '#ff8a3c' },
    { name: 'Violet', colour: '#a96bff' },
  ],
  brushSize: 1,          // how thick the strokes are (1 = normal, 1.5 = thicker)
  glowStrength: 1,       // how much the strokes glow (1 = normal, 0.5 = softer, 1.5 = stronger)

  // ── Sound (made live in the browser, no audio files; from Rasika's copy) ──────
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
  chimeOutside: 1.2,     // outside the house (hovering over the pieces) the clinks are this much louder: 1.2 = 20 % louder
  chimeChance: 1,        // how many touches make a sound (1 = every piece you touch, 0.5 = about half)
  chimeSoftness: 5000,   // how soft they sound: lower = softer and duller (3500), higher = brighter and crisper (7000)
  chimeRing: 0.35,       // how long they ring, in seconds (the wine glass and the bowl ring about twice as long)
  chimeScale: [0, 2, 4, 5, 7, 9, 11], // the notes they use, in steps above the key's note: the C major scale (with soundKey 'C')
  chimeLowest: 'G5',     // the lowest note (the bowl sounds an octave lower)
  chimeHighest: 'D7',    // the highest note (keep it below about 'E7' so it never gets piercing)
  chimeMaxAtOnce: 6,     // the most glass sounds ringing at the same time
  chimeGap: 0.08,        // the smallest gap between two clinks, in seconds (bigger = fewer in a quick sweep)

  // Online without the laptop server (GitHub Pages + a free Supabase project, see supabase.sql).
  // Leave empty to use the Node server. The anon key is public by design; never put the
  // service_role key here.
  // Start the house empty: only pieces sent after this moment are shown. Older photos are NOT deleted, they
  // stay in Supabase; set this to '' to bring them all back.
  showPiecesSince: '2026-12-04T12:22:00Z',
  supabaseUrl: 'https://womszzwdplrckbzotvkl.supabase.co',
  supabaseAnonKey: 'sb_publishable_HrheXia4L5hAMunIAmOGHw_e2Uvy5AN',
};

// Settings for the board and the phone page. Change and reload.
export const CONFIG = {
  // The question on the board and on the phone. Change it every week if you like.
  question: 'What makes you feel at home?',
  hint: 'Scan to add your piece',

  // Start view: 'wall' (the puzzle) or 'sphere' (floating 3D gallery).
  startLayout: 'wall',
  // 0 = the board stays exactly where people left it. Set e.g. 12 to let it drift slowly by
  // itself after 12 s with nobody around, and switch wall/sphere every `autoSwitchSeconds`.
  idleSeconds: 0,
  autoSwitchSeconds: 50,

  // Seconds a newly sent piece is shown big in the middle before it flies into the puzzle.
  showNewSeconds: 3,

  // Hand gestures (needs a webcam). Turn off to use only mouse and keyboard.
  gestures: true,
  // The house is played by one person at a time: they hold up both open hands to register, and
  // only their hands count from then on. After this many seconds without seeing those hands the
  // house goes back to the start screen for the next person.
  playerReleaseSeconds: 15,

  // Which hands in the camera count (people in the background are ignored). Press D to see the
  // active zone and every hand: green = main hand, blue = second hand, red = ignored (with why).
  // Sizes are the hand's palm size (wrist to middle-finger base, measured in 3D so it stays the same
  // when the hand tilts or turns) as a part of the camera picture's height: about 0.1 for a hand
  // 1 m from the camera, 0.05 at 2 m, 0.035 at 3 m.
  // Inside the house only the LEFT hand moves the camera (the right hand points and opens pieces).
  // MediaPipe names hands as if the camera picture were mirrored; ours isn't, so its "Right" is your left
  // hand. If left and right come out swapped on your camera (check with D), set this to true.
  cameraMirrored: false,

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

  // Online without the laptop server (GitHub Pages + a free Supabase project, see supabase.sql).
  // Leave empty to use the Node server. The anon key is public by design; never put the
  // service_role key here.
  supabaseUrl: 'https://womszzwdplrckbzotvkl.supabase.co',
  supabaseAnonKey: 'sb_publishable_HrheXia4L5hAMunIAmOGHw_e2Uvy5AN',
};

# Old gestures (archived, not loaded)

Copies of the page files as they were at the commit "checkpoint before gesture reset" (f9768a3),
before every hand gesture and every gesture hint was removed. The page never loads anything from
this folder, so none of it runs or shows. Copy pieces back from here when rebuilding a gesture.

- house.html: the gesture bar (Stir, Turn, Step in, Choose, Look around, Draw, Step out), the
  "Outside view" label, the pick ring, the "Please use your right hand" message, the begin text
- house.js: onHands (all hand gestures), the Enter/Exit buttons, the gesture bar code, the pick
  ring (pickTick, placePick), hold-to-begin (dwellBegin), the hand hints next to the cursor
- house.css: styles for the gesture bar, the hand hint pill and the pick ring
- settings.js: the old gesture-bar and wrong-hand settings
- hands.js, gestures.js, onehand.js: unchanged copies (these are still used by the page)

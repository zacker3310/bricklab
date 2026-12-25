# cad-11: an edit costs what it changed

Slice 1, second step. cad-10 makes the scene's cost follow what changed. This does the same for the document.

Measured on 0.12.0's model in plain Node with the cap lifted (`.buildloop/STATE.md`, Measurements): one single-piece
edit takes 0.7 ms at 2,000 pieces and 3 to 6 ms at 10,000 to 20,000, so the edit itself is not what stops the cap from
rising. Three things around it are:

- **History copies the whole build on every edit.** `snapshot()` clones every piece and undo keeps 80 snapshots: 81
  copies of the build. At 10,000 pieces that is about 60 MB of pieces as text, more as objects.
- **Every edit serialises the build four times** to find out whether anything changed.
- **With gravity on, every edit walks the support of the whole build**, including edits that cannot make anything
  fall: 9 ms at 2,000 pieces, 53 ms at 10,000, 258 ms at 20,000.

All three come from the same habit: pieces are edited in place, so nothing can be shared or compared cheaply. This step
makes a piece a value. Once it is in the document its object never changes; an edit puts a new object in its place.
History then shares every piece an edit did not touch, "did anything change" is a walk that compares references, and
the model knows exactly which pieces an edit added, removed or moved.

Not in this step: the checks that run after an edit, Steps, picking, the scene, the cap. The file format, every result
and every message stay exactly as they are.

# cad-19 spec

Read `.buildloop/design/slice-2-interface.md` (the design), then `slice-2-interface-attack.md`, then
`slice-2-rulings.md`. Where they disagree the rulings win, then the attack. This file says what the step is held to; the
design says how it looks and behaves.

1. The rules of 2.9: a version when the first change of a sitting is made, every ten minutes of work, by hand with an
   optional name, before a restore (unless a version has that state already: see the review), and before another tab's copy would be overwritten. The newest 20 without a name
   are kept, and the one from the start of the sitting stays outside the 20 (finding 17). Named ones stay.
2. `Save a version` writes the plate first and is refused, with a reason, if that is refused (finding 16).
3. Looking at the versions of a build does not open it (finding 18). A version shows its name, its time, its pieces and
   why it was kept. No pictures (ruling 7).
4. Restoring puts the version on the plate as one undo step, keeps what was there as a version first, and changes
   nothing if either write is refused. "Open as a copy" makes a new build.
5. Two visible tabs on one build: whichever writes second keeps the other's copy as a version, and the builder is told
   where it is. Nothing is overwritten without a copy.
6. WebMCP: save and restore a version, list them, with dry run.
7. Commands: Save a version, Versions.

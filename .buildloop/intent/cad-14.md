# cad-14: the build check off the main thread

Slice 1. Half a second after every change the studio checks the whole build (`diagnose` in `dist/src/check.js`) on the
main thread, which also draws every frame. Measured in plain Node on 0.12.0: 13 ms at 2,000 pieces, 41 ms at 5,000 and
201 ms at 10,000. That is a dropped frame at today's cap and a visible stall at any higher one, in the middle of
whatever the person did next.

This step runs that check in a worker, so the frame loop never waits for it, and changes nothing about what is found.
The Check and Parts buttons, and the check at startup, keep answering at once as they do today.

Decided against: an incremental check. It would have to keep columns, support, the connection graph and components
up to date across every kind of edit, undo and import, and every finding would need a proof that it equals the whole
pass. A worker gets the stall off the frame loop with the function that is already tested.

Not in this step: any change to `check.js` or to a finding, a "Checking" state for the Check dialog, the cap.

# VERIFY cad-22

## The review

A fresh reviewer undid all 13 fixes one at a time, and a test failed each time. It proved three faults: letting go of a held
button opened a wheel that a key had closed; a tap near the gizmo was still lost when the finger moved one pixel; on an upright
phone the longer message put Undo on top of Home. All three are mended, each with a test. So are four tests that could not
fail and two that reached into the page. The mending brought one regression, a finger that goes out and back within one frame,
which the reviewer's own tests found; that is mended too. The mended code was read by the integrator and has had no second
independent review.

Two older tests changed, because they held the defect: undo in the middle of a drag took back the edit before it.

## Ran

On the lane's last commit: move-tool 67, wheel 64, build 38, measure 10, phone 116, phone-tools 48, the pictures 11, all
passed. 27 mistakes planted one at a time were all caught. At the landing the right button and the words for a copy were added,
each with a test seen to fail first. The whole browser suite runs on the pull request.

Some tests ran out of time during the night because the Mac was asleep. The kernel's log has the minutes, and every one of
them passed with the machine kept awake.

## Not tested

- A real phone or pen: touch and pen were events sent to Chromium. WebGPU, Safari and Firefox.
- On a 360 px phone the message can lap 3 to 14 px over the edge of Home. Worked out from the layout, not run. With a long part
  name Undo can still cover Home, as before this step.

## Left as it is

- A second finger on Undo during a gizmo drag lets the drag land and undoes nothing. On a phone, Undo with a piece in hand and
  a ghost aimed leaves the ghost. With Select, a wheel closed under a held button opens again as a flick once the mouse moves
  40 px. All three were there before.
- Show all is out of reach outside the command palette once Isolate's selection is cleared. The change is in `hud.js`, which
  cad-23 holds.

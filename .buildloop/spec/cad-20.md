# cad-20 spec

Read `.buildloop/design/slice-2-interface.md` (the design), then `slice-2-interface-attack.md`, then
`slice-2-rulings.md`. Where they disagree the rulings win, then the attack. This file says what the step is held to; the
design says how it looks and behaves.

1. Share, on a build's page and in the palette: the link when it fits in `SHARE_LIMIT`, copied in the same press, with
   the size said in pieces and not in characters. When it is too large, the project file through the share sheet or a
   download, and the view says why in one line.
2. Opening a link makes a new build with a history that leads back to the one before; the address then loses its
   fragment. It never replaces or changes a build that is there. Without a library: ask, then one undo step.
3. The same build again: "already open", compared in a form that does not depend on the order of keys, for a starter, a
   hand-made build and the sender's own (finding 8).
4. A link that is damaged, too large, from a newer studio, or hostile says what is wrong once, leaves the plate alone,
   and is cleared from the address on OK, except the newer one (finding 24). Names from a link are text and nothing else.
5. A link opened offline by an installed studio works. A link pasted into a studio that is already open works
   (`hashchange`). A link on a phone fits its views and its targets.
6. WebMCP: `share_brick_build` gives the link or says it is too large. It opens nothing (decision 14).

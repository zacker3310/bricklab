# Slice 2: the integrator's rulings on the library interface

Read in this order: `slice-2-interface.md` (the design), `slice-2-interface-attack.md` (the attack), this file. Where
they disagree, this file wins, then the attack.

1. **Every correction of the attack is accepted** (findings 1 to 25), with the exceptions below.
2. **Order:** cad-12, cad-18a, cad-17, cad-18b, cad-18c, cad-18e, cad-18d, cad-19, cad-20. One at a time, except that
   18b takes any free model seat after cad-11 and before 18c. cad-23 lands before 18c.
3. **Decision A: a starter, the Concorde, a file and a link open as a new build, and the build on the plate stays in
   the library. The undo contract stays.** The tests that say "Undo brings the old build back" are promises to a
   person, and they stay as they are, with the library on. The first Undo after opening, when the new build has no step
   of its own left, goes back to the build that was open before; Redo goes forward again. It is a switch between two
   records, never a write of one build into the other, so the harm the design feared cannot happen. It lasts for the
   visit and holds one build back. If a test counts history entries and cannot be true this way, say which one and why
   before touching it.
   **How (24 December, 22:05, replaces "holds one build back"):** `e2e/files.spec.js` walks back through three builds, so
   one is not enough. The visit keeps one history and every step in it knows which build it belongs to (`model.build`,
   cad-18b). `Model.open` with an empty history is not built. Order: cad-18b before cad-17.
4. **Decision C: yes, in 18a**, before anything ships that stores a build.
5. **Full device:** replacing in place is only for a visit without a library. When `create` fails with the library
   ready, nothing changes and the notice is shown.
6. **The mark** is `{ project, hash, seen, owed, stale }`; `cad-17-spec.md` is amended accordingly.
7. **Pictures on versions: not in the first cut.** cad-19 no longer needs 18d.
8. **`forget`:** first try on a full device in a real browser whether moving to the trash works once the record is
   small. Build "Delete for good" only if it is still refused.
9. **Renaming another build has no undo step.** Accepted as an exception: undo belongs to the plate. Renaming the build
   on the plate is a document edit and one undo step.
10. The other decisions: the design's recommendations (5, 6, 7, 8 both halves, 9 to 14).
11. One name for the wider dialog option in every slice: `wide` and `maxLength`.
12. **Lanes for the five interface steps** are in `.claude/cad6/lanes/slice-2.js`, their specs in `cad-18c-spec.md`,
    `cad-18e-spec.md`, `cad-18d-spec.md`, `cad-19-spec.md` and `cad-20-spec.md`. At launch: worktree
    `cad-<step>-<slug>`, the spec split into `.buildloop/{intent,spec,plan}/`, and with 18c the three design files
    copied to `.buildloop/design/`.

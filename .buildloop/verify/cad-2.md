# VERIFY cad-2

Self-check: unit tests, scripted Chromium Design flow, screenshots read by eye (phone empty-state text clipped, fixed).

Found by the browser run: parameters skipped validation while no pattern existed. Fixing it exposed the reverse: a broken file blocked unrelated edits. Both tested.

Cross-model doubt (Fable, read-only): three blockers, five should-fix, one weak test, one nit. All confirmed and fixed with a test first.
- BLOCKER gravity moved a source without its copies, so every later edit refused. Out-of-step patterns now dissolve; undo restores them.
- BLOCKER crafted count in a file looped 10^12 times. Copies are capped before building.
- BLOCKER a 60 KB expression overflowed the stack out of resolve. Expressions are capped at 500 characters.
- `__proto__` parameter lost its error and killed the render loop. Name refused, error kept.
- A loose piece holding a generated id broke reopening. Refused on import.
- Regeneration reordered pieces and changed key order, so no-ops recorded history. Now in place and merged.
- Select all then delete or move was refused. Edits that name the source now include its copies.
- Limit test passed with the guard removed. Tightened.

Not run: formal verification (no ordering surface), Design editing by touch.

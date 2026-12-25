# INTENT
title: assistants can list and change builds

What a person can do in My builds, an assistant can do through the same tools as before, and can ask first what would
happen.

# SPEC
Read `.buildloop/design/slice-2-interface.md` (the design), then `slice-2-interface-attack.md`, then
`slice-2-rulings.md`. Where they disagree the rulings win, then the attack. This file says what the step is held to; the
design says how it looks and behaves.

1. The tools of section 2.12: one that lists builds and the trash and reads one without opening it, one that makes,
   opens, renames, duplicates, deletes and restores. `inspect_brick_build` says which build is on the plate.
2. Every edit takes `dry_run`: the same checks, the same refusals, nothing written. Compared byte for byte in the
   library, in device storage and on the plate.
3. Every refusal carries a reason a person would understand. An id that is not there, a name that is not text, 10,000
   characters, a second call while the first waits: answered, never thrown.
4. Renaming the build on the plate through the tool is the same undo step as by hand.
5. No deleting for good, no emptying of the trash (decision 14).

# PLAN
1. The answers' shapes written down first, in the tests. 2. The tools. 3. Hostile arguments. 4. The table of tools in
README is the integrator's: give the text in the report.

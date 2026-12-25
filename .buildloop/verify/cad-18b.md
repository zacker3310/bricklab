# VERIFY cad-18b

Node v24.22.3 on a machine shared with other agents, 24 December, load average 35 to 200. Scripts named `scratch/` were
throwaway. These are the author's own checks.

**`npm test` is red on this branch: 13 tests in two files this step does not own.** They compare what `replace` returns with
0.12.0, and rule 3 changes exactly that. The section after the commands has the change they need.

## Commands

```
$ npm test                         (before the work)   tests 557, pass 557, fail 0
$ npm run check                    (before the work)   lint and format clean, tool tests 66, pass 66, fail 0
$ node --test tests/open.test.js   (on the code of af194e8)   tests 34, pass 9, fail 25
$ npm test                         (after)             tests 592, pass 579, fail 13
$ npm run check                    (after)             lint and format clean, tool tests 66, pass 66, fail 0
$ npm test                         (a copy with the two changes below)   tests 592, pass 592, fail 0

$ OPEN_SESSIONS=4000 node --test tests/open.test.js                   random sessions: pass (88 s)
$ OPEN_SESSIONS=60 OPEN_STEPS=1000 node --test tests/open.test.js     random sessions: pass (28 s)

$ npx playwright test e2e/files.spec.js e2e/starters.spec.js --project=desktop --workers=2
43 passed (1.6m)
$ npx playwright test e2e/phone.spec.js -g "My builds" --project=phone-portrait --project=phone-landscape --workers=2
8 passed (19.6s)
$ npx playwright test e2e/build.spec.js e2e/design.spec.js --project=desktop --workers=2
53 passed (2.2m)
```

The nine that pass on af194e8 say what has to stay: opening with one argument, the seven refused fixtures, and how often the
support is walked. The counts of that last test (1, 1, 1, 1, 2, 3, 3, 3, 3, 4, 4, 5 with gravity on, all 0 with it off) were
taken by running the same steps on af194e8. On the first run with the code six tests failed, all by mistakes of mine in the
tests. The code was not changed for them.

One run of the patched copy had one other red test, a limit of 50 ms at `tests/params.test.js:439` on a function this step
does not touch. It passed in every run before and after.

## The 13 red tests, for the integrator

Eight tests of `tests/model-gravity.test.js` and five of `tests/model-oracle.test.js` compare every returned value. 0.12.0
returned nothing from `replace`. The spec asks for the new answer and for every existing test to pass unchanged, and both
cannot be had. Both files are outside this step, so they are as they were. With this change all 592 tests pass, and the two
files hold the answer to what 0.12.0 did, so they are stricter than before:

```diff
--- a/tests/model-oracle.test.js
+++ b/tests/model-oracle.test.js
@@ -175,8 +175,12 @@ function run(s, step) {
       return m.undo();
     case 'redo':
       return m.redo();
-    case 'replace':
-      return m.replace(step.own ? m.serialize() : structuredClone(step.data));
+    case 'replace': {
+      // 0.12.0 answered nothing here. The model now says whether anything changed, which 0.12.0 shows by its revision.
+      const { revision } = m,
+        answer = m.replace(step.own ? m.serialize() : structuredClone(step.data));
+      return lib === oracle ? m.revision !== revision : answer;
+    }
     case 'transaction':
       return m.transaction(
         {
--- a/tests/model-gravity.test.js
+++ b/tests/model-gravity.test.js
@@ -39,11 +39,20 @@ function together(m, o) {
     return m.supportPasses - before;
   };
 }
+// 0.12.0 answered nothing when a project was opened. The model now says whether anything changed, which 0.12.0 shows by
+// its revision.
+class Earlier extends oracle.Model {
+  replace(data) {
+    const { revision } = this;
+    super.replace(data);
+    return this.revision !== revision;
+  }
+}
 const twins = new Map(),
   pairOf = (m) => twins.get(m);
 function pair(gravity = true) {
   const m = new Model({ gravity }),
-    o = new oracle.Model({ gravity });
+    o = new Earlier({ gravity });
   twins.set(m, o);
   return { m, o, step: together(m, o) };
 }
```

`tests/model-oracle.test.js` never meets rule 5: with the change above its random sessions pass at
`MODEL_ORACLE_SESSIONS=1500` as well (113 s of processor time), so there is no other difference to name. Of the 22 tests of the
changed files, 13 fail when `replace` returns nothing, 13 when it always returns `false` and 2 when it always returns `true`.

## Planted mistakes

81 small mistakes, one at a time, in a copy outside the repository, each run in a process group of its own that is ended
after 90 seconds. None had to be cut off. First round, 71 of them: 69 caught. The two missed were the listeners' argument
worked out again when each one's turn comes, and unknown fields of a file left open to writing. Each has a test now. Last
round, on the finished files: 80 of 81. The one left does not empty the list of groups when a file is opened, and changes
nothing: a group without a piece in it goes away in the same edit.

## Attacks

- The document throws at its n-th read, for every n up to 208. The first 196 reads check it, and the opening is refused
  whole. The rest compare it with what is there, and the opening is done whole. Now a test. On af194e8 an interrupted
  comparison threw and left what had changed on the plate without a step.
- Unknown fields nested 1,000 to 1,000,000 deep, in the document and in a piece, in V8 and in the JavaScriptCore of macOS
  (`jsc`): one whole step each, and Undo brings the first document back.
- The studio itself, in Chromium, with a stand-in for cad-17 of 10 lines: a record for each build, written from
  `serialize(left)`. A piece, the Concorde and the colour tower opened, Ctrl+Z three times, Ctrl+Shift+Z three times. Every
  record was what its build last read like, the labels were the ones given, the text saved on the device was the one on the
  plate, and there was no error on the page.

## Times

In ms, 2,000 pieces and 500 groups, af194e8 and this branch in turns in one process. Medians of 21 (`scratch/times.mjs`), load
average 35 to 45:

| | gravity off, before / after | gravity on, before / after |
|---|---|---|
| add a piece | 0.52 / 0.46 | 1.05 / 1.00 |
| paint a piece | 0.32 / 0.51 | 0.51 / 0.28 |
| an edit that changes nothing | 0.13 / 0.13 | 0.26 / 0.22 |
| undo, redo a paint | 0.03, 0.02 / 0.04, 0.03 | 0.02, 0.05 / 0.03, 0.06 |
| open another document | 254 / 141 | 151 / 129 |
| open another build | 120 / 137 | 95 / 96 |
| open the document that is there | 188 / 252 | 106 / 103 |
| undo an opening | 0.08 / 0.09 | 0.04 / 0.07 |

The rows that look worse once more, with af194e8 loaded twice to show what is noise (`scratch/times2.mjs`). The lower quarter of
400 runs, of 31 for the openings, load average 58 to 69:

| | gravity off, before / before / after | gravity on, before / before / after |
|---|---|---|
| paint a piece | 0.159 / 0.159 / 0.163 | 0.188 / 0.187 / 0.192 |
| undo a paint | 0.015 / 0.015 / 0.014 | 0.012 / 0.012 / 0.019 |
| redo a paint | 0.013 / 0.013 / 0.012 | 0.012 / 0.012 / 0.019 |
| undo an opening | 0.016 / 0.018 / 0.026 | 0.036 / 0.031 / 0.042 |
| open the document that is there | 95 / 92 / 82 | 1118 / 1127 / 1123 |
| the same, with a large unknown field | 89 / 86 / 92 | 140 / 161 / 154 |

Edits and openings cost what they did. Undo and Redo cost up to 0.01 ms more with 500 groups: they copy three more lists, and
freeze them when a build was left (decisions 1 and 2). The 1.1 s in one row is the same before and after and did not come back:
by itself af194e8 opened that document again in 0.1 to 0.6 s.

Both scripts ran longer than the minute asked for, 3.5 and 5 minutes. `tests/open.test.js` takes about 3 seconds of processor
time.

## Decisions

1. **What is handed over is frozen**, the snapshot and its four lists. The history holds the same object, so a listener that
   wrote to it would change what Undo brings back and what the next listener gets. The build in it is not frozen.
2. **Undo and redo put copies of all four lists on the plate**, not only of the pieces. Otherwise an edit that writes to
   `m.assemblies` in place after an Undo would write to the very list a listener was handed.
3. **`validateProject` freezes the unknown fields it returns**, as it freezes everything else, so an edit compares them by
   reference and never reads them. Writing to `m.extra` of an opened file in place now throws; before, it changed every step
   kept for undo and recorded none. An edit that changes them puts another object there, best a frozen one: one that can
   still be written to is copied and compared field by field in every later edit.
4. **Values JSON cannot write count as different.** Rule 5 compares unknown fields, and without this a file with one nested
   too deep, which opens today, would be put on the plate and then throw, with no step. The same fault was there for the
   unknown fields of a piece and is gone with it. In return, opening such a document a second time is a step.
5. Any edit that puts another object in `model.build` says so, not only `replace`: the spec says "an edit".
6. An edit made inside a listener is told to the later listeners before the change that caused it, as before. What each is
   handed belongs to the change it is told of.
7. `FILE_VERSIONS` is a plain array, like `COLORS`.

## Old faults, not mended here

- Values inside an unknown field are shared, not copied, between the data that was opened, the document, every step and what
  `serialize()` gives. A caller that writes into one changes all of them. cad-17 works on text and is not touched by it.
- A listener that throws keeps the later ones from hearing. The scene listens before the autosave does, so if drawing throws
  while another build is opened, the library would not hear which build was left. For cad-17.
- A `replace` inside an edit that then fails leaves its step in the history, and listeners have been told of a build that is
  back on the plate. Nothing in the studio does this.
- With gravity on, a fall can leave a build whose own file is refused: "Side studs need a matching hole or open space." It is
  on record as M19. The random sessions met it 6 times in 1,200. In a library that build will not open from its record.
- `docs/ENGINEERING.md:126` says files stay version 1 "unless they use assemblies". Parameters and patterns make them version
  2 as well.

## Not tested

- No control uses the new parts, so apart from the stand-in above nothing of them was seen in a browser. Of the browser suite
  only the five files named above were run, and of `e2e/phone.spec.js` only the tests of My builds.
- Safari and Firefox. The WebKit on this machine is not the one this Playwright asks for; `jsc` stands in for its engine.
- A listener that keeps many snapshots: how much memory they hold beyond what the history holds anyway.
- `replace` with a `build` that is not an object. The contract says it is one.

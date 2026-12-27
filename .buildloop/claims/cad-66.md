# Claims

Node tests: `tests/flush.test.js` (F), `tests/steps-frames-filled.test.js` (S), `tests/second-look.test.js` (L), `tests/ldraw-ground.test.js`
(G), `tests/joints.test.js` (J). Browser tests: `e2e/second-look.spec.js` (B), `e2e/second-look-files.spec.js` (BF),
`e2e/phone-second-look.spec.js` (P), `e2e/history-bar.spec.js` (H).

1. Tab gives the flush spot first, on all four sides and round open and cornered houses: F, all of it; B "Tab lays a wide plate flush ...";
   P "the next spot of a wide plate ...". A click without Tab places what it did: B, the same test.
   No offer lost: F "in random builds it is ...". Behind the section plane: F "a flush spot that would not be seen ...", B "under a level section
   Tab ...".
2. A frame goes in where it stands and its leaf right after: S "a door goes in with the first course ...", "a window waits ...". Nothing
   before what carries it: S "in random builds with pairs ...". Others keep their steps: S "random builds without a pair ...", "every
   starter ...", "steps that a person has put in order ...".
3. L "\"door\", \"gate\" and \"lid\" find the parts of a hinge ...".
4. B "Undo Steps tells a build without steps ...", H "with nothing to undo it says so ...".
5. L "on a phone no two Move buttons ...", P "Mirror makes a copy ...".
6. B "the colours of the paint ring are as bright as each other ...".
7. L "the line over the tools names ...", "from one such button to the next ...", "a name in the line moves nothing ..."; B "the mouse on a
   button with only a picture ...". Where not: L "a name never takes the place ...", "a state that begins ...", "only a mouse ..."; B "a finger or a
   pen on a button ...".
8. L "the button of the grid ...", B "the grid button says ...".
9. G "a file wider than 32 studs ...", "a file that fits 32 opens as it did ...", "a file that no ground holds ...", "a build of the studio's
   own ..."; BF "a file 60 studs wide ...". Never fewer: G "a wide file never places fewer ...".
10. L "with the section bar up the line says ...", "where the keys are not ...", "the line about the section keeps the rows ...",
    "with the section bar up the line of Move ..."; BF "with the
    section bar up the hint says ...".
11. G "the steps of a file are counted ...", BF "the report says that the steps ...".
12. BF "Edit pressed inside Steps ...", "from the Steps bar only pieces ...", "Edit on a step that shows none ...".
13. J "a run of presses on a hinge ...", BF "Undo names the last angle ...".
14. J "no piece changes sides ...", BF, the same test as 13.

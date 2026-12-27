# Claims

Node tests: `tests/titles.test.js` (T). Browser tests: `e2e/titles.spec.js` (B), on a desktop, a phone upright and one on its side.
The rule is in `tests/support/titles.js`, apart from the code that makes the titles.

- The commands, parts, groups, colours, finishes, lights, starters and reasons of a version are in Title Case: T "every command of
  the palette ...", T "every part, group, colour ...".
- So are the forms, with their fields and last buttons, and every button named in a list: T "every form has a title ...".
- So are the panels, tabs, buttons and menu entries that are drawn: T "every title, tab and button that a panel draws ...", B "every
  panel, form and menu has its titles and buttons in Title Case".
- The page and the installed app have their names so: T "the page and the installed app ...".
- The booklet and the LDraw report have their headings and part names so: `tests/booklet.test.js`, `tests/exchange.test.js`.
- The palette and the catalog find the same, whatever capitals are typed: T "the palette and the catalog find the same ...".
- The CSV keeps its names, and a build keeps the name it was saved under, also "Untitled build" of before: T "names in files stay as
  they were ...". The files of before and the frozen studios of 0.12.0 and 1.0 read and write the same but for the names of new
  builds: `tests/identical.test.js`, `tests/oracle-1.test.js`.
- The name of the piece in hand stays on its chip on an upright phone: T "the name of every piece in hand ...".
- No name reaches past its tile under Recent and Starred, and a name that nearly fits its card is not cut: T "under Recent and Starred
  no name reaches past its tile ...".
- A step of 45 kinds of parts still fits every paper: `e2e/booklet.spec.js` "no step and no cover is taller than a page of ...".

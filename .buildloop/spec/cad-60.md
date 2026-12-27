# cad-60 spec

1. **What is a title:** panel and dialog titles, section headings, buttons, tabs, menu entries, command names in the palette,
   names of starters, parts, colours and finishes as they are shown, lighting presets, headings and columns of the booklet
   and of the LDraw report, the page's title and the names in the app manifest.
   **What is not:** messages, help, descriptions, notes, refusals, placeholders that are sentences, and what a screen reader is told as
   a sentence. A name standing inside a sentence keeps the form it has as a title only where it names a button or command.
2. **The rule:** first and last word and every main word get a capital. a, an, the, and, or, of, to, in, on, at, by, for, from,
   with, as stay lower in the middle. Units (mm, px), shortcuts and LDraw names stay as they are. Words set in full capitals
   stay so.
3. **Nothing else changes:** no id, zone, stored value, file, format version, assistant tool name, field or accepted value. A build
   made by a person keeps its name exactly, also one that was made from a starter before. Files, share links, CSV and LDraw made
   before open the same. Search in the palette and catalog finds the same things, whatever the capitals. Say what of CSV, LDraw
   comments and assistant answers shows a changed name.
4. **It fits:** no label is cut, overlaps or shrinks out of reading at the desktop, 1000x600, 760x560, 390x844, 844x390, 320x568
   and 568x320. Where the text would not fit, say which and what you did.
5. **It stays so:** a test in Node that goes through the titles that can be listed (commands, parts, colours, starters, presets)
   and one in the browser that opens every panel and checks its titles and buttons against the rule, so that the next one
   written in sentence case fails.

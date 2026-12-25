# cad-29 spec

Step K4a of slice 5. New exports in `dist/src/cad.js`, renderer-free; no file outside it changes but tests. The contract
is `.buildloop/design/slice-5.md` sections 2.2, 2.3, 2.5, 2.6 and 2.8 as amended by `slice-5-attack.md` (A4, B3, D) and
`slice-5-rulings.md`; the later file wins. `snap.js` and `check.js` are not touched.

1. **`tree`**: rows for groups nested by depth, patterns, and one row "Loose pieces". No row for each loose piece; the
   pieces of an open group are listed. `locked` and `hidden` are none, some or all.
2. **`thin` and `lassoPick`**: even and odd rule, fewer than three corners picks nothing.
3. **`replacedPart` and `recoloured`**: patches only for pieces that change. A part that fits the old footprint only
   when turned is turned; otherwise the corner stays.
4. **`pivotAt` and `rotated(list, pivot = null)`**: without a pivot, today's answers to the last bit; with one, four
   quarter turns come home. Points are stud corners and stud middles.
5. **`partnerOf` and `symmetric(bricks, ops, sym)`**: the partner is the same part, in the image's box, and looks like
   the image. Its patch holds only the kinds of key the edit had. When a piece and its partner are both in the edit, the
   side of the piece named first leads and the other gets the image of its patch. A lone pattern copy is never a partner.
   A locked partner refuses the whole edit. An image that would overlap its piece is refused with the design's sentence.
6. The functions write to nothing they are given (pieces are frozen from cad-11 on) and return no piece they were handed
   with changes in it. `locked` is only ever read as `=== true`.
7. A copy keeps every field of its piece that the function does not mean to change, fields this version does not know
   included.

Proof: the tables of the design as tests; random builds in which every result is judged by the real `Model` (accepted
by `batch`, still symmetric after it, undone exactly); and today's `rotated`, `flipped` and `mirrored` compared with a
copy of the shipped `cad.js` over random lists.

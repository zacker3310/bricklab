# cad-15: spec

1. `hit()` gives the same piece and the same point, to the last bit, as testing every drawn piece did, in every state of the
   scene and on both renderers.
2. One pick puts at most 16 pieces through the exact test.
3. The steps through the grid do not grow with the number of pieces. (This was first written as a time, hover at 10,000 within 1.5
   times hover at 2,000. The two are about 0.1 ms apart and noise decides it, so it was made a count.)
4. An edit and a step of a drag look only at the pieces they changed.
5. A profile of 2,000 to 20,000 pieces says what limits the build next.
6. Added at the landing: the agent tools refuse a field they do not offer. A patch with an `id` gave two pieces one id, and the
   saved file was then refused.

# cad-36 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: K12 (the document), K14 (the studio). Each step
gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.
They land together, as one release (ruling 3 and A2 of the attack).

1. The rows K12 and K14 of the design's section 3 and what they point at. The file version is 6 (half studs of cad-35 have 5; ruling 2): a studio never accepts a version while it does not know every lower one, and a file that needs no
   new
   kind is written as before.
2. A linear pattern, its files and its answers are what they were, byte for byte.
3. A circular pattern turns by quarters about a pivot and refuses anything that would leave the studs. A mirror pattern
   follows its source through every edit. Both dissolve into plain pieces in one step.
4. Every place that knows patterns knows all three kinds: the Design panel, the parameters, the checks, the steps, the
   parts list, the tree, the share codec, WebMCP with dry run.

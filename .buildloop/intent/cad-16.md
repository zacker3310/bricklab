# cad-16: a higher piece limit, and a shadow map that is drawn only when a piece changed

A build may hold more than 2,000 pieces, as many as the measurements carry. The sun's shadow map was a second drawing of the
whole build in every frame, so it is kept until something that casts a shadow changes, and no picture shows it.

# INTENT cad-6b

Every merge waits for the browser suite. It runs on CI in sixteen shards, and Playwright fills shards by the number of
tests, not by how long they take. The slow tests sit together, so on the last run one shard took 820 seconds and five
took about 125, while the tests add up to 81 minutes: spread evenly over twenty machines that is about four minutes
each. This programme has dozens of merges ahead, each waiting the full fourteen minutes.

Balance the shards by measured time, so that the wait is about five minutes, without ever letting a test go unrun
unnoticed. A safety net with a hole nobody can see is worse than a slow one.

Tests and CI only. Nothing in `dist/` changes and the version stays.

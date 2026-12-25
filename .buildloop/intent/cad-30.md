# cad-30 intent

Every merge runs CI twice on the same files: once on the pull request, and again on main, while the next pull request
waits for the same machines. And there is no way to run the browser suite against the deployed studio, which the end of
this work needs. Spend the machines once per tree, and make the second thing possible.

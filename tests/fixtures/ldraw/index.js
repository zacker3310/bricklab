// LDraw files written for tests/ldraw.test.js: one for each rule the reader keeps and each thing it refuses. Every one
// was written by hand for its test; none is copied from a model repository. They are kept with plain line feeds, and the
// test makes the CR LF form itself, so nothing here depends on how a checkout treats line ends.
import { readFileSync } from 'node:fs';

export const ldraw = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

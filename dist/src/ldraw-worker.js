// The worker an LDraw file is read in, so that the largest file never holds up a frame. It says that it is there, and then
// answers every file it is sent with what readLdraw() makes of it.
import { readLdraw } from './exchange.js';

self.onmessage = ({ data }) => self.postMessage({ result: readLdraw(data.text, data.name) });
self.postMessage({ ready: true });

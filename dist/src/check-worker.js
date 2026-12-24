// The worker the build check runs in, so that checking a large build never holds up a frame. It answers every message
// it is sent with what answer() makes of it, and does nothing else.
import { diagnose } from './check.js';
import { answer } from './checker.js';

self.onmessage = (event) => self.postMessage(answer(event.data, (doc) => diagnose(doc.bricks, doc)));

# VERIFY cad-53

The machine is an Apple M4 with 10 cores and 16 GB, shared with other work: Node 24.22.3, Playwright 1.66.1, Chromium
161.0.8219.4.

## The cause

`Workshop.resize()` called `renderer.setSize(w, h)`, which also writes a width and a height in pixels onto the canvas.
The page's own rule (`canvas { width: 100%; height: 100% }`) gave way to them. Turned back upright, the canvas was still
as wide as the phone is long, so the page was wider than the screen and the phone zoomed out to show all of it. The
studio then read that larger size, laid itself out for it, and wrote it onto the canvas again. `setSize(w, h, false)`
sets the drawing's size and leaves the page alone.

## Seen to fail, then to pass

The test failed in both phone projects before the change: 844 wide in place of 390, with the desktop layout. After it, 4
of 4 turning tests pass, and the six phone pictures match.

Three turns there and back by a script of its own, iPhone 13 size:

```
before     { w: 664, h: 1131, scale: 0.587, backend: 'WebGL 2' }
fixed      { w: 390, h: 664, scale: 1, backend: 'WebGL 2' }
fixed-gpu  { w: 390, h: 664, scale: 1, backend: 'WebGPU' }
```

The pictures of all three were looked at.

## Not checked

- A real phone. Chromium's phone emulation has the same rule for pages wider than the screen, and Safari's is similar,
  but it was not tried there.

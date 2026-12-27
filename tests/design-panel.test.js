// The Design panel drawn onto nothing: where its words and its buttons go on every width, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, Model } from '../dist/src/model.js';
import { designPanel } from '../dist/src/hud/panels.js';
import * as primitives from '../dist/src/hud/primitives.js';

// About as wide as the studio's lettering is.
const ctx = {
  font: '',
  measureText(text) {
    return { width: String(text).length * parseFloat(this.font.split(' ')[1]) * 0.55 };
  },
};
function drawn(features, w, mode, { parameters = [], page = 0 } = {}) {
  const m = new Model({ gravity: false }),
    words = [],
    boxes = [];
  m.replace({
    ...{ format: 'bricklab', version: 6, name: 'Two' },
    bricks: [{ id: 'a', part: 'b11', x: 4, y: 0, z: 4, r: 0, color: COLORS[0][1] }],
    features,
    parameters,
  });
  const hud = {
    ...primitives,
    ...{ ctx, w, h: 600, mode, zones: [], s: { model: m, page }, rr() {} },
    text: (text, x, y, size, _colour, weight = 400, align = 'left') => {
      ctx.font = `${weight} ${size}px x`;
      const width = ctx.measureText(text).width;
      words.push({ text, x: align === 'center' ? x - width / 2 : x, y: y - size / 2, w: width, h: size });
    },
    button: (id, _text, x, y, w, h) => boxes.push({ id, x, y, w, h }),
  };
  designPanel.call(hud, 12, 12, Math.min(w - 24, 620), 560);
  return { words, boxes };
}
const mirror = (at) => ({ id: 'f', name: 'A name of some length', kind: 'mirror', sources: ['a'], axis: 'x', at });

test('no words of a pattern lie under its buttons or leave its card, at any width', () => {
  for (const [mode, widths] of [
    ['portrait', [320, 360, 390, 430, 600]],
    ['landscape', [568, 844]],
    ['desktop', [600, 1440]],
  ])
    for (const w of widths)
      for (const plane of ['0', 'a_parameter_that_nobody_has_made + 1']) {
        const { words, boxes } = drawn([mirror(plane)], w, mode),
          mine = boxes.filter((box) => box.id.startsWith('pattern:')),
          own = words.filter((word) => /^1\. |piece|a_parameter/.test(word.text)),
          right = 12 + Math.min(w - 24, 620) - 20;
        assert.equal(mine.length, 2);
        assert.ok(own.length >= 2, JSON.stringify(words));
        for (const word of own) {
          assert.ok(word.x + word.w <= right, `${word.text} at ${w}`);
          for (const box of mine)
            assert.ok(
              word.x + word.w <= box.x ||
                word.x >= box.x + box.w ||
                word.y + word.h <= box.y ||
                word.y >= box.y + box.h,
              `"${word.text}" lies under ${box.id} at ${w}`,
            );
        }
      }
});

test('the heading of the patterns stands where some of them are, and nowhere alone', () => {
  const parameters = Array.from({ length: 24 }, (_, i) => ({ name: `p${i}`, expr: '2' }));
  for (const [w, mode] of [
    [1440, 'desktop'],
    [390, 'portrait'],
    [844, 'landscape'],
  ]) {
    const pages = [0, 1, 2].map((page) => drawn([mirror('5')], w, mode, { parameters, page }));
    for (const [page, { words, boxes }] of pages.entries())
      assert.equal(
        words.some((o) => o.text === 'PATTERNS'),
        boxes.some((o) => o.id.startsWith('pattern:edit:')),
        `${mode}, page ${page + 1}`,
      );
    assert.ok(pages[0].words.some((o) => o.text === 'PATTERNS'));
    // With none in the build it says how to make one.
    assert.ok(drawn([], w, mode, { parameters, page: 1 }).words.some((o) => o.text === 'PATTERNS'));
  }
});

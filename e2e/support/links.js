// Helpers for the tests of links: a link made outside the studio, what a link holds, a clipboard that says no, and what a
// browser's own share sheet was handed.
import { decodeShare, encodeShare, readShare } from '../../dist/src/share.js';

export const SHOTS = process.env.SHARE_SHOTS;
export const fragment = async (doc) => `#b=${await encodeShare(doc)}`;
export const heldBy = (url) => decodeShare(readShare(new URL(url).hash));
export const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());
export const address = (page) => page.evaluate(() => location.hash);
// Puts a link in the address of the open studio, as pasting it there does.
export const paste = (page, hash) => page.evaluate((hash) => (location.hash = hash), hash);

// The browser keeps the clipboard from the page, in both ways there are.
export const refuseClipboard = (page) =>
  page.addInitScript(() => {
    const no = () => Promise.reject(new DOMException('Not allowed.', 'NotAllowedError'));
    Object.assign(Clipboard.prototype, { write: no, writeText: no });
    document.execCommand = () => false;
  });
// A browser with a share sheet, which takes down what it was handed, and fails where `fails` names an error.
export const shareSheet = (page, { fails = null } = {}) =>
  page.addInitScript((fails) => {
    window.e2eShared = [];
    navigator.canShare = (what) => !!what.files?.length;
    navigator.share = async (what) => {
      const files = await Promise.all((what.files ?? []).map(async (f) => [f.name, await f.text()]));
      window.e2eShared.push({ ...what, files });
      if (fails) throw new DOMException('No.', fails);
    };
  }, fails);
export const shared = (page) => page.evaluate(() => window.e2eShared);

// Leaves the studio for an empty page beside its modules, so that the next address is a visit of its own and not a change
// of the one that is open. A script as the page would do, but the browser asks for an icon there that is none, and logs
// it on a machine slow enough to hear the answer.
export async function stepAside(page) {
  await page.route('**/src/aside.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,">' }),
  );
  await page.goto('./src/aside.html');
}

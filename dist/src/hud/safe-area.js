// Safe areas for HUD.resize(). This module owns the hidden probe element they are measured with. The probe is made on
// the first call to safeAreas(), so loading the module touches nothing on the page.

// The device's safe-area insets (notch, camera island, home indicator) in CSS pixels, read from env() via a probe.
let probe = null;
export function safeAreas() {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(probe);
  }
  const c = getComputedStyle(probe);
  return {
    t: parseFloat(c.paddingTop) || 0,
    r: parseFloat(c.paddingRight) || 0,
    b: parseFloat(c.paddingBottom) || 0,
    l: parseFloat(c.paddingLeft) || 0,
  };
}

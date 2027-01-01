// Sizes a sheet for long paper (13 × 8.5 in, landscape) before it is printed.
const PAGE_WIDTH = 1180; // page minus margins, in CSS pixels
const PAGE_HEIGHT = 725;

/** Makes the print styles apply on screen so the sheet can be measured as it will print. Returns the undo. */
function applyPrintStyles() {
  const changed = [];
  const visit = (rules) => {
    for (const rule of rules) {
      const media = rule.media?.mediaText;
      if (media === 'print' || media === 'screen') {
        changed.push([rule, media]);
        rule.media.mediaText = media === 'print' ? 'all' : 'not all';
      }
      if (rule.cssRules) visit(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) visit(sheet.cssRules);
  return () => changed.forEach(([rule, media]) => { rule.media.mediaText = media; });
}

/**
 * The shrink factor for a sheet of this size. It always fits the page width. It also fits the
 * height when that costs little, so a usual class gets one page and a long one runs onto a second.
 */
export function fitScale(width, height) {
  const byWidth = Math.min(1, PAGE_WIDTH / width);
  const byHeight = PAGE_HEIGHT / height;
  return byHeight >= 0.75 ? Math.min(byWidth, byHeight, 1) : byWidth;
}

/** Shrinks `surface` (which holds one table) to fit. Returns the undo. */
export function fitToPage(surface) {
  const table = surface?.querySelector('table');
  if (!table) return () => {};
  const restore = applyPrintStyles();
  table.style.setProperty('width', 'max-content', 'important');
  const width = table.offsetWidth;
  table.style.removeProperty('width');
  surface.style.width = `${Math.max(PAGE_WIDTH, width)}px`;
  const height = surface.offsetHeight;
  surface.style.width = '';
  restore();

  const scale = fitScale(width, height);
  if (scale < 1) surface.style.zoom = String(scale * 0.99);
  return () => { surface.style.zoom = ''; };
}

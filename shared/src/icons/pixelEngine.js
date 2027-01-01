/* Pixelicons — 24x24 smooth vector SVG renderer (tonal, duotone, solid, outline, glass)
 * and spring-physics animation engine adapted as a tree-shakeable ES module for React.
 * Source: https://pixelicons.vercel.app (MIT License)
 */

export const PIXEL_STYLES = ['tonal', 'duotone', 'solid', 'outline', 'glass'];

const arr = (v) => (!v ? [] : Array.isArray(v) ? v : [v]);

function strokeAttrs(w = 1.5) {
  return `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
}

function renderDots(dots, fill = 'currentColor') {
  return (dots || [])
    .map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="none"/>`)
    .join('');
}

function renderOutlinePart(part) {
  const strokes = arr(part.stroke)
    .map((d) => `<path d="${d}" ${strokeAttrs(1.5)}/>`)
    .join('');
  const cutouts = (part.cutouts || [])
    .filter((c) => c.outline)
    .map((c) => `<path d="${c.d}" ${strokeAttrs(1.5)}/>`)
    .join('');
  const dots = renderDots(part.dots);
  return strokes + cutouts + dots;
}

function renderDuotoneFillPart(part) {
  if (part.open || part.cutoutPart) return '';
  const fills = arr(part.fill || part.stroke);
  return fills
    .map((d) => `<path d="${d}" fill="currentColor" fill-opacity="0.2" fill-rule="evenodd"/>`)
    .join('');
}

function maskCutoutsHtml(cutouts, shade = '#000') {
  return (cutouts || [])
    .map((c) => {
      if (c.type === 'stroke') {
        return `<path d="${c.d}" fill="none" stroke="${shade}" stroke-width="${c.w || 1.7}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      return `<path d="${c.d}" fill="${shade}" fill-rule="evenodd"/>`;
    })
    .join('');
}

function renderSolidOrTonal(icon, style, idPrefix) {
  const isTonal = style === 'tonal';
  const defs = [];
  const layers = [];
  const cutoutParts = icon.parts.filter((p) => p.cutoutPart);
  let localSeq = 0;

  icon.parts.forEach((part) => {
    if (part.cutoutPart) return;
    if (part.hideInSolid && !isTonal) return;

    const pv = part.pivot || icon.pivot || [12, 12];
    const isSecondary = isTonal && part.role === 'secondary';
    const fillAttr = isSecondary
      ? 'fill="currentColor" fill-opacity="0.35" class="px-tone-fill"'
      : 'fill="currentColor"';
    const strokeTone = isSecondary
      ? 'stroke="currentColor" stroke-opacity="0.45" class="px-tone-stroke"'
      : 'stroke="currentColor"';

    let maskAttr = '';
    const hasStaticCuts = part.cutouts && part.cutouts.length > 0;
    const attachCutoutParts = part.role === 'primary' && cutoutParts.length > 0;

    if (hasStaticCuts || attachCutoutParts) {
      const mid = `${idPrefix}-m-${++localSeq}`;
      let maskInner = '<rect x="-6" y="-6" width="36" height="36" fill="#fff"/>';
      // In tonal mode use soft 86% punch-out (#242424) so cutouts stay vivid on light cards, dark mode, and colored buttons alike.
      const cutShade = isTonal ? '#242424' : '#000';

      if (attachCutoutParts) {
        if (hasStaticCuts) {
          const extra = (icon.id === 'calculator' || icon.id === 'camera')
            ? part.cutouts
            : part.cutouts.filter((c) => c.outline);
          maskInner += maskCutoutsHtml(extra, cutShade);
        }
        if (part.dots) maskInner += renderDots(part.dots, cutShade);
        cutoutParts.forEach((cp) => {
          const cpv = cp.pivot || icon.pivot || [12, 12];
          let cBody = '';
          if (cp.open) {
            cBody += arr(cp.stroke)
              .map((d) => `<path d="${d}" fill="none" stroke="${cutShade}" stroke-width="${isTonal ? '1.8' : '1.85'}" stroke-linecap="round" stroke-linejoin="round"/>`)
              .join('');
          } else if (cp.fill || cp.stroke) {
            cBody += arr(cp.fill || cp.stroke)
              .map((d) => `<path d="${d}" fill="${cutShade}" fill-rule="evenodd"/>`)
              .join('');
          }
          if (cp.dots) cBody += renderDots(cp.dots, cutShade);
          maskInner += `<g data-part="${cp.id}" data-pivot="${cpv[0]} ${cpv[1]}">${cBody}</g>`;
        });
      } else if (hasStaticCuts) {
        if (!cutoutParts.length || icon.id === 'camera' || icon.id === 'eye' || icon.id === 'calculator') {
          maskInner += maskCutoutsHtml(part.cutouts, '#000');
        } else {
          maskInner += maskCutoutsHtml(part.cutouts.filter((c) => c.outline), '#000');
          if (part.dots) maskInner += renderDots(part.dots, '#000');
        }
      }

      if (maskInner !== '<rect x="-6" y="-6" width="36" height="36" fill="#fff"/>') {
        defs.push(`<mask id="${mid}" maskUnits="userSpaceOnUse" x="-6" y="-6" width="36" height="36">${maskInner}</mask>`);
        maskAttr = ` mask="url(#${mid})"`;
      }
    }

    let content = '';
    if (part.open && !part.fill) {
      content = arr(part.stroke)
        .map((d) => `<path d="${d}" fill="none" ${strokeTone} stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
        .join('');
      content += renderDots(part.dots);
    } else {
      content = arr(part.fill || part.stroke)
        .map((d) => `<path d="${d}" ${fillAttr} fill-rule="evenodd"/>`)
        .join('');
    }

    layers.push(`<g data-part="${part.id}" data-pivot="${pv[0]} ${pv[1]}"${maskAttr}>${content}</g>`);
  });

  return { defs: defs.length ? `<defs>${defs.join('')}</defs>` : '', body: layers.join('') };
}

function renderGlass(icon, idPrefix) {
  const gBack = `${idPrefix}-gb`;
  const gFront = `${idPrefix}-gf`;
  const gRim = `${idPrefix}-gr`;
  const fBlur = `${idPrefix}-bl`;
  const mOut = `${idPrefix}-out`;
  const mIn = `${idPrefix}-in`;
  const cFront = `${idPrefix}-cp`;

  const frontParts = icon.parts.filter((p) => (p.glass || (p.role === 'primary' ? 'front' : 'back')) === 'front');
  const backParts = icon.parts.filter((p) => (p.glass || (p.role === 'primary' ? 'front' : 'back')) === 'back');
  const detailParts = icon.parts.filter((p) => p.glass === 'detail');

  const frontMaskShapes = frontParts
    .map((p) => {
      if (p.open && !p.fill) {
        return arr(p.stroke)
          .map((d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`)
          .join('');
      }
      return arr(p.fill || p.stroke)
        .map((d) => `<path d="${d}" fill="#fff" fill-rule="evenodd"/>`)
        .join('');
    })
    .join('');

  const frontMaskBlack = frontMaskShapes.replace(/#fff/g, '#000');

  const frontClipPaths = frontParts
    .map((p) => {
      if (p.open && !p.fill) return '';
      return arr(p.fill || p.stroke)
        .map((d) => `<path d="${d}" fill-rule="evenodd"/>`)
        .join('');
    })
    .join('');

  const defs = [
    `<linearGradient id="${gBack}" gradientUnits="userSpaceOnUse" x1="0" y1="3" x2="0" y2="21"><stop stop-color="#5b5b5e" stop-opacity="1"/><stop offset="1" stop-color="#161617" stop-opacity="1"/></linearGradient>`,
    `<linearGradient id="${gFront}" gradientUnits="userSpaceOnUse" x1="0" y1="3.5" x2="0" y2="20.5"><stop stop-color="#e3e3e5" stop-opacity="0.72"/><stop offset="1" stop-color="#bbbbc0" stop-opacity="0.68"/></linearGradient>`,
    `<linearGradient id="${gRim}" gradientUnits="userSpaceOnUse" x1="0" y1="3.5" x2="0" y2="16"><stop stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`,
    `<filter id="${fBlur}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.4"/></filter>`,
    `<mask id="${mOut}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="40" height="40"><rect x="-8" y="-8" width="40" height="40" fill="#fff"/>${frontMaskBlack}</mask>`,
    `<mask id="${mIn}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="40" height="40">${frontMaskShapes}</mask>`,
    frontClipPaths ? `<clipPath id="${cFront}">${frontClipPaths}</clipPath>` : '',
  ].join('');

  let backMarkup = '';
  if (backParts.length) {
    backMarkup = backParts
      .map((p) => {
        const pv = p.pivot || icon.pivot || [12, 12];
        let body = '';
        if (p.open && !p.fill) {
          body += arr(p.stroke)
            .map((d) => `<path d="${d}" fill="none" stroke="url(#${gBack})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
            .join('');
        } else if (p.fill || p.stroke) {
          body += arr(p.fill || p.stroke)
            .map((d) => `<path d="${d}" fill="url(#${gBack})" fill-rule="evenodd"/>`)
            .join('');
        }
        if (p.dots) body += renderDots(p.dots, `url(#${gBack})`);
        return `<g data-part="${p.id}" data-pivot="${pv[0]} ${pv[1]}">${body}</g>`;
      })
      .join('');
  } else if (icon.glassOffset) {
    const [dx, dy, deg] = icon.glassOffset;
    const shapes = frontParts
      .map((p) =>
        arr(p.fill || p.stroke)
          .map((d) => `<path d="${d}" fill="url(#${gBack})" fill-rule="evenodd"/>`)
          .join('')
      )
      .join('');
    backMarkup = `<g transform="translate(${dx} ${dy}) rotate(${deg} 12 12) scale(0.92)" transform-origin="12 12">${shapes}</g>`;
  }

  const frontMarkup = frontParts
    .map((p) => {
      const pv = p.pivot || icon.pivot || [12, 12];
      let body = '';
      if (p.open && !p.fill) {
        const hasClosedFront = frontParts.some((fp) => !fp.open || fp.fill);
        if (hasClosedFront) {
          body += arr(p.stroke)
            .map((d) => `<path d="${d}" fill="none" stroke="url(#${gFront})" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`)
            .join('');
        } else {
          body += arr(p.stroke)
            .map((d) => `<path d="${d}" fill="none" stroke="url(#${gFront})" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>`)
            .join('');
          body += arr(p.stroke)
            .map((d) => `<path d="${d}" fill="none" stroke="url(#${gBack})" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`)
            .join('');
        }
      } else {
        const paths = arr(p.fill || p.stroke);
        body += paths.map((d) => `<path d="${d}" fill="url(#${gFront})" fill-rule="evenodd"/>`).join('');
        if (frontClipPaths) {
          body +=
            `<g clip-path="url(#${cFront})">` +
            paths.map((d) => `<path d="${d}" fill="none" stroke="url(#${gRim})" stroke-width="1.5"/>`).join('') +
            `</g>`;
        }
        body += paths.map((d) => `<path d="${d}" fill="none" stroke="#161617" stroke-opacity="0.14" stroke-width="0.65"/>`).join('');
        if (p.cutouts && !backParts.some((bp) => bp.cutoutPart)) {
          body += p.cutouts
            .filter((c) => c.outline || p.dots)
            .map((c) =>
              c.type === 'stroke'
                ? `<path d="${c.d}" fill="none" stroke="url(#${gBack})" stroke-opacity="0.55" stroke-width="${(c.w || 1.5) * 0.85}" stroke-linecap="round" stroke-linejoin="round"/>`
                : `<path d="${c.d}" fill="url(#${gBack})" fill-opacity="0.45" fill-rule="evenodd"/>`
            )
            .join('');
        }
      }
      return `<g data-part="${p.id}" data-pivot="${pv[0]} ${pv[1]}">${body}</g>`;
    })
    .join('');

  const detailMarkup = detailParts
    .map((p) => {
      const pv = p.pivot || icon.pivot || [12, 12];
      return `<g data-part="${p.id}" data-pivot="${pv[0]} ${pv[1]}">${renderDots(p.dots, `url(#${gBack})`)}</g>`;
    })
    .join('');

  const hasInteriorOnlyBack = backParts.length > 0 && backParts.every((p) => p.cutoutPart || p.keepInSolid);
  const body = hasInteriorOnlyBack
    ? `${frontMarkup}<g opacity="0.82">${backMarkup}</g>${detailMarkup}`
    : backMarkup
      ? `<g mask="url(#${mOut})">${backMarkup}</g><g mask="url(#${mIn})"><g filter="url(#${fBlur})">${backMarkup}</g></g>${frontMarkup}${detailMarkup}`
      : `${frontMarkup}${detailMarkup}`;

  return { defs: `<defs>${defs}</defs>`, body };
}

function renderCompact(icon, style, idPrefix) {
  const cl = icon._cl || '';
  const op = icon._op || '';

  if (style === 'outline') {
    const body =
      (cl ? `<path d="${cl}" ${strokeAttrs(1.5)}/>` : '') +
      (op ? `<path d="${op}" ${strokeAttrs(1.5)}/>` : '');
    return { defs: '', body };
  }

  if (style === 'duotone') {
    const under = cl
      ? `<path d="${cl}" fill="currentColor" fill-opacity="0.2" fill-rule="evenodd" stroke="none"/>`
      : `<path d="${op}" fill="none" stroke="currentColor" stroke-opacity="0.18" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    const over =
      (cl ? `<path d="${cl}" ${strokeAttrs(1.5)}/>` : '') +
      (op ? `<path d="${op}" ${strokeAttrs(1.5)}/>` : '');
    return { defs: '', body: under + over };
  }

  if (style === 'solid') {
    if (cl && op) {
      const mCut = `${idPrefix}-c`;
      const mOut = `${idPrefix}-o`;
      const defs =
        `<defs>` +
        `<mask id="${mCut}" maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32"><rect x="-4" y="-4" width="32" height="32" fill="#fff"/><path d="${op}" fill="none" stroke="#000" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"/></mask>` +
        `<mask id="${mOut}" maskUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32"><rect x="-4" y="-4" width="32" height="32" fill="#fff"/><path d="${cl}" fill="#000" fill-rule="evenodd" stroke="#000" stroke-width="1.1"/></mask>` +
        `</defs>`;
      const body =
        `<path d="${cl}" fill="currentColor" fill-rule="evenodd" mask="url(#${mCut})"/>` +
        `<path d="${op}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" mask="url(#${mOut})"/>`;
      return { defs, body };
    }
    if (cl) {
      return { defs: '', body: `<path d="${cl}" fill="currentColor" fill-rule="evenodd"/>` };
    }
    return {
      defs: '',
      body: `<path d="${op}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
    };
  }

  if (style === 'tonal') {
    if (cl && op) {
      const body =
        `<path d="${cl}" fill="currentColor" fill-opacity="0.34" fill-rule="evenodd"/>` +
        `<path d="${cl}" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${op}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
      return { defs: '', body };
    }
    if (cl) {
      const body =
        `<path d="${cl}" fill="currentColor" fill-opacity="0.34" fill-rule="evenodd"/>` +
        `<path d="${cl}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
      return { defs: '', body };
    }
    const body =
      `<path d="${op}" fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${op}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>`;
    return { defs: '', body };
  }

  // Optical Frosted Glass
  const gBack = `${idPrefix}-gb`;
  const gFront = `${idPrefix}-gf`;
  const gRim = `${idPrefix}-gr`;
  const fBlur = `${idPrefix}-bl`;
  const mOut = `${idPrefix}-out`;
  const mIn = `${idPrefix}-in`;
  const cFront = `${idPrefix}-cp`;

  const baseGrads =
    `<linearGradient id="${gBack}" gradientUnits="userSpaceOnUse" x1="0" y1="3" x2="0" y2="21"><stop stop-color="#5b5b5e" stop-opacity="1"/><stop offset="1" stop-color="#161617" stop-opacity="1"/></linearGradient>` +
    `<linearGradient id="${gFront}" gradientUnits="userSpaceOnUse" x1="0" y1="3.5" x2="0" y2="20.5"><stop stop-color="#e3e3e5" stop-opacity="0.72"/><stop offset="1" stop-color="#bbbbc0" stop-opacity="0.68"/></linearGradient>` +
    `<linearGradient id="${gRim}" gradientUnits="userSpaceOnUse" x1="0" y1="3.5" x2="0" y2="16"><stop stop-color="#ffffff" stop-opacity="0.95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`;

  if (!cl) {
    return {
      defs: `<defs>${baseGrads}</defs>`,
      body:
        `<path d="${op}" fill="none" stroke="url(#${gFront})" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="${op}" fill="none" stroke="url(#${gBack})" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    };
  }

  const defs =
    `<defs>${baseGrads}` +
    `<filter id="${fBlur}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.35"/></filter>` +
    `<mask id="${mOut}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="40" height="40"><rect x="-8" y="-8" width="40" height="40" fill="#fff"/><path d="${cl}" fill="#000" fill-rule="evenodd"/></mask>` +
    `<mask id="${mIn}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="40" height="40"><path d="${cl}" fill="#fff" fill-rule="evenodd"/></mask>` +
    `<clipPath id="${cFront}"><path d="${cl}" fill-rule="evenodd"/></clipPath>` +
    `</defs>`;

  const backDepth = `<g transform="translate(-1.3 -0.9) scale(0.92)" transform-origin="12 12"><path d="${cl}" fill="url(#${gBack})" fill-rule="evenodd"/></g>`;
  const frontPane =
    `<path d="${cl}" fill="url(#${gFront})" fill-rule="evenodd"/>` +
    `<g clip-path="url(#${cFront})"><path d="${cl}" fill="none" stroke="url(#${gRim})" stroke-width="1.5"/></g>` +
    `<path d="${cl}" fill="none" stroke="#161617" stroke-opacity="0.14" stroke-width="0.65"/>`;
  const openDetail = op
    ? `<path d="${op}" fill="none" stroke="url(#${gBack})" stroke-opacity="0.82" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';

  const body =
    `<g mask="url(#${mOut})">${backDepth}</g>` +
    `<g mask="url(#${mIn})"><g filter="url(#${fBlur})">${backDepth}</g></g>` +
    frontPane +
    openDetail;
  return { defs, body };
}

/** Render the inner markup (`<defs>...</defs><g data-part="root">...</g>`) for an <svg>. */
export function renderIconInner(icon, style = 'tonal', idPrefix = 'px') {
  if (!icon) return '';
  const pv = icon.pivot || [12, 12];
  let defs = '';
  let inner = '';

  if (icon._c) {
    const r = renderCompact(icon, style, idPrefix);
    defs = r.defs;
    inner = r.body;
  } else if (style === 'outline') {
    inner = icon.parts
      .map((p) => {
        const pp = p.pivot || pv;
        return `<g data-part="${p.id}" data-pivot="${pp[0]} ${pp[1]}">${renderOutlinePart(p)}</g>`;
      })
      .join('');
  } else if (style === 'duotone') {
    const fills = icon.parts
      .map((p) => {
        const pp = p.pivot || pv;
        const f = renderDuotoneFillPart(p);
        return f ? `<g data-part="${p.id}" data-pivot="${pp[0]} ${pp[1]}">${f}</g>` : '';
      })
      .join('');
    const strokes = icon.parts
      .map((p) => {
        const pp = p.pivot || pv;
        return `<g data-part="${p.id}" data-pivot="${pp[0]} ${pp[1]}">${renderOutlinePart(p)}</g>`;
      })
      .join('');
    inner = fills + strokes;
  } else if (style === 'glass') {
    const g = renderGlass(icon, idPrefix);
    defs = g.defs;
    inner = g.body;
  } else {
    const s = renderSolidOrTonal(icon, style, idPrefix);
    defs = s.defs;
    inner = s.body;
  }

  return `${defs}<g data-part="root" data-pivot="${pv[0]} ${pv[1]}">${inner}</g>`;
}

/* ---------------- Spring Physics Motion Presets ---------------- */
const SPRING = 'cubic-bezier(.34, 1.56, .64, 1)';
const EASE = 'cubic-bezier(.3, .7, .4, 1)';

export const PRESETS = {
  heartbeat: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(1.24)', offset: 0.16 },
    { transform: 'scale(0.95)', offset: 0.34 },
    { transform: 'scale(1.15)', offset: 0.52 },
    { transform: 'scale(0.98)', offset: 0.74 },
    { transform: 'scale(1)' },
  ], { duration: 760, easing: 'ease-out' }],

  bellSwing: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(18deg)', offset: 0.14 },
    { transform: 'rotate(-14deg)', offset: 0.32 },
    { transform: 'rotate(10deg)', offset: 0.5 },
    { transform: 'rotate(-6deg)', offset: 0.68 },
    { transform: 'rotate(2.5deg)', offset: 0.84 },
    { transform: 'rotate(0deg)' },
  ], { duration: 1050, easing: 'ease-in-out' }],

  bellClapper: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(-1.8px)', offset: 0.18 },
    { transform: 'translateX(1.8px)', offset: 0.36 },
    { transform: 'translateX(-1.2px)', offset: 0.54 },
    { transform: 'translateX(0.8px)', offset: 0.72 },
    { transform: 'translateX(0)' },
  ], { duration: 1050, delay: 45, easing: 'ease-in-out' }],

  recoil: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(1.09, 0.91)', offset: 0.2 },
    { transform: 'scale(0.97, 1.04)', offset: 0.55 },
    { transform: 'scale(1)' },
  ], { duration: 540, easing: EASE }],

  aperture: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(0.68)', offset: 0.2 },
    { transform: 'scale(1.12)', offset: 0.55 },
    { transform: 'scale(1)' },
  ], { duration: 520, easing: SPRING }],

  blink: () => [[
    { opacity: 1, transform: 'scale(1)' },
    { opacity: 0.15, transform: 'scale(2.1)', offset: 0.18 },
    { opacity: 1, transform: 'scale(0.85)', offset: 0.45 },
    { opacity: 1, transform: 'scale(1)' },
  ], { duration: 480, easing: 'ease-out' }],

  hop: () => [[
    { transform: 'translateY(0) scale(1, 1)' },
    { transform: 'translateY(0.5px) scale(1.1, 0.9)', offset: 0.16 },
    { transform: 'translateY(-3.2px) scale(0.94, 1.08)', offset: 0.45 },
    { transform: 'translateY(0.4px) scale(1.06, 0.94)', offset: 0.75 },
    { transform: 'translateY(0) scale(1, 1)' },
  ], { duration: 680, easing: EASE }],

  popUp: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(0.75)', offset: 0.2 },
    { transform: 'scaleY(1.12)', offset: 0.55 },
    { transform: 'scaleY(1)' },
  ], { duration: 620, easing: SPRING }],

  rocketLaunch: () => [[
    { transform: 'translate(0, 0)', opacity: 1 },
    { transform: 'translate(-0.4px, 0.8px)', opacity: 1, offset: 0.1 },
    { transform: 'translate(0.5px, 0.8px)', opacity: 1, offset: 0.18 },
    { transform: 'translate(0, -18px)', opacity: 0, offset: 0.48 },
    { transform: 'translate(0, 16px)', opacity: 0, offset: 0.52 },
    { transform: 'translate(0, -1.5px)', opacity: 1, offset: 0.84 },
    { transform: 'translate(0, 0)', opacity: 1 },
  ], { duration: 1150, easing: 'cubic-bezier(.45, 0, .25, 1)' }],

  flameFlicker: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(1.65)', offset: 0.25 },
    { transform: 'scaleY(0.85)', offset: 0.5 },
    { transform: 'scaleY(1.45)', offset: 0.75 },
    { transform: 'scaleY(1)' },
  ], { duration: 550, iterations: 2, easing: 'ease-in-out' }],

  ribbonPull: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(1.22) scaleX(0.92)', offset: 0.26 },
    { transform: 'scaleY(0.92) scaleX(1.05)', offset: 0.6 },
    { transform: 'scaleY(1.04)', offset: 0.82 },
    { transform: 'scaleY(1)' },
  ], { duration: 660, easing: EASE }],

  bubblePop: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(0.88)', offset: 0.14 },
    { transform: 'scale(1.12)', offset: 0.42 },
    { transform: 'scale(0.97)', offset: 0.7 },
    { transform: 'scale(1)' },
  ], { duration: 620, easing: SPRING }],

  dotWave1: () => [[
    { transform: 'translateY(0)' }, { transform: 'translateY(-2.4px)', offset: 0.35 }, { transform: 'translateY(0)' },
  ], { duration: 480, delay: 80, easing: EASE }],

  dotWave2: () => [[
    { transform: 'translateY(0)' }, { transform: 'translateY(-2.4px)', offset: 0.35 }, { transform: 'translateY(0)' },
  ], { duration: 480, delay: 180, easing: EASE }],

  dotWave3: () => [[
    { transform: 'translateY(0)' }, { transform: 'translateY(-2.4px)', offset: 0.35 }, { transform: 'translateY(0)' },
  ], { duration: 480, delay: 280, easing: EASE }],

  umbrellaOpen: () => [[
    { transform: 'scale(1, 1)' },
    { transform: 'scale(0.75, 1.15)', offset: 0.18 },
    { transform: 'scale(1.12, 0.94)', offset: 0.5 },
    { transform: 'scale(0.97, 1.03)', offset: 0.78 },
    { transform: 'scale(1, 1)' },
  ], { duration: 720, easing: SPRING }],

  gentleTilt: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(-10deg)', offset: 0.25 },
    { transform: 'rotate(8deg)', offset: 0.58 },
    { transform: 'rotate(-3deg)', offset: 0.82 },
    { transform: 'rotate(0deg)' },
  ], { duration: 840, easing: 'ease-in-out' }],

  keyTurn: () => [[
    { transform: 'rotate(0deg) translate(0, 0)' },
    { transform: 'rotate(-18deg) translate(1px, -1px)', offset: 0.25 },
    { transform: 'rotate(24deg) translate(-1px, 1px)', offset: 0.58 },
    { transform: 'rotate(-6deg)', offset: 0.82 },
    { transform: 'rotate(0deg)' },
  ], { duration: 860, easing: SPRING }],

  lidPop: () => [[
    { transform: 'translate(0, 0) rotate(0deg)' },
    { transform: 'translate(0, -3.2px) rotate(-18deg)', offset: 0.28 },
    { transform: 'translate(0, -3px) rotate(-15deg)', offset: 0.52 },
    { transform: 'translate(0, 0.6px) rotate(1deg)', offset: 0.78 },
    { transform: 'translate(0, 0) rotate(0deg)' },
  ], { duration: 860, easing: EASE }],

  boxSettle: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(1)', offset: 0.74 },
    { transform: 'scale(1.08, 0.92)', offset: 0.84 },
    { transform: 'scale(1)' },
  ], { duration: 860, easing: 'ease-out' }],

  windmillSpin: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(360deg)' },
  ], { duration: 1100, easing: 'cubic-bezier(.22, 1, .36, 1)' }],

  subtleSettle: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(1.04, 0.96)', offset: 0.45 },
    { transform: 'scale(1)' },
  ], { duration: 640, easing: EASE }],

  musicGroove: () => [[
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: 'translateY(-2.6px) rotate(-9deg)', offset: 0.22 },
    { transform: 'translateY(0.5px) rotate(2deg)', offset: 0.46 },
    { transform: 'translateY(-2px) rotate(8deg)', offset: 0.7 },
    { transform: 'translateY(0) rotate(0deg)' },
  ], { duration: 860, easing: 'ease-in-out' }],

  folderOpen: () => [[
    { transform: 'scaleY(1) skewX(0deg)' },
    { transform: 'scaleY(0.84) skewX(-8deg)', offset: 0.32 },
    { transform: 'scaleY(0.86) skewX(-6deg)', offset: 0.56 },
    { transform: 'scaleY(1.04) skewX(2deg)', offset: 0.82 },
    { transform: 'scaleY(1) skewX(0deg)' },
  ], { duration: 760, easing: EASE }],

  uploadArrow: () => [[
    { transform: 'translateY(0)', opacity: 1 },
    { transform: 'translateY(1.5px)', opacity: 1, offset: 0.16 },
    { transform: 'translateY(-10px)', opacity: 0, offset: 0.48 },
    { transform: 'translateY(8px)', opacity: 0, offset: 0.52 },
    { transform: 'translateY(-1px)', opacity: 1, offset: 0.82 },
    { transform: 'translateY(0)', opacity: 1 },
  ], { duration: 840, easing: EASE }],

  downloadArrow: () => [[
    { transform: 'translateY(0)' },
    { transform: 'translateY(-2.4px)', offset: 0.2 },
    { transform: 'translateY(2.6px)', offset: 0.52 },
    { transform: 'translateY(-0.6px)', offset: 0.78 },
    { transform: 'translateY(0)' },
  ], { duration: 680, easing: SPRING }],

  trayBounce: () => [[
    { transform: 'translateY(0)' },
    { transform: 'translateY(0)', offset: 0.48 },
    { transform: 'translateY(1.5px) scaleX(1.06)', offset: 0.64 },
    { transform: 'translateY(0)' },
  ], { duration: 680, easing: EASE }],

  clockMinute: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(360deg)' },
  ], { duration: 920, easing: 'cubic-bezier(.34, 1.25, .64, 1)' }],

  clockHour: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(30deg)' },
    { transform: 'rotate(0deg)' },
  ], { duration: 920, easing: EASE }],

  leafSway: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(-16deg)', offset: 0.24 },
    { transform: 'rotate(11deg)', offset: 0.54 },
    { transform: 'rotate(-5deg)', offset: 0.78 },
    { transform: 'rotate(0deg)' },
  ], { duration: 960, easing: 'ease-in-out' }],

  magnetPull: () => [[
    { transform: 'translateX(0) rotate(0deg)' },
    { transform: 'translateX(-1.5px) rotate(-6deg)', offset: 0.16 },
    { transform: 'translateX(2px) rotate(6deg)', offset: 0.34 },
    { transform: 'translateX(-1.5px) rotate(-4deg)', offset: 0.52 },
    { transform: 'translateX(1px) rotate(2deg)', offset: 0.72 },
    { transform: 'translateX(0) rotate(0deg)' },
  ], { duration: 680, easing: 'ease-in-out' }],

  cartRoll: () => [[
    { transform: 'translateX(0) rotate(0deg)' },
    { transform: 'translateX(-1.5px) rotate(-4deg)', offset: 0.16 },
    { transform: 'translateX(4.5px) rotate(4deg)', offset: 0.52 },
    { transform: 'translateX(-0.8px) rotate(-2deg)', offset: 0.8 },
    { transform: 'translateX(0) rotate(0deg)' },
  ], { duration: 840, easing: EASE }],

  wheelSpin: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(1px)', offset: 0.5 },
    { transform: 'translateX(0)' },
  ], { duration: 840 }],

  starPop: () => [[
    { transform: 'rotate(0deg) scale(1)' },
    { transform: 'rotate(-18deg) scale(0.84)', offset: 0.18 },
    { transform: 'rotate(144deg) scale(1.2)', offset: 0.62 },
    { transform: 'rotate(144deg) scale(0.95)', offset: 0.84 },
    { transform: 'rotate(144deg) scale(1)' },
  ], { duration: 820, easing: SPRING }],

  flapOpen: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(-0.75)', offset: 0.32 },
    { transform: 'scaleY(-0.65)', offset: 0.56 },
    { transform: 'scaleY(1.08)', offset: 0.84 },
    { transform: 'scaleY(1)' },
  ], { duration: 760, easing: EASE }],

  anchorDrop: () => [[
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: 'translateY(-2px) rotate(0deg)', offset: 0.15 },
    { transform: 'translateY(2.4px) rotate(10deg)', offset: 0.42 },
    { transform: 'translateY(0.5px) rotate(-8deg)', offset: 0.66 },
    { transform: 'translateY(0) rotate(3deg)', offset: 0.84 },
    { transform: 'translateY(0) rotate(0deg)' },
  ], { duration: 920, easing: 'ease-in-out' }],

  bulbGlow: () => [[
    { transform: 'scale(1)', opacity: 1 },
    { transform: 'scale(1.16)', opacity: 1, offset: 0.25 },
    { transform: 'scale(0.96)', opacity: 0.72, offset: 0.5 },
    { transform: 'scale(1.08)', opacity: 1, offset: 0.72 },
    { transform: 'scale(1)', opacity: 1 },
  ], { duration: 700, easing: SPRING }],

  bassBounce: () => [[
    { transform: 'scale(1, 1)' },
    { transform: 'scale(1.14, 0.9)', offset: 0.18 },
    { transform: 'scale(0.94, 1.08)', offset: 0.42 },
    { transform: 'scale(1.08, 0.95)', offset: 0.66 },
    { transform: 'scale(1, 1)' },
  ], { duration: 680, easing: EASE }],

  globeSpin: () => [[
    { transform: 'scaleX(1)' },
    { transform: 'scaleX(0.15)', offset: 0.35 },
    { transform: 'scaleX(-1)', offset: 0.68 },
    { transform: 'scaleX(1)' },
  ], { duration: 840, easing: 'ease-in-out' }],

  planeSend: () => [[
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    { transform: 'translate(-1.8px, 1.8px) scale(0.92)', opacity: 1, offset: 0.18 },
    { transform: 'translate(14px, -14px) scale(0.75)', opacity: 0, offset: 0.5 },
    { transform: 'translate(-12px, 12px) scale(0.8)', opacity: 0, offset: 0.54 },
    { transform: 'translate(1px, -1px) scale(1.04)', opacity: 1, offset: 0.84 },
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
  ], { duration: 960, easing: EASE }],

  confettiBurst: () => [[
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    { transform: 'translate(-2px, 2px) scale(0.5)', opacity: 0.3, offset: 0.14 },
    { transform: 'translate(2.5px, -2.5px) scale(1.22)', opacity: 1, offset: 0.52 },
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
  ], { duration: 760, easing: SPRING }],

  toggleSlide: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(8px)', offset: 0.35 },
    { transform: 'translateX(8px)', offset: 0.62 },
    { transform: 'translateX(0)' },
  ], { duration: 860, easing: SPRING }],

  trophyCheer: () => [[
    { transform: 'translateY(0) rotate(0deg) scale(1)' },
    { transform: 'translateY(0.5px) scale(1.08, 0.92)', offset: 0.14 },
    { transform: 'translateY(-3.5px) rotate(-10deg) scale(1.06)', offset: 0.36 },
    { transform: 'translateY(-3.5px) rotate(10deg) scale(1.06)', offset: 0.58 },
    { transform: 'translateY(0.5px) rotate(0deg) scale(1.06, 0.94)', offset: 0.82 },
    { transform: 'translateY(0) rotate(0deg) scale(1)' },
  ], { duration: 900, easing: 'ease-in-out' }],

  moonRock: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(-16deg)', offset: 0.32 },
    { transform: 'rotate(10deg)', offset: 0.68 },
    { transform: 'rotate(0deg)' },
  ], { duration: 920, easing: 'ease-in-out' }],

  twinkle: () => [[
    { transform: 'scale(1) rotate(0deg)', opacity: 1 },
    { transform: 'scale(0.2) rotate(45deg)', opacity: 0.2, offset: 0.25 },
    { transform: 'scale(1.45) rotate(90deg)', opacity: 1, offset: 0.6 },
    { transform: 'scale(1) rotate(90deg)', opacity: 1 },
  ], { duration: 820, easing: SPRING }],

  featherFloat: () => [[
    { transform: 'translate(0, 0) rotate(0deg)' },
    { transform: 'translate(1.5px, -2.5px) rotate(12deg)', offset: 0.3 },
    { transform: 'translate(-1.5px, -1px) rotate(-10deg)', offset: 0.62 },
    { transform: 'translate(0, 0) rotate(0deg)' },
  ], { duration: 980, easing: 'ease-in-out' }],

  flameDance: () => [[
    { transform: 'scale(1, 1) skewX(0deg)' },
    { transform: 'scale(0.94, 1.12) skewX(-5deg)', offset: 0.25 },
    { transform: 'scale(1.04, 0.95) skewX(4deg)', offset: 0.52 },
    { transform: 'scale(0.97, 1.08) skewX(-3deg)', offset: 0.76 },
    { transform: 'scale(1, 1) skewX(0deg)' },
  ], { duration: 880, easing: 'ease-in-out' }],

  pinDrop: () => [[
    { transform: 'translateY(0) scale(1)' },
    { transform: 'translateY(-4.5px) scale(1.06)', offset: 0.25 },
    { transform: 'translateY(1.2px) scale(1.1, 0.9)', offset: 0.56 },
    { transform: 'translateY(-0.8px) scale(0.98, 1.04)', offset: 0.78 },
    { transform: 'translateY(0) scale(1)' },
  ], { duration: 700, easing: EASE }],

  calcPress: () => [[
    { transform: 'scale(1) rotate(0deg)' },
    { transform: 'scale(0.92) rotate(-4deg)', offset: 0.18 },
    { transform: 'scale(1.06) rotate(3deg)', offset: 0.45 },
    { transform: 'scale(0.96) rotate(-2deg)', offset: 0.72 },
    { transform: 'scale(1) rotate(0deg)' },
  ], { duration: 640, easing: SPRING }],

  pageFlip: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(0.25)', offset: 0.32 },
    { transform: 'scaleY(1.08)', offset: 0.68 },
    { transform: 'scaleY(1)' },
  ], { duration: 660, easing: SPRING }],

  glassesPeek: () => [[
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: 'translateY(2.2px) rotate(-6deg)', offset: 0.32 },
    { transform: 'translateY(2px) rotate(4deg)', offset: 0.6 },
    { transform: 'translateY(0) rotate(0deg)' },
  ], { duration: 760, easing: EASE }],

  planeFly: () => [[
    { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
    { transform: 'translate(-1.5px, 1.5px) rotate(-6deg)', opacity: 1, offset: 0.18 },
    { transform: 'translate(13px, -13px) rotate(4deg)', opacity: 0, offset: 0.5 },
    { transform: 'translate(-12px, 12px) rotate(0deg)', opacity: 0, offset: 0.54 },
    { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
  ], { duration: 1020, easing: EASE }],

  balloonFloat: () => [[
    { transform: 'translateY(0) rotate(0deg)' },
    { transform: 'translateY(-3.5px) rotate(-8deg)', offset: 0.3 },
    { transform: 'translateY(-2.5px) rotate(7deg)', offset: 0.65 },
    { transform: 'translateY(0) rotate(0deg)' },
  ], { duration: 960, easing: 'ease-in-out' }],

  compassSpin: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(405deg)', offset: 0.62 },
    { transform: 'rotate(348deg)', offset: 0.8 },
    { transform: 'rotate(364deg)', offset: 0.92 },
    { transform: 'rotate(360deg)' },
  ], { duration: 1020, easing: 'ease-in-out' }],

  ghostFloat: () => [[
    { transform: 'translate(0, 0)', opacity: 1 },
    { transform: 'translate(-1.2px, -3px)', opacity: 0.65, offset: 0.3 },
    { transform: 'translate(1.4px, -1.2px)', opacity: 0.9, offset: 0.62 },
    { transform: 'translate(0, 0)', opacity: 1 },
  ], { duration: 1080, easing: 'ease-in-out' }],

  eyeBlink: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(0.1)', offset: 0.25 },
    { transform: 'scaleY(1.08)', offset: 0.58 },
    { transform: 'scaleY(1)' },
  ], { duration: 540, easing: EASE }],

  pupilGlance: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(1.6px)', offset: 0.55 },
    { transform: 'translateX(0)' },
  ], { duration: 680, easing: EASE }],

  handleLift: () => [[
    { transform: 'translateY(0)' },
    { transform: 'translateY(-1.8px)', offset: 0.32 },
    { transform: 'translateY(0)' },
  ], { duration: 640, easing: SPRING }],

  bookOpen: () => [[
    { transform: 'scaleX(1)' },
    { transform: 'scaleX(0.72)', offset: 0.32 },
    { transform: 'scaleX(1.06)', offset: 0.72 },
    { transform: 'scaleX(1)' },
  ], { duration: 720, easing: SPRING }],

  laptopOpen: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(0.2)', offset: 0.3 },
    { transform: 'scaleY(1.06)', offset: 0.72 },
    { transform: 'scaleY(1)' },
  ], { duration: 780, easing: SPRING }],

  phoneRing: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(-14deg)', offset: 0.14 },
    { transform: 'rotate(14deg)', offset: 0.28 },
    { transform: 'rotate(-12deg)', offset: 0.42 },
    { transform: 'rotate(10deg)', offset: 0.56 },
    { transform: 'rotate(-6deg)', offset: 0.72 },
    { transform: 'rotate(0deg)' },
  ], { duration: 760, easing: 'ease-in-out' }],

  dropSplash: () => [[
    { transform: 'translateY(0) scale(1, 1)' },
    { transform: 'translateY(-3.5px) scale(0.9, 1.12)', offset: 0.28 },
    { transform: 'translateY(1px) scale(1.18, 0.84)', offset: 0.58 },
    { transform: 'translateY(-0.5px) scale(0.96, 1.04)', offset: 0.8 },
    { transform: 'translateY(0) scale(1, 1)' },
  ], { duration: 760, easing: EASE }],

  lockSpring: () => [[
    { transform: 'translateY(0)' },
    { transform: 'translateY(-3px)', offset: 0.28 },
    { transform: 'translateY(-2.8px)', offset: 0.54 },
    { transform: 'translateY(0.6px)', offset: 0.78 },
    { transform: 'translateY(0)' },
  ], { duration: 840, easing: SPRING }],

  diamondLift: () => [[
    { transform: 'translateY(0) scale(1)' },
    { transform: 'translateY(-2.8px) scale(1.1)', offset: 0.38 },
    { transform: 'translateY(0.5px) scale(0.96)', offset: 0.74 },
    { transform: 'translateY(0) scale(1)' },
  ], { duration: 720, easing: SPRING }],

  facetGleam: () => [[
    { opacity: 1 }, { opacity: 0.35, offset: 0.38 }, { opacity: 1 },
  ], { duration: 720, easing: 'ease-in-out' }],

  megaRecoil: () => [[
    { transform: 'rotate(0deg) scale(1)' },
    { transform: 'rotate(-14deg) scale(1.08)', offset: 0.24 },
    { transform: 'rotate(6deg) scale(0.96)', offset: 0.6 },
    { transform: 'rotate(0deg) scale(1)' },
  ], { duration: 680, easing: SPRING }],

  wavePulse: () => [[
    { transform: 'translateX(0) scale(1)', opacity: 1 },
    { transform: 'translateX(2.2px) scale(1.3)', opacity: 0.25, offset: 0.45 },
    { transform: 'translateX(0) scale(1)', opacity: 1 },
  ], { duration: 680, easing: 'ease-out' }],

  boltZap: () => [[
    { transform: 'scale(1)', opacity: 1 },
    { transform: 'scale(1.22) translate(-0.8px, 0.8px)', opacity: 0.3, offset: 0.16 },
    { transform: 'scale(0.94) translate(0.8px, -0.8px)', opacity: 1, offset: 0.34 },
    { transform: 'scale(1.14)', opacity: 0.45, offset: 0.54 },
    { transform: 'scale(1)', opacity: 1 },
  ], { duration: 540, easing: 'ease-out' }],

  shieldImpact: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(0.88)', offset: 0.18 },
    { transform: 'scale(1.12)', offset: 0.48 },
    { transform: 'scale(0.97)', offset: 0.74 },
    { transform: 'scale(1)' },
  ], { duration: 640, easing: SPRING }],

  checkPop: () => [[
    { transform: 'scale(1)' },
    { transform: 'scale(0.5)', offset: 0.2 },
    { transform: 'scale(1.25)', offset: 0.56 },
    { transform: 'scale(1)' },
  ], { duration: 640, easing: SPRING }],

  sunSpin: () => [[
    { transform: 'rotate(0deg) scale(1)' },
    { transform: 'rotate(45deg) scale(1.1)', offset: 0.5 },
    { transform: 'rotate(90deg) scale(1)' },
  ], { duration: 860, easing: SPRING }],

  cloudDrift: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(-1.4px)', offset: 0.33 },
    { transform: 'translateX(1.4px)', offset: 0.66 },
    { transform: 'translateX(0)' },
  ], { duration: 1050, easing: 'ease-in-out' }],

  rainFall: () => [[
    { transform: 'translate(0, -1.5px)', opacity: 0 },
    { transform: 'translate(-0.5px, 0)', opacity: 1, offset: 0.25 },
    { transform: 'translate(-1.5px, 3.5px)', opacity: 0 },
  ], { duration: 520, iterations: 2, easing: 'linear' }],

  searchInspect: () => [[
    { transform: 'rotate(0deg) scale(1)' },
    { transform: 'rotate(-16deg) scale(1.12)', offset: 0.32 },
    { transform: 'rotate(12deg) scale(1.06)', offset: 0.68 },
    { transform: 'rotate(0deg) scale(1)' },
  ], { duration: 780, easing: SPRING }],

  gearTurn: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(90deg)' },
  ], { duration: 820, easing: SPRING }],

  steamRise: () => [[
    { transform: 'translateY(1px)', opacity: 0.2 },
    { transform: 'translateY(-1px)', opacity: 1, offset: 0.45 },
    { transform: 'translateY(-3.5px)', opacity: 0 },
  ], { duration: 650, iterations: 2, easing: 'ease-out' }],

  nudgeRight: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(-1.2px)', offset: 0.16 },
    { transform: 'translateX(3.2px)', offset: 0.48 },
    { transform: 'translateX(-0.6px)', offset: 0.78 },
    { transform: 'translateX(0)' },
  ], { duration: 620, easing: SPRING }],

  nudgeLeft: () => [[
    { transform: 'translateX(0)' },
    { transform: 'translateX(1.2px)', offset: 0.16 },
    { transform: 'translateX(-3.2px)', offset: 0.48 },
    { transform: 'translateX(0.6px)', offset: 0.78 },
    { transform: 'translateX(0)' },
  ], { duration: 620, easing: SPRING }],

  arrowDiag: () => [[
    { transform: 'translate(0, 0)' },
    { transform: 'translate(-1px, 1px)', offset: 0.18 },
    { transform: 'translate(3px, -3px)', offset: 0.5 },
    { transform: 'translate(0, 0)' },
  ], { duration: 640, easing: SPRING }],

  layerLift: () => [[
    { transform: 'translateY(0)' },
    { transform: 'translateY(-2.8px)', offset: 0.34 },
    { transform: 'translateY(0.6px)', offset: 0.72 },
    { transform: 'translateY(0)' },
  ], { duration: 680, easing: SPRING }],

  wrenchTurn: () => [[
    { transform: 'rotate(0deg)' },
    { transform: 'rotate(-22deg)', offset: 0.28 },
    { transform: 'rotate(16deg)', offset: 0.62 },
    { transform: 'rotate(-5deg)', offset: 0.84 },
    { transform: 'rotate(0deg)' },
  ], { duration: 820, easing: 'ease-in-out' }],

  penDraw: () => [[
    { transform: 'translate(0, 0) rotate(0deg)' },
    { transform: 'translate(1.5px, -1.5px) rotate(-10deg)', offset: 0.25 },
    { transform: 'translate(2.5px, 0.5px) rotate(6deg)', offset: 0.54 },
    { transform: 'translate(-0.5px, -0.5px) rotate(-4deg)', offset: 0.78 },
    { transform: 'translate(0, 0) rotate(0deg)' },
  ], { duration: 760, easing: 'ease-in-out' }],

  chartRise: () => [[
    { transform: 'scaleY(1)' },
    { transform: 'scaleY(0.65)', offset: 0.2 },
    { transform: 'scaleY(1.12)', offset: 0.58 },
    { transform: 'scaleY(1)' },
  ], { duration: 680, easing: SPRING }],

  barGrow1: () => [[
    { transform: 'scaleY(1)' }, { transform: 'scaleY(0.35)', offset: 0.2 }, { transform: 'scaleY(1.14)', offset: 0.6 }, { transform: 'scaleY(1)' },
  ], { duration: 620, delay: 0, easing: SPRING }],

  barGrow2: () => [[
    { transform: 'scaleY(1)' }, { transform: 'scaleY(0.35)', offset: 0.2 }, { transform: 'scaleY(1.14)', offset: 0.6 }, { transform: 'scaleY(1)' },
  ], { duration: 620, delay: 90, easing: SPRING }],

  barGrow3: () => [[
    { transform: 'scaleY(1)' }, { transform: 'scaleY(0.35)', offset: 0.2 }, { transform: 'scaleY(1.14)', offset: 0.6 }, { transform: 'scaleY(1)' },
  ], { duration: 620, delay: 180, easing: SPRING }],

  plugSnap: () => [[
    { transform: 'translateY(0)' },
    { transform: 'translateY(-2.4px)', offset: 0.24 },
    { transform: 'translateY(1.2px)', offset: 0.56 },
    { transform: 'translateY(0)' },
  ], { duration: 600, easing: SPRING }],

  copySlide: () => [[
    { transform: 'translate(0, 0)' },
    { transform: 'translate(2.4px, 2.4px)', offset: 0.35 },
    { transform: 'translate(-0.5px, -0.5px)', offset: 0.76 },
    { transform: 'translate(0, 0)' },
  ], { duration: 660, easing: SPRING }],
};

export function isReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Play an icon's spring motion on all matching [data-part] groups inside an <svg>. */
export function animateSvg(svg, icon) {
  if (!svg || !icon || !icon.motion || isReducedMotion()) return;
  if (typeof svg.querySelectorAll !== 'function') return;

  icon.motion.forEach(([part, preset]) => {
    const make = PRESETS[preset];
    if (!make) return;
    const nodes = svg.querySelectorAll(`[data-part="${part}"]`);
    nodes.forEach((el) => {
      if (typeof el.animate !== 'function') return;
      const [px, py] = (el.dataset.pivot || '12 12').split(' ').map(Number);
      el.style.transformBox = 'view-box';
      el.style.transformOrigin = `${px}px ${py}px`;
      if (typeof el.getAnimations === 'function') {
        el.getAnimations().forEach((a) => a.cancel());
      }
      const [kf, opts] = make();
      try {
        el.animate(kf, { fill: 'none', ...opts });
      } catch {
        // Ignore animation failures in unsupported environments.
      }
    });
  });
}

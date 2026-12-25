import type { DeviceData, FaceElementData } from '../data/schemas';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveFinishPalette(device: DeviceData): {
  top: string;
  front: string;
  side: string;
  stroke: string;
  labelInk: string;
  isDark: boolean;
} {
  const finish = device.faces?.front?.material?.finish;
  if (finish === 'sheetMetalBlack') {
    return {
      top: '#1e242c',
      front: '#14181e',
      side: '#0d1015',
      stroke: '#313946',
      labelInk: '#cbd5e1',
      isDark: true,
    };
  }
  if (finish === 'blackAnodized' || finish === 'darkAbsMatte') {
    return {
      top: '#242b36',
      front: '#181e26',
      side: '#10141a',
      stroke: '#364152',
      labelInk: '#cbd5e1',
      isDark: true,
    };
  }
  if (finish === 'whiteAbsMatte' || finish === 'whitePolycarbonate') {
    return {
      top: '#d5dbe3',
      front: '#bfc6d0',
      side: '#9ea7b4',
      stroke: '#7e8999',
      labelInk: '#1e293b',
      isDark: false,
    };
  }
  if (finish === 'brushedAluminium' || finish === 'galvanizedSteel') {
    return {
      top: '#9aa4b2',
      front: '#7b8696',
      side: '#5e6877',
      stroke: '#4b5563',
      labelInk: '#0f172a',
      isDark: false,
    };
  }
  // Category fallback when face material isn't explicitly set
  if (device.category === 'media-converter' || device.category === 'switch' || device.category === 'olt') {
    return {
      top: '#1f252e',
      front: '#151a21',
      side: '#0e1217',
      stroke: '#333d4b',
      labelInk: '#cbd5e1',
      isDark: true,
    };
  }
  if (device.category === 'onu' || device.category === 'access-point' || device.brand === 'mikrotik') {
    return {
      top: '#cfd6df',
      front: '#b6beca',
      side: '#949eab',
      stroke: '#778292',
      labelInk: '#1e293b',
      isDark: false,
    };
  }
  return {
    top: '#2d3541',
    front: '#1d242e',
    side: '#12171e',
    stroke: '#3e4857',
    labelInk: '#cbd5e1',
    isDark: true,
  };
}

function ledHex(color?: string): string {
  switch (color) {
    case 'amber':
      return '#f59e0b';
    case 'red':
      return '#ef4444';
    case 'blue':
      return '#38bdf8';
    case 'cyan':
      return '#22d3ee';
    case 'white':
      return '#e2e8f0';
    default:
      return '#22c55e';
  }
}

function renderFaceElementSvg(
  el: FaceElementData,
  fx: number,
  fy: number,
  scaleX: number,
  scaleY: number,
): string {
  const cx = fx + el.x * scaleX;
  const cy = fy + el.y * scaleY;
  const w = (el.w ?? 10) * scaleX;
  const h = (el.h ?? 8) * scaleY;
  const props = el.props ?? {};

  if (el.kind === 'led') {
    if (props.isRing) {
      const r = ((props.diameterMM ?? 36) / 2) * Math.min(scaleX, scaleY);
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${ledHex(props.ledColor)}" stroke-width="2.2" opacity="0.9"/>`;
    }
    const count = Math.max(1, props.portCount ?? 1);
    const pitch = (props.pitchMM ?? 4.5) * scaleX;
    const r = Math.max(1.2, Math.min(2.6, scaleX * 0.92));
    const fill = ledHex(props.ledColor);
    const items: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const lx = cx + (i - (count - 1) / 2) * pitch;
      items.push(
        `<circle cx="${lx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 1.45).toFixed(1)}" fill="#070a0f" stroke="#2c3543" stroke-width="0.6"/>` +
          `<circle cx="${lx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" opacity="0.95"/>`,
      );
    }
    if (props.labelText && count === 1) {
      const lbl = escapeXml(String(props.labelText).slice(0, 6));
      items.push(
        `<text x="${cx.toFixed(1)}" y="${(cy - r * 2.1).toFixed(1)}" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="${Math.max(4.8, Math.min(7, scaleY * 2.2)).toFixed(1)}">${lbl}</text>`,
      );
    }
    return items.join('');
  }

  if (el.kind === 'dip-switch') {
    const pins = Math.max(1, Math.min(6, Number(props.cols ?? 2)));
    const bw = Math.max(8, w);
    const bh = Math.max(6, h);
    const x0 = cx - bw / 2;
    const y0 = cy - bh / 2;
    const slotW = (bw * 0.8) / pins;
    const slots = Array.from({ length: pins }, (_, idx) => {
      const sx = x0 + bw * 0.1 + idx * slotW + slotW * 0.16;
      const isUp = Array.isArray(props.positions) ? Boolean(props.positions[idx]) : idx % 2 === 0;
      const knobY = isUp ? y0 + bh * 0.2 : y0 + bh * 0.52;
      return `<rect x="${sx.toFixed(1)}" y="${knobY.toFixed(1)}" width="${Math.max(1.6, slotW * 0.68).toFixed(1)}" height="${(bh * 0.28).toFixed(1)}" rx="0.4" fill="#e2e8f0"/>`;
    }).join('');
    return `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1" fill="#0d1117" stroke="#3a4556" stroke-width="0.8"/>${slots}`;
  }

  if (el.kind === 'button') {
    const r = Math.max(1.6, Math.min(4.2, Math.min(w, h) * 0.45));
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="#070a0f" stroke="#475569" stroke-width="0.7"/>`;
  }

  if (el.kind === 'lcd') {
    const x0 = cx - w / 2;
    const y0 = cy - h / 2;
    return `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.2" fill="#091f28" stroke="#38bdf8" stroke-width="0.8" opacity="0.9"/>`;
  }

  if (el.kind === 'port') {
    const subtype = props.subtype ?? 'rj45';
    const count = Math.max(1, props.portCount ?? 1);
    const rows = Math.max(1, props.rows ?? 1);
    const cols = Math.max(1, props.cols ?? Math.ceil(count / rows));
    const cellW = w / cols;
    const cellH = h / rows;
    const out: string[] = [];
    for (let i = 0; i < Math.min(count, 24); i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const px = cx - w / 2 + c * cellW;
      const py = cy - h / 2 + r * cellH;
      const pw = Math.max(4, cellW * 0.88);
      const ph = Math.max(4, cellH * 0.88);
      const ox = px + (cellW - pw) / 2;
      const oy = py + (cellH - ph) / 2;

      if (subtype === 'scUpc' || subtype === 'scApc' || subtype === 'pon-sc') {
        const housing = subtype === 'scApc' ? '#1a9c5b' : '#1e6bd6';
        out.push(
          `<rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="1.2" fill="#0a0d12" stroke="#334155" stroke-width="0.7"/>` +
            `<rect x="${(ox + pw * 0.14).toFixed(1)}" y="${(oy + ph * 0.14).toFixed(1)}" width="${(pw * 0.72).toFixed(1)}" height="${(ph * 0.72).toFixed(1)}" rx="0.8" fill="${housing}"/>` +
            `<circle cx="${(ox + pw / 2).toFixed(1)}" cy="${(oy + ph / 2).toFixed(1)}" r="${Math.max(1.2, Math.min(pw, ph) * 0.18).toFixed(1)}" fill="#d1d5db"/>`,
        );
      } else if (subtype === 'sfp' || subtype === 'sfpPlus' || subtype === 'sfp28' || subtype === 'qsfpPlus') {
        out.push(
          `<rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="1" fill="#070a0e" stroke="#94a3b8" stroke-width="1.2"/>` +
            `<rect x="${(ox + pw * 0.18).toFixed(1)}" y="${(oy + ph * 0.56).toFixed(1)}" width="${(pw * 0.64).toFixed(1)}" height="${Math.max(1.2, ph * 0.16).toFixed(1)}" fill="#14532d"/>`,
        );
      } else if (subtype === 'dc-barrel') {
        const dr = Math.max(3, Math.min(pw, ph) * 0.48);
        out.push(
          `<circle cx="${(ox + pw / 2).toFixed(1)}" cy="${(oy + ph / 2).toFixed(1)}" r="${dr.toFixed(1)}" fill="#11151b" stroke="#94a3b8" stroke-width="0.9"/>` +
            `<circle cx="${(ox + pw / 2).toFixed(1)}" cy="${(oy + ph / 2).toFixed(1)}" r="${(dr * 0.55).toFixed(1)}" fill="#040608"/>` +
            `<circle cx="${(ox + pw / 2).toFixed(1)}" cy="${(oy + ph / 2).toFixed(1)}" r="${(dr * 0.18).toFixed(1)}" fill="#d4a644"/>`,
        );
      } else if (subtype === 'usbA' || subtype === 'usbC') {
        out.push(
          `<rect x="${ox.toFixed(1)}" y="${(oy + ph * 0.2).toFixed(1)}" width="${pw.toFixed(1)}" height="${(ph * 0.6).toFixed(1)}" rx="1" fill="#090d14" stroke="#94a3b8" stroke-width="0.9"/>`,
        );
      } else {
        // RJ45 / console / RJ11 with subtle gold pin bar
        out.push(
          `<rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="1" fill="#070a0f" stroke="#8b95a5" stroke-width="1"/>` +
            `<rect x="${(ox + pw * 0.18).toFixed(1)}" y="${(oy + ph * 0.68).toFixed(1)}" width="${(pw * 0.64).toFixed(1)}" height="${Math.max(1.2, ph * 0.15).toFixed(1)}" fill="#d4a644" opacity="0.88"/>` +
            `<rect x="${(ox + pw * 0.34).toFixed(1)}" y="${(oy + ph * 0.08).toFixed(1)}" width="${(pw * 0.32).toFixed(1)}" height="${Math.max(1.2, ph * 0.18).toFixed(1)}" fill="#030507"/>`,
        );
      }
    }
    if (props.labelText && count <= 2 && w >= 12) {
      const lbl = escapeXml(String(props.labelText).slice(0, 9));
      out.push(
        `<text x="${cx.toFixed(1)}" y="${(cy - h / 2 - 2.6).toFixed(1)}" text-anchor="middle" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="${Math.max(4.6, Math.min(7.2, scaleY * 2.3)).toFixed(1)}">${lbl}</text>`,
      );
    }
    return out.join('');
  }

  return '';
}

export function buildDeviceThumbnailSvg(
  device: DeviceData,
  width = 360,
  height = 180,
  theme: 'dark' | 'light' = 'dark',
): string {
  const isLight = theme === 'light';
  const pal = resolveFinishPalette(device);
  const isAp = device.category === 'access-point';
  const isRack = device.formFactor === '1U' || device.formFactor === '2U' || device.formFactor === '3U';
  const isMc = device.category === 'media-converter';
  const vbW = 360;
  const vbH = 180;
  const shadowFill = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.52)';
  const apShadowFill = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(0,0,0,0.45)';
  const strokeColor = isLight && !pal.isDark ? '#64748b' : pal.stroke;
  const labelColor = isLight && !pal.isDark ? '#0f172a' : pal.labelInk;

  let chassisMarkup = '';

  if (isAp) {
    chassisMarkup = `
      <ellipse cx="180" cy="118" rx="82" ry="26" fill="${apShadowFill}" />
      <ellipse cx="180" cy="100" rx="84" ry="26" fill="${pal.side}" stroke="${strokeColor}" stroke-width="1.2" />
      <ellipse cx="180" cy="88" rx="84" ry="26" fill="${pal.top}" stroke="${strokeColor}" stroke-width="1" />
      <ellipse cx="180" cy="88" rx="34" ry="10.5" fill="none" stroke="${isLight ? '#0e7490' : '#38bdf8'}" stroke-width="2.1" opacity="0.88" />
    `;
  } else {
    const rawW = isMc
      ? 198
      : Math.max(126, Math.min(246, device.dimensionsMM.width * 0.56));
    const rawH = isMc
      ? 56
      : isRack
        ? Math.max(34, Math.min(58, device.dimensionsMM.height * 0.8))
        : Math.max(38, Math.min(64, device.dimensionsMM.height * 1.12));
    const cx = 172;
    const cy = 98;
    const x0 = cx - rawW / 2;
    const y0 = cy - rawH / 2 + 12;
    const x1 = x0 + rawW;
    const y1 = y0 + rawH;
    const skewX = isRack ? 28 : 42;
    const skewY = isRack ? -24 : -34;

    const shadow = `<polygon points="${(x0 - 6).toFixed(1)},${(y1 + 5).toFixed(1)} ${(x1 + 8).toFixed(1)},${(y1 + 5).toFixed(1)} ${(x1 + skewX + 10).toFixed(1)},${(y1 + skewY + 10).toFixed(1)} ${(x0 + skewX - 4).toFixed(1)},${(y1 + skewY + 10).toFixed(1)}" fill="${shadowFill}" />`;

    const ears = isRack
      ? `
        <rect x="${(x0 - 11).toFixed(1)}" y="${(y0 + 1).toFixed(1)}" width="11" height="${(rawH - 2).toFixed(1)}" rx="1.5" fill="${pal.side}" stroke="${strokeColor}" stroke-width="1"/>
        <rect x="${x1.toFixed(1)}" y="${(y0 + 1).toFixed(1)}" width="11" height="${(rawH - 2).toFixed(1)}" rx="1.5" fill="${pal.side}" stroke="${strokeColor}" stroke-width="1"/>
        <circle cx="${(x0 - 5.5).toFixed(1)}" cy="${(y0 + 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
        <circle cx="${(x0 - 5.5).toFixed(1)}" cy="${(y1 - 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
        <circle cx="${(x1 + 5.5).toFixed(1)}" cy="${(y0 + 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
        <circle cx="${(x1 + 5.5).toFixed(1)}" cy="${(y1 - 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
      `
      : '';

    const topFace = `<polygon points="${x0.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y0.toFixed(1)} ${(x1 + skewX).toFixed(1)},${(y0 + skewY).toFixed(1)} ${(x0 + skewX).toFixed(1)},${(y0 + skewY).toFixed(1)}" fill="${pal.top}" stroke="${strokeColor}" stroke-width="1"/>`;
    const sideFace = `<polygon points="${x1.toFixed(1)},${y0.toFixed(1)} ${(x1 + skewX).toFixed(1)},${(y0 + skewY).toFixed(1)} ${(x1 + skewX).toFixed(1)},${(y1 + skewY).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}" fill="${pal.side}" stroke="${strokeColor}" stroke-width="1"/>`;
    const frontFace = `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${rawW.toFixed(1)}" height="${rawH.toFixed(1)}" rx="1.8" fill="${pal.front}" stroke="${strokeColor}" stroke-width="1.2"/>`;

    // Side ventilation slots if present or on media converters
    const sideHasVents =
      isMc || (device.faces?.right?.elements.some((e) => e.kind === 'vent') ?? false);
    const sideVents = sideHasVents
      ? Array.from({ length: 6 }, (_, i) => {
          const t = 0.16 + i * 0.125;
          const vx = x1 + t * skewX;
          const vy0 = y0 + t * skewY + rawH * 0.24;
          const vy1 = vy0 + rawH * 0.52;
          return `<line x1="${vx.toFixed(1)}" y1="${vy0.toFixed(1)}" x2="${vx.toFixed(1)}" y2="${vy1.toFixed(1)}" stroke="#05070a" stroke-width="2.1" stroke-linecap="round"/>`;
        }).join('')
      : '';

    // Subtle top corner screws for compact sheet-metal units
    const topScrews = isMc
      ? [
          [x0 + 14 + skewX * 0.16, y0 + skewY * 0.16],
          [x1 - 14 + skewX * 0.16, y0 + skewY * 0.16],
          [x0 + 14 + skewX * 0.84, y0 + skewY * 0.84],
          [x1 - 14 + skewX * 0.84, y0 + skewY * 0.84],
        ]
          .map(
            ([sx, sy]) =>
              `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="1.9" fill="#64748b" stroke="#0f172a" stroke-width="0.6"/>`,
          )
          .join('')
      : '';

    const frontFaceData = device.faces?.front;
    let faceDetails = '';
    if (frontFaceData && frontFaceData.elements.length > 0) {
      const scaleX = rawW / frontFaceData.widthMM;
      const scaleY = rawH / frontFaceData.heightMM;
      faceDetails = frontFaceData.elements
        .map((el) => renderFaceElementSvg(el, x0, y0, scaleX, scaleY))
        .join('');
    } else {
      const drawCount = Math.min(12, Math.max(2, device.ports.length + device.slots.length));
      const padX = 24;
      const step = (rawW - padX * 2) / Math.max(1, drawCount);
      const portW = Math.max(6, Math.min(12, step * 0.72));
      const portH = Math.max(8, Math.min(15, rawH * 0.36));
      faceDetails = Array.from({ length: drawCount }, (_, idx) => {
        const px = x0 + padX + idx * step;
        return `<rect x="${px.toFixed(1)}" y="${(y0 + (rawH - portH) / 2).toFixed(1)}" width="${portW.toFixed(1)}" height="${portH.toFixed(1)}" rx="1" fill="#070a0f" stroke="#64748b" stroke-width="0.9"/>`;
      }).join('');
    }

    const brandTag = escapeXml(
      device.brand === 'generic' ? 'REF DESIGN' : device.brand.toUpperCase(),
    );
    const modelTag = escapeXml(device.model.replace(/\s*\(reference design\)/i, '').slice(0, 22));
    const topLabel = isMc
      ? `<text x="${(x0 + rawW * 0.45 + skewX * 0.5).toFixed(1)}" y="${(y0 + skewY * 0.48).toFixed(1)}" text-anchor="middle" fill="${labelColor}" opacity="0.62" font-family="ui-monospace, monospace" font-size="8.2" font-weight="600">${modelTag}</text>` +
        `<text x="${(x0 + rawW * 0.45 + skewX * 0.5).toFixed(1)}" y="${(y0 + skewY * 0.25).toFixed(1)}" text-anchor="middle" fill="${isLight ? '#475569' : '#64748b'}" opacity="0.72" font-family="ui-monospace, monospace" font-size="6.4">${brandTag}</text>`
      : '';

    chassisMarkup = `${shadow}${ears}${topFace}${topScrews}${topLabel}${sideFace}${sideVents}${frontFace}${faceDetails}`;
  }

  const studioDefs = isLight
    ? `
    <radialGradient id="studio" cx="50%" cy="44%" r="58%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.78"/>
      <stop offset="68%" stop-color="#E2E8F0" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#CBD5E1" stop-opacity="0.18"/>
    </radialGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#E8EDF4"/>
      <stop offset="100%" stop-color="#DCE3EE"/>
    </linearGradient>`
    : `
    <radialGradient id="studio" cx="50%" cy="44%" r="58%">
      <stop offset="0%" stop-color="#1e293b" stop-opacity="0.45"/>
      <stop offset="70%" stop-color="#0f172a" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#070a10" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0f1520"/>
      <stop offset="100%" stop-color="#090d14"/>
    </linearGradient>`;
  const gridStroke = isLight ? 'rgba(15,23,42,0.085)' : 'rgba(148,163,184,0.06)';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${vbW} ${vbH}">
  <defs>${studioDefs}
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <rect width="100%" height="100%" fill="url(#studio)"/>
  <g stroke="${gridStroke}" stroke-width="1">
    <line x1="0" y1="142" x2="${vbW}" y2="142"/>
    <line x1="0" y1="162" x2="${vbW}" y2="162"/>
    <line x1="60" y1="126" x2="0" y2="180"/>
    <line x1="120" y1="126" x2="80" y2="180"/>
    <line x1="180" y1="126" x2="180" y2="180"/>
    <line x1="240" y1="126" x2="280" y2="180"/>
    <line x1="300" y1="126" x2="${vbW}" y2="180"/>
  </g>
  ${chassisMarkup}
</svg>`;
}

export function buildDeviceThumbnailDataUrl(
  device: DeviceData,
  theme: 'dark' | 'light' = 'dark',
): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildDeviceThumbnailSvg(device, 360, 180, theme))}`;
}

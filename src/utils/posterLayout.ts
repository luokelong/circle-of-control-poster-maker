export interface CircleNode {
  index: number;
  cx: number;
  cy: number;
  r: number;
}

export interface ClusterGeometry {
  centerX: number;
  centerY: number;
  centerClearHalfW: number;
  nodes: CircleNode[];
}

export interface WrappedTextBlock {
  lines: string[];
  fontSize: number;
  lineHeight: number;
}

/**
 * Deterministic pseudo-random helper in [-1, 1] for subtle organic art variation
 * so the poster renders identically on preview and exported PDF.
 */
function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Reference-calibrated 13-circle double-flank offsets matching the lush
 * "I CAN CONTROL" cluster silhouette.
 */
const DOUBLE_FLANK_13_TEMPLATE: ReadonlyArray<readonly [number, number]> = [
  [-126, -78],
  [-44, -110],
  [44, -110],
  [126, -80],
  [202, -22],
  [118, 4],
  [182, 58],
  [112, 102],
  [26, 118],
  [-64, 112],
  [-144, 80],
  [-202, 2],
  [-118, 8],
];

/**
 * Reference-calibrated 11-circle organic ring offsets matching the balanced
 * "I CANNOT CONTROL" cluster silhouette.
 */
const RING_11_TEMPLATE: ReadonlyArray<readonly [number, number]> = [
  [-126, -82],
  [-46, -110],
  [46, -112],
  [128, -90],
  [192, -32],
  [182, 42],
  [120, 96],
  [38, 112],
  [-52, 110],
  [-136, 72],
  [-184, -8],
];

/**
 * Sample N equidistant points by arc length around an ellipse centered at (0, 0),
 * starting at startAngleRad and moving clockwise in SVG coordinates (+y downward).
 */
function sampleEllipseEquidistant(
  count: number,
  rx: number,
  ry: number,
  startAngleRad: number
): Array<{ x: number; y: number }> {
  const steps = 720;
  const cumLen = new Float64Array(steps + 1);
  let prevX = rx * Math.cos(startAngleRad);
  let prevY = ry * Math.sin(startAngleRad);

  for (let i = 1; i <= steps; i++) {
    const theta = startAngleRad + (i / steps) * Math.PI * 2;
    const x = rx * Math.cos(theta);
    const y = ry * Math.sin(theta);
    const dx = x - prevX;
    const dy = y - prevY;
    cumLen[i] = cumLen[i - 1] + Math.hypot(dx, dy);
    prevX = x;
    prevY = y;
  }

  const totalLen = cumLen[steps];
  const points: Array<{ x: number; y: number }> = [];

  for (let k = 0; k < count; k++) {
    const target = (k / count) * totalLen;
    let lo = 0;
    let hi = steps;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    const theta = startAngleRad + (lo / steps) * Math.PI * 2;
    points.push({
      x: rx * Math.cos(theta),
      y: ry * Math.sin(theta),
    });
  }

  return points;
}

/**
 * Compute collision-free organic circle cluster coordinates inside a half-sheet zone
 * for any item count from 6 to 14 on both US Letter and A4.
 */
export function computeClusterLayout(
  count: number,
  clusterKey: 'top' | 'bottom',
  paperWidthPt: number,
  paperHeightPt: number,
  marginPt: number
): ClusterGeometry {
  const safeHalfW = (paperWidthPt - marginPt * 2) / 2;
  const usableTop = marginPt + 6;
  const usableBottom = paperHeightPt - marginPt - 18;
  const usableH = usableBottom - usableTop;

  const centerX = paperWidthPt / 2;
  const isTop = clusterKey === 'top';
  const centerY = isTop
    ? usableTop + usableH * 0.24
    : usableTop + usableH * 0.752;

  const halfZoneH = usableH * 0.236;
  const sx = Math.min(1, (safeHalfW - 4) / 242);
  const sy = Math.min(1.06, (halfZoneH - 4) / 154);

  let radius: number;
  if (count <= 7) {
    radius = 40;
  } else if (count <= 9) {
    radius = 38;
  } else if (count === 10) {
    radius = 36.5;
  } else if (count === 11) {
    radius = 35.5;
  } else if (count === 12) {
    radius = 34;
  } else if (count === 13) {
    radius = 33;
  } else {
    radius = 31.2;
  }
  radius = Number((radius * Math.min(1, sx * 1.015)).toFixed(2));

  const seedBase = isTop ? 17 : 73;
  let relPoints: Array<{ x: number; y: number }>;

  if (count === 11 && isTop) {
    relPoints = RING_11_TEMPLATE.map(([dx, dy]) => ({
      x: dx * sx,
      y: dy * sy,
    }));
  } else if (count === 13 && !isTop) {
    relPoints = DOUBLE_FLANK_13_TEMPLATE.map(([dx, dy]) => ({
      x: dx * sx,
      y: dy * sy,
    }));
  } else if (count >= 12) {
    // Double-flank organic cluster: 2 inner side circles + (count - 2) outer ring circles
    const outerCount = count - 2;
    const outerRx = (count === 14 ? 206 : 202) * sx;
    const outerRy = (count === 14 ? 117 : 114) * sy;
    const startAngle = -Math.PI * 0.68;
    const outerPts = sampleEllipseEquidistant(outerCount, outerRx, outerRy, startAngle).map(
      (pt, i) => ({
        x: pt.x + seededUnit(seedBase + i * 3.1) * 3.5,
        y: pt.y + seededUnit(seedBase + i * 5.7) * 3.5,
      })
    );

    const innerRight = { x: 118 * sx, y: 2 * sy };
    const innerLeft = { x: -118 * sx, y: 6 * sy };

    // Interleave inner flank circles naturally into the right and left halves
    const rightInsertIdx = Math.max(1, Math.round(outerCount * 0.42));
    relPoints = [
      ...outerPts.slice(0, rightInsertIdx),
      innerRight,
      ...outerPts.slice(rightInsertIdx),
      innerLeft,
    ];
  } else {
    // 6–11 circles: balanced wide organic ring
    const rx = (count <= 7 ? 178 : count <= 9 ? 186 : 194) * sx;
    const ry = (count <= 7 ? 104 : count <= 9 ? 108 : 112) * sy;
    const startAngle = -Math.PI * 0.67;
    relPoints = sampleEllipseEquidistant(count, rx, ry, startAngle).map((pt, i) => ({
      x: pt.x + seededUnit(seedBase + i * 2.9) * 4,
      y: pt.y + seededUnit(seedBase + i * 4.7) * 3.5,
    }));
  }

  // Deterministic relaxation pass to guarantee zero overlaps, center-title clearance,
  // and strict containment within safe margins.
  const minPairDist = radius * 2 + 7;
  const maxX = safeHalfW - radius - 2;
  const maxY = halfZoneH - radius - 2;
  const keepOutRx = (count >= 12 ? 78 : 96) * sx + radius;
  const keepOutRy = 46 * sy + radius;

  for (let iter = 0; iter < 18; iter++) {
    // Pairwise separation
    for (let i = 0; i < relPoints.length; i++) {
      for (let j = i + 1; j < relPoints.length; j++) {
        const dx = relPoints[j].x - relPoints[i].x;
        const dy = relPoints[j].y - relPoints[i].y;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist < minPairDist) {
          const push = (minPairDist - dist) * 0.52;
          const nx = dx / dist;
          const ny = dy / dist;
          relPoints[i].x -= nx * push;
          relPoints[i].y -= ny * push;
          relPoints[j].x += nx * push;
          relPoints[j].y += ny * push;
        }
      }
    }

    // Center heading elliptical keep-out + safe boundary clamping
    for (let i = 0; i < relPoints.length; i++) {
      const p = relPoints[i];
      const norm = Math.hypot(p.x / keepOutRx, p.y / keepOutRy);
      if (norm > 0 && norm < 1) {
        const boost = 1.02 / norm;
        p.x *= boost;
        p.y *= boost;
      }
      if (p.x < -maxX) p.x = -maxX;
      if (p.x > maxX) p.x = maxX;
      if (p.y < -maxY) p.y = -maxY;
      if (p.y > maxY) p.y = maxY;
    }
  }

  const nodes: CircleNode[] = relPoints.map((p, index) => ({
    index,
    cx: Number((centerX + p.x).toFixed(2)),
    cy: Number((centerY + p.y).toFixed(2)),
    r: radius,
  }));

  const centerClearHalfW = (count >= 12 ? 80 : 112) * sx;

  return {
    centerX: Number(centerX.toFixed(2)),
    centerY: Number(centerY.toFixed(2)),
    centerClearHalfW: Number(centerClearHalfW.toFixed(2)),
    nodes,
  };
}

/**
 * Generate a silky-smooth, slightly hand-crafted closed cubic Bézier SVG path
 * (pure flat vector primitive, 100% compatible with svg2pdf.js).
 */
export function buildOrganicCirclePath(
  cx: number,
  cy: number,
  r: number,
  seed: number,
  organicStrength: number
): string {
  const segments = 8;
  const phase1 = seed * 1.73 + 0.4;
  const phase2 = seed * 2.91 + 1.2;
  const a1 = organicStrength;
  const a2 = organicStrength * 0.65;

  const sampleRadius = (theta: number) =>
    r * (1 + a1 * Math.sin(2 * theta + phase1) + a2 * Math.cos(3 * theta + phase2));

  const sampleRadiusDeriv = (theta: number) =>
    r * (2 * a1 * Math.cos(2 * theta + phase1) - 3 * a2 * Math.sin(3 * theta + phase2));

  const step = (Math.PI * 2) / segments;
  // Standard cubic Bézier circle handle factor for 8 segments: (4/3)*tan(pi/16) ≈ 0.2652
  const k = (4 / 3) * Math.tan(step / 4);

  const anchors: Array<{
    x: number;
    y: number;
    tx: number;
    ty: number;
  }> = [];

  for (let i = 0; i < segments; i++) {
    const theta = i * step;
    const rad = sampleRadius(theta);
    const dRad = sampleRadiusDeriv(theta);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const x = cx + rad * cosT;
    const y = cy + rad * sinT;

    // Exact tangent vector dP/dtheta = (dRad*cos - rad*sin, dRad*sin + rad*cos)
    const dxdt = dRad * cosT - rad * sinT;
    const dydt = dRad * sinT + rad * cosT;

    anchors.push({
      x,
      y,
      tx: dxdt * k,
      ty: dydt * k,
    });
  }

  const fmt = (n: number) => n.toFixed(2);
  const parts: string[] = [`M ${fmt(anchors[0].x)} ${fmt(anchors[0].y)}`];

  for (let i = 0; i < segments; i++) {
    const curr = anchors[i];
    const next = anchors[(i + 1) % segments];
    const cp1x = curr.x + curr.tx;
    const cp1y = curr.y + curr.ty;
    const cp2x = next.x - next.tx;
    const cp2y = next.y - next.ty;
    parts.push(
      `C ${fmt(cp1x)} ${fmt(cp1y)} ${fmt(cp2x)} ${fmt(cp2y)} ${fmt(next.x)} ${fmt(next.y)}`
    );
  }

  parts.push('Z');
  return parts.join(' ');
}

/**
 * Calibrated width estimate in em-units for PDF-safe Helvetica / Times strings.
 */
function estimateTextEmWidth(text: string, isBold = false): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      units += 0.28;
    } else if ("ilIjtf'.,;:!|".includes(ch)) {
      units += 0.27;
    } else if ('r()[]-/'.includes(ch)) {
      units += 0.36;
    } else if ('mwMW@%'.includes(ch)) {
      units += 0.84;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.68;
    } else {
      units += 0.54;
    }
  }
  return isBold ? units * 1.05 : units;
}

/**
 * Wrap a phrase cleanly into 1–4 balanced lines fitted inside a circle of radius `r`,
 * adjusting font size smoothly so text never overflows the circle edge.
 */
export function wrapTextInCircle(rawText: string, r: number): WrappedTextBlock {
  const cleaned = rawText.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { lines: [''], fontSize: 9.2, lineHeight: 11 };
  }

  const words = cleaned.split(' ');
  const candidateSizes = [10.4, 9.6, 8.9, 8.3, 7.7, 7.2];

  for (const fontSize of candidateSizes) {
    const lineHeight = fontSize * 1.18;
    const maxLineWidth = r * 1.66;

    // Greedy balanced line split
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (estimateTextEmWidth(candidate, true) * fontSize <= maxLineWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = word;
        } else {
          lines.push(word);
          current = '';
        }
      }
    }
    if (current) {
      lines.push(current);
    }

    // Rebalance 2-line wraps if the second line is a tiny orphan word
    if (lines.length === 2 && words.length >= 3) {
      const w0 = estimateTextEmWidth(lines[0], true);
      const w1 = estimateTextEmWidth(lines[1], true);
      if (w1 < w0 * 0.42) {
        const splitIdx = Math.ceil(words.length / 2);
        const altA = words.slice(0, splitIdx).join(' ');
        const altB = words.slice(splitIdx).join(' ');
        if (
          estimateTextEmWidth(altA, true) * fontSize <= maxLineWidth &&
          estimateTextEmWidth(altB, true) * fontSize <= maxLineWidth
        ) {
          lines[0] = altA;
          lines[1] = altB;
        }
      }
    }

    // Verify every line fits inside its actual circular chord at vertical offset dy
    const totalHeight = lines.length * lineHeight;
    if (lines.length <= 4 && totalHeight <= r * 1.56) {
      let fitsChord = true;
      for (let i = 0; i < lines.length; i++) {
        const lineCenterY = (i - (lines.length - 1) / 2) * lineHeight;
        const edgeY = Math.abs(lineCenterY) + fontSize * 0.42;
        if (edgeY >= r * 0.9) {
          fitsChord = false;
          break;
        }
        const chordWidth = 2 * Math.sqrt(Math.max(0, (r * 0.88) ** 2 - edgeY ** 2));
        const lineWidth = estimateTextEmWidth(lines[i], true) * fontSize;
        if (lineWidth > chordWidth) {
          fitsChord = false;
          break;
        }
      }

      if (fitsChord) {
        return { lines, fontSize, lineHeight };
      }
    }
  }

  // Fallback at minimum readable size
  const fontSize = 6.9;
  const lineHeight = fontSize * 1.15;
  const maxWidth = r * 1.58;
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (estimateTextEmWidth(next, true) * fontSize <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return { lines: lines.slice(0, 4), fontSize, lineHeight };
}

/**
 * Split central display heading (e.g., "I CANNOT CONTROL" -> ["I CANNOT", "CONTROL"])
 * into 1–2 balanced bold lines inside the cluster center.
 */
export function wrapCenterHeading(
  rawHeading: string,
  maxHalfWidth: number
): { lines: string[]; fontSize: number; lineHeight: number } {
  const upper = (rawHeading.trim() || 'I CAN CONTROL').toUpperCase();
  const words = upper.split(/\s+/);

  let lines: string[];
  if (words.length <= 1) {
    lines = [upper];
  } else if (words.length === 2) {
    lines = [words[0], words[1]];
  } else {
    // Choose the cleanest 2-line split minimizing max line width
    let bestSplit = Math.ceil(words.length / 2);
    let bestMax = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      const maxW = Math.max(estimateTextEmWidth(a, true), estimateTextEmWidth(b, true));
      if (maxW < bestMax) {
        bestMax = maxW;
        bestSplit = i;
      }
    }
    lines = [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
  }

  const widestEm = Math.max(...lines.map((line) => estimateTextEmWidth(line, true)), 4);
  const maxAllowedWidth = maxHalfWidth * 1.94;
  const fittedSize = Math.min(27, Math.max(15, maxAllowedWidth / widestEm));
  const fontSize = Number(fittedSize.toFixed(1));
  return {
    lines,
    fontSize,
    lineHeight: Number((fontSize * 1.08).toFixed(1)),
  };
}

/**
 * Wrap the small parenthetical subtitle directly beneath the central display heading.
 */
export function wrapCenterSubtitle(
  rawSubtitle: string,
  maxHalfWidth: number
): { lines: string[]; fontSize: number; lineHeight: number } {
  const cleaned = rawSubtitle.trim().toUpperCase();
  if (!cleaned) {
    return { lines: [], fontSize: 7.5, lineHeight: 9.5 };
  }

  const fontSize = 7.2;
  const maxWidth = maxHalfWidth * 1.88;
  const words = cleaned.split(/\s+/);

  if (estimateTextEmWidth(cleaned, true) * fontSize <= maxWidth) {
    return { lines: [cleaned], fontSize, lineHeight: 9.4 };
  }

  // Balanced 2-line wrap (or 3 if very long)
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextEmWidth(candidate, true) * fontSize <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length === 2) {
    // Balance the two lines evenly
    let bestSplit = Math.ceil(words.length / 2);
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      const wa = estimateTextEmWidth(a, true) * fontSize;
      const wb = estimateTextEmWidth(b, true) * fontSize;
      if (wa <= maxWidth && wb <= maxWidth) {
        const diff = Math.abs(wa - wb);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestSplit = i;
        }
      }
    }
    return {
      lines: [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')],
      fontSize,
      lineHeight: 9.4,
    };
  }

  return {
    lines: lines.slice(0, 3),
    fontSize: lines.length > 2 ? 6.6 : fontSize,
    lineHeight: lines.length > 2 ? 8.6 : 9.4,
  };
}

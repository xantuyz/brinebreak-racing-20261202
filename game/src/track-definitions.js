// BRINEBREAK track definitions: three saltworks circuits with memorable silhouettes.
// One job: turn control points into a dense centreline with lengths, checkpoints
// and the finish straight, so physics, AI and rendering all agree on the road.
import { ROAD_WIDTH, TRACK_BOUNDS } from './config.js';

function sampleClosedCatmullRom(control, samplesPerSegment) {
  const points = [];
  const n = control.length;
  for (let i = 0; i < n; i++) {
    const p0 = control[(i - 1 + n) % n];
    const p1 = control[i];
    const p2 = control[(i + 1) % n];
    const p3 = control[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      points.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return points;
}

function buildTrackDefinition(name, tagline, control, width, hairpinS, finishAnchor) {
  let points = sampleClosedCatmullRom(control, 14);
  // Rotate the centreline so index 0 (the finish line) sits on a straight.
  if (finishAnchor) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    points.forEach((point, i) => {
      const d = Math.hypot(point.x - finishAnchor.x, point.y - finishAnchor.y);
      if (d < bestDistance) {
        bestDistance = d;
        bestIndex = i;
      }
    });
    points = [...points.slice(bestIndex), ...points.slice(0, bestIndex)];
  }
  const cum = [0];
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[points.length];
  const checkpoints = [0.25, 0.5, 0.75].map((fraction) => {
    let index = 0;
    while (index < points.length - 1 && cum[index + 1] < fraction * length) index++;
    return index;
  });
  // Braking markers sit 90 px before each sharp corner, as three white bars.
  const brakingMarkers = checkpoints.map((index) => {
    const at = (index - 14 + points.length) % points.length;
    return { index: at, x: points[at].x, y: points[at].y };
  });
  return {
    name,
    tagline,
    points,
    cum,
    length,
    lengthMetres: Math.round(length / 3),
    width,
    checkpoints,
    hairpinS,
    brakingMarkers,
    bounds: TRACK_BOUNDS,
  };
}

// Crescent Works: a thick crescent. The top arc bows out, the bottom arc
// bows the same way, so the loop tapers to sharp tips left and right with a
// clear inward bite along the bottom.
export function buildCrescentWorks() {
  return buildTrackDefinition(
    'Crescent Works',
    'The crescent — one long outer sweeper, one inner hairpin.',
    [
      { x: 250, y: 400 },
      { x: 300, y: 250 },
      { x: 450, y: 165 },
      { x: 640, y: 150 },
      { x: 830, y: 170 },
      { x: 960, y: 250 },
      { x: 1010, y: 400 },
      { x: 950, y: 500 },
      { x: 800, y: 470 },
      { x: 620, y: 445 },
      { x: 450, y: 470 },
      { x: 320, y: 500 },
    ],
    ROAD_WIDTH,
    0.2,
    { x: 620, y: 445 },
  );
}

// Gatejaw: a crab claw. Two blunt lobes around a deep central notch;
// two stop-and-launch hairpins joined by short straights.
export function buildGatejaw() {
  return buildTrackDefinition(
    'Gatejaw',
    'The claw — two lobes, a deep notch, hairpins that launch you.',
    [
      { x: 300, y: 235 },
      { x: 430, y: 165 },
      { x: 600, y: 152 },
      { x: 770, y: 165 },
      { x: 915, y: 230 },
      { x: 995, y: 330 },
      { x: 955, y: 435 },
      { x: 855, y: 485 },
      { x: 765, y: 420 },
      { x: 690, y: 310 },
      { x: 640, y: 275 },
      { x: 590, y: 310 },
      { x: 515, y: 420 },
      { x: 425, y: 485 },
      { x: 325, y: 435 },
      { x: 275, y: 330 },
    ],
    ROAD_WIDTH,
    0.3,
    { x: 600, y: 152 },
  );
}

// Switchfin: a lightning bolt closed by a wide return arc. Three alternating
// corners, one decreasing-radius, one long recovery sweeper.
export function buildSwitchfin() {
  return buildTrackDefinition(
    'Switchfin',
    'The bolt — alternating corners, one shrinking, one long sweeper.',
    [
      { x: 300, y: 205 },
      { x: 500, y: 168 },
      { x: 690, y: 255 },
      { x: 615, y: 355 },
      { x: 810, y: 330 },
      { x: 975, y: 415 },
      { x: 905, y: 535 },
      { x: 710, y: 560 },
      { x: 755, y: 470 },
      { x: 565, y: 480 },
      { x: 420, y: 560 },
      { x: 285, y: 470 },
      { x: 360, y: 355 },
    ],
    ROAD_WIDTH,
    0.35,
    { x: 500, y: 168 },
  );
}

export function allTrackDefinitions() {
  return [buildCrescentWorks(), buildGatejaw(), buildSwitchfin()];
}

// Nearest centreline sample to a world point: index, distance and distance-along-track.
export function nearestTrackSample(track, x, y) {
  let bestIndex = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < track.points.length; i++) {
    const point = track.points[i];
    const dx = point.x - x;
    const dy = point.y - y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
  return { index: bestIndex, distance: Math.sqrt(bestDistance), s: track.cum[bestIndex] };
}

// Heading of the centreline at a sample index, in radians.
export function trackHeadingAt(track, index) {
  const a = track.points[index];
  const b = track.points[(index + 1) % track.points.length];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

// Centreline point a given distance ahead of a sample index (wraps).
export function trackPointAhead(track, index, distanceAhead) {
  const target = track.cum[index] + distanceAhead;
  const wrapped = ((target % track.length) + track.length) % track.length;
  let i = 0;
  while (i < track.points.length - 1 && track.cum[i + 1] < wrapped) i++;
  return { point: track.points[i], index: i, s: wrapped };
}

// Curvature ahead: the heading change over the next stretch, radians per pixel.
export function trackCurvatureAhead(track, index, distanceAhead) {
  const now = trackHeadingAt(track, index);
  const ahead = trackPointAhead(track, index, distanceAhead);
  let change = trackHeadingAt(track, ahead.index) - now;
  while (change > Math.PI) change -= 2 * Math.PI;
  while (change < -Math.PI) change += 2 * Math.PI;
  return Math.abs(change) / Math.max(1, distanceAhead);
}

// Worst curvature in the next stretch: the sharpest 60 px window ahead.
// A short window keeps a hairpin from being diluted by the straight after it.
export function trackMaxCurvatureAhead(track, index, aheadPx, windowPx = 60) {
  const n = track.points.length;
  const stepPx = track.length / n;
  const windowSamples = Math.max(2, Math.round(windowPx / stepPx));
  const aheadSamples = Math.round(aheadPx / stepPx);
  let max = 0;
  for (let s = 0; s <= aheadSamples; s += 2) {
    const i = (index + s) % n;
    const a = trackHeadingAt(track, i);
    const b = trackHeadingAt(track, (i + windowSamples) % n);
    let change = b - a;
    while (change > Math.PI) change -= 2 * Math.PI;
    while (change < -Math.PI) change += 2 * Math.PI;
    max = Math.max(max, Math.abs(change) / windowPx);
  }
  return max;
}

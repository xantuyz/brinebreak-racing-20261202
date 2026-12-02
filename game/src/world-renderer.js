// BRINEBREAK world renderer: saltworks scenery, the circuit and the cars.
// One job: paint everything that sits in the world (HUD lives elsewhere).
import { PALETTE } from './config.js';

function traceCentreline(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.points[0].x, track.points[0].y);
  for (let i = 1; i < track.points.length; i++) ctx.lineTo(track.points[i].x, track.points[i].y);
  ctx.closePath();
}

function drawBrinePonds(ctx) {
  // Big turquoise evaporation ponds, one pink crystalliser, flat and bright
  // so the dark road reads against them at any size.
  ctx.fillStyle = PALETTE.brineBright;
  ctx.beginPath();
  ctx.ellipse(640, 395, 470, 265, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.brineDeep;
  ctx.beginPath();
  ctx.ellipse(640, 395, 400, 205, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.pondPink;
  ctx.beginPath();
  ctx.ellipse(930, 540, 150, 78, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(300, 200, 120, 62, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawSaltPilesAndWheel(ctx) {
  // White salt piles outside the road.
  ctx.fillStyle = PALETTE.salt;
  const piles = [
    [170, 620, 52], [1120, 170, 46], [1085, 610, 58], [205, 130, 40], [640, 640, 44],
  ];
  for (const [x, y, r] of piles) {
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x, y - r * 0.9);
    ctx.lineTo(x + r, y);
    ctx.closePath();
    ctx.fill();
  }
  // The giant sluice wheel: the landmark that says saltworks, not generic track.
  ctx.save();
  ctx.translate(1055, 480);
  ctx.strokeStyle = '#5A4632';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 52, Math.sin(a) * 52);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRoadSurface(ctx, track) {
  // Cream kerb first (wider), then the dark causeway, then a bright edge
  // so the road silhouette survives shrinking to 384 px.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.kerb;
  ctx.lineWidth = track.width + 10;
  traceCentreline(ctx, track);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.roadEdge;
  ctx.lineWidth = track.width + 2;
  traceCentreline(ctx, track);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.road;
  ctx.lineWidth = track.width;
  traceCentreline(ctx, track);
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,242,209,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  traceCentreline(ctx, track);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawBrakingMarkers(ctx, track) {
  // Three shrinking white bars + an amber corner marker before each corner.
  for (const marker of track.brakingMarkers) {
    ctx.save();
    ctx.translate(marker.x, marker.y);
    ctx.fillStyle = PALETTE.salt;
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(-14 + i * 10, -3, 6, 6);
    }
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.arc(22, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFinishLine(ctx, track) {
  // Chequered stripe across the road at s = 0, under a timing gantry.
  const a = track.points[0];
  const b = track.points[1];
  const heading = Math.atan2(b.y - a.y, b.x - a.x);
  const sideX = -Math.sin(heading);
  const sideY = Math.cos(heading);
  const half = track.width / 2;
  const rows = 2;
  const cols = 8;
  const cellW = (half * 2) / cols;
  const cellH = 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = a.x + sideX * (-half + c * cellW) + Math.cos(heading) * (r * cellH - cellH);
      const y = a.y + sideY * (-half + c * cellW) + Math.sin(heading) * (r * cellH - cellH);
      ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#111111';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(heading);
      ctx.fillRect(0, 0, cellH + 1, cellW + 1);
      ctx.restore();
    }
  }
  // Gantry posts + beam over the line.
  ctx.fillStyle = '#3A4A58';
  ctx.fillRect(a.x + sideX * -half - 6, a.y + sideY * -half - 6, 8, 34);
  ctx.fillRect(a.x + sideX * half - 2, a.y + sideY * half - 6, 8, 34);
  ctx.fillStyle = PALETTE.amber;
  ctx.fillRect(a.x + sideX * -half - 6, a.y + sideY * -half - 8, half * 2 + 12, 7);
}

// One car, top-down, silhouette first: length, width and nose tell the model.
export function drawDistinctCarSilhouette(ctx, car) {
  const spec = car.spec;
  const halfLength = spec.length / 2;
  const halfWidth = spec.width / 2;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Soft shadow offset down-right.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(-halfLength + 3, -halfWidth + 4, spec.length, spec.width, 5);
  ctx.fill();
  // Exposed dark wheels: four of them, the first thing that says "car".
  ctx.fillStyle = '#101418';
  const wheelW = 9;
  const wheelH = 5;
  for (const [wx, wy] of [
    [halfLength - 9, -halfWidth - 1],
    [halfLength - 9, halfWidth - wheelH + 1],
    [-halfLength + 2, -halfWidth - 1],
    [-halfLength + 2, halfWidth - wheelH + 1],
  ]) {
    ctx.fillRect(wx, wy, wheelW, wheelH);
  }
  // Body: flat opaque colour, two-tone shading.
  ctx.fillStyle = spec.color;
  ctx.beginPath();
  if (spec.nose === 'pointed') {
    ctx.moveTo(halfLength + 6, 0);
    ctx.lineTo(halfLength - 4, -halfWidth);
    ctx.lineTo(-halfLength, -halfWidth);
    ctx.lineTo(-halfLength, halfWidth);
    ctx.lineTo(halfLength - 4, halfWidth);
  } else if (spec.nose === 'hex') {
    ctx.moveTo(halfLength, 0);
    ctx.lineTo(halfLength - 7, -halfWidth);
    ctx.lineTo(-halfLength + 5, -halfWidth);
    ctx.lineTo(-halfLength, 0);
    ctx.lineTo(-halfLength + 5, halfWidth);
    ctx.lineTo(halfLength - 7, halfWidth);
  } else {
    ctx.roundRect(-halfLength, -halfWidth, spec.length, spec.width, 4);
  }
  ctx.closePath();
  ctx.fill();
  // Nose stripe in the secondary colour.
  ctx.fillStyle = spec.secondary;
  ctx.fillRect(halfLength - 12, -halfWidth + 3, 5, spec.width - 6);
  // Windscreen, facing the nose.
  ctx.fillStyle = '#101F2B';
  ctx.beginPath();
  ctx.roundRect(halfLength - 20, -halfWidth + 4, 7, spec.width - 8, 2);
  ctx.fill();
  // Sluice carries twin pressure tanks on its wide rear deck.
  if (spec.model === 'sluice') {
    ctx.fillStyle = '#E9DEFF';
    ctx.beginPath();
    ctx.arc(-halfLength + 7, -halfWidth / 2, 4, 0, Math.PI * 2);
    ctx.arc(-halfLength + 7, halfWidth / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // White roof number.
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -1, 0);
  ctx.restore();
  // Player outline + YOU pennant, always on top.
  if (car.isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-halfLength - 3, -halfWidth - 3, spec.length + 6, spec.width + 6, 6);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(car.x, car.y - halfWidth - 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', 0, 0);
    ctx.restore();
  }
  // Pressure segments behind the car + boost exhaust glow.
  if (car.pressure > 0 || car.boostTime > 0) {
    const backX = car.x - Math.cos(car.angle) * (halfLength + 14);
    const backY = car.y - Math.sin(car.angle) * (halfLength + 14);
    ctx.save();
    ctx.translate(backX, backY);
    ctx.rotate(car.angle);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = car.pressure > i / 3 ? PALETTE.amber : 'rgba(255,255,255,0.25)';
      ctx.fillRect(-18 + i * 13, -3, 12, 7);
    }
    ctx.restore();
  }
  if (car.boostTime > 0) {
    ctx.save();
    ctx.strokeStyle = PALETTE.amber;
    ctx.lineWidth = 3;
    const backX = car.x - Math.cos(car.angle) * (halfLength + 2);
    const backY = car.y - Math.sin(car.angle) * (halfLength + 2);
    for (const offset of [-6, 6]) {
      const ox = -Math.sin(car.angle) * offset;
      const oy = Math.cos(car.angle) * offset;
      ctx.beginPath();
      ctx.moveTo(backX + ox, backY + oy);
      ctx.lineTo(backX - Math.cos(car.angle) * 22 + ox, backY - Math.sin(car.angle) * 22 + oy);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// The whole world, in paint order: water, scenery, road, finish, cars.
export function drawSaltworksCircuit(ctx, state) {
  ctx.fillStyle = PALETTE.night;
  ctx.fillRect(0, 0, 1280, 720);
  drawBrinePonds(ctx);
  drawSaltPilesAndWheel(ctx);
  drawRoadSurface(ctx, state.track);
  drawBrakingMarkers(ctx, state.track);
  drawFinishLine(ctx, state.track);
  // Title of the place, small, bottom-left, off the road.
  ctx.fillStyle = 'rgba(255,242,209,0.75)';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('BRINEBREAK — SALTWORKS CUP', 24, 700);
  for (const car of state.cars) drawDistinctCarSilhouette(ctx, car);
}

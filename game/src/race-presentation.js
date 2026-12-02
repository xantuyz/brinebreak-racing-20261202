// BRINEBREAK race presentation: HUD, skid marks, particles, results.
// One job: everything drawn on top of the world that tells the race story.
import { PALETTE, TOTAL_LAPS } from './config.js';
import { formatRaceTime } from './race-director.js';
import { pxPerSecondToKmh } from './driving-physics.js';

export function createPresentationState() {
  return {
    skidMarks: [],
    dust: [],
    sparks: [],
  };
}

// Paired tyre trails, kept six seconds, fading out.
export function drawTyreTrails(ctx, presentation, car, dt) {
  if (car.sliding || car.sparkTime > 0) {
    const backX = car.x - Math.cos(car.angle) * (car.spec.length / 2 - 4);
    const backY = car.y - Math.sin(car.angle) * (car.spec.length / 2 - 4);
    const sideX = -Math.sin(car.angle);
    const sideY = Math.cos(car.angle);
    for (const offset of [-car.spec.width / 2 + 3, car.spec.width / 2 - 3]) {
      presentation.skidMarks.push({
        x: backX + sideX * offset,
        y: backY + sideY * offset,
        age: 0,
      });
    }
    if (presentation.skidMarks.length > 900) presentation.skidMarks.splice(0, presentation.skidMarks.length - 900);
  }
  if (car.sliding) {
    presentation.dust.push({
      x: car.x - Math.cos(car.angle) * car.spec.length / 2,
      y: car.y - Math.sin(car.angle) * car.spec.length / 2,
      age: 0,
      size: 5 + Math.random() * 6,
    });
  }
  if (car.sparkTime > 0) {
    presentation.sparks.push({
      x: car.x,
      y: car.y,
      age: 0,
      angle: Math.random() * Math.PI * 2,
    });
  }
  for (const mark of presentation.skidMarks) mark.age += dt;
  presentation.skidMarks = presentation.skidMarks.filter((mark) => mark.age < 6);
  for (const puff of presentation.dust) puff.age += dt;
  presentation.dust = presentation.dust.filter((puff) => puff.age < 0.9);
  for (const spark of presentation.sparks) spark.age += dt;
  presentation.sparks = presentation.sparks.filter((spark) => spark.age < 0.4);
}

export function paintTyreTrailsAndParticles(ctx, presentation) {
  ctx.save();
  for (const mark of presentation.skidMarks) {
    ctx.fillStyle = `rgba(10,14,18,${0.55 * (1 - mark.age / 6)})`;
    ctx.beginPath();
    ctx.arc(mark.x, mark.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const puff of presentation.dust) {
    ctx.fillStyle = `rgba(255,242,209,${0.5 * (1 - puff.age / 0.9)})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.size * (0.6 + puff.age), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const spark of presentation.sparks) {
    ctx.strokeStyle = `rgba(255,184,77,${1 - spark.age / 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(spark.x, spark.y);
    ctx.lineTo(spark.x + Math.cos(spark.angle) * 16, spark.y + Math.sin(spark.angle) * 16);
    ctx.stroke();
  }
  ctx.restore();
}

function hudPanel(ctx, x, y, width, height) {
  ctx.fillStyle = 'rgba(11,20,28,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,242,209,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// The race instruments, exactly where the study puts them.
export function drawRaceInstruments(ctx, state) {
  const player = state.cars.find((car) => car.isPlayer);
  const speedKmh = Math.round(pxPerSecondToKmh(Math.hypot(player.velocityX, player.velocityY)));
  ctx.textBaseline = 'alphabetic';
  // Position (24,20) 176x100: big number, small "/6".
  hudPanel(ctx, 24, 20, 176, 100);
  ctx.fillStyle = PALETTE.hudText;
  ctx.textAlign = 'left';
  ctx.font = 'bold 76px sans-serif';
  ctx.fillText(String(player.place), 40, 96);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('/6', 108, 96);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(255,242,209,0.7)';
  ctx.fillText('POSITION', 40, 40);
  // Lap counter (224,20) 224x100.
  hudPanel(ctx, 224, 20, 224, 100);
  ctx.fillStyle = 'rgba(255,242,209,0.7)';
  ctx.font = '26px sans-serif';
  ctx.fillText('LAP', 244, 48);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(`${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 244, 104);
  // Race timer (492,24) 240x88.
  hudPanel(ctx, 492, 24, 240, 88);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatRaceTime(state.raceTime).slice(0, 8), 612, 66);
  ctx.fillStyle = 'rgba(255,242,209,0.7)';
  ctx.font = '24px sans-serif';
  ctx.fillText('TIME', 612, 98);
  ctx.textAlign = 'left';
  // Track name (760,28) 248x76: shrink the font until the name fits, never clip.
  hudPanel(ctx, 760, 28, 248, 76);
  ctx.fillStyle = PALETTE.hudText;
  const trackName = state.track.name.toUpperCase();
  let nameSize = 30;
  ctx.font = `bold ${nameSize}px sans-serif`;
  while (nameSize > 20 && ctx.measureText(trackName).width > 216) {
    nameSize -= 1;
    ctx.font = `bold ${nameSize}px sans-serif`;
  }
  ctx.fillText(trackName, 776, 62);
  ctx.fillStyle = 'rgba(255,242,209,0.7)';
  ctx.font = '20px sans-serif';
  ctx.fillText(player.lap >= TOTAL_LAPS && state.green ? 'FINAL LAP' : state.track.tagline.split('—')[0].trim().slice(0, 20), 776, 90);
  // Speed (1032,20) 224x100.
  hudPanel(ctx, 1032, 20, 224, 100);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 76px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(speedKmh), 1180, 96);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('KM/H', 1240, 96);
  ctx.textAlign = 'left';
  // Boost indicator under the speed panel.
  if (player.boostTime > 0) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST', 1144, 148);
    ctx.textAlign = 'left';
  }
  // Temporary race message, centre (640,126), 40 px, max 1.2 s.
  if (state.message) {
    ctx.fillStyle = 'rgba(11,20,28,0.85)';
    const width = ctx.measureText(state.message).width + 48;
    ctx.beginPath();
    ctx.roundRect(640 - width / 2, 100, width, 52, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, 640, 138);
    ctx.textAlign = 'left';
  }
  // Control hint, bottom-left, fades after the first launch.
  if (state.screen === 'title' || state.screen === 'countdown' || state.raceTime < 6) {
    ctx.fillStyle = 'rgba(255,242,209,0.8)';
    ctx.font = '20px sans-serif';
    ctx.fillText('Arrows / WASD drive · Space handbrake · R restart · P pause', 24, 680);
  }
}

// Five-light start gantry, centred above the track.
export function drawStartLights(ctx, state) {
  if (state.screen !== 'countdown') return;
  const centreX = 640;
  const centreY = 300;
  ctx.fillStyle = 'rgba(11,20,28,0.9)';
  ctx.beginPath();
  ctx.roundRect(centreX - 170, centreY - 46, 340, 92, 10);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < state.lightsLit ? '#FF3B30' : '#3A4A58';
    ctx.beginPath();
    ctx.arc(centreX - 128 + i * 64, centreY, 24, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Title screen: the game name, the three cars, the three tracks, the keys.
export function drawTitleScreen(ctx, state, selection) {
  ctx.fillStyle = 'rgba(11,20,28,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = PALETTE.brineBright;
  ctx.font = 'bold 92px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BRINEBREAK', 640, 150);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '28px sans-serif';
  ctx.fillText('Three saltworks racers. Brake early. Slide. Burst out.', 640, 195);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('PICK YOUR CAR — press 1, 2 or 3', 640, 260);
  const cars = [
    ['1', 'NEEDLE', '#FF695F', '136 km/h · steady slide'],
    ['2', 'LATCH', '#E3EE65', '124 km/h · quick turn-in'],
    ['3', 'SLUICE', '#AD8BFF', '130 km/h · fastest slide'],
  ];
  cars.forEach(([key, name, color, blurb], i) => {
    const x = 340 + i * 300;
    const selected = selection.carIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,242,209,0.18)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.roundRect(x - 130, 285, 260, 110, 10);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = PALETTE.hudText;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - 45, 305, 90, 26, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${key} · ${name}`, x, 360);
    ctx.font = '19px sans-serif';
    ctx.fillStyle = 'rgba(255,242,209,0.75)';
    ctx.fillText(blurb, x, 384);
  });
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('PICK YOUR TRACK — press Q, W or E', 640, 450);
  const tracks = ['CRESCENT WORKS', 'GATEJAW', 'SWITCHFIN'];
  tracks.forEach((name, i) => {
    const x = 340 + i * 300;
    const selected = selection.trackIndex === i;
    ctx.fillStyle = selected ? PALETTE.amber : 'rgba(255,242,209,0.6)';
    ctx.font = selected ? 'bold 24px sans-serif' : '24px sans-serif';
    ctx.fillText(`${'QWE'[i]} · ${name}`, x, 490);
  });
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('Press SPACE to start — 3 laps, 6 cars', 640, 570);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(255,242,209,0.75)';
  ctx.fillText('Arrows / WASD drive · Space handbrake · Mouse: hold left to drive toward the cursor', 640, 606);
  ctx.fillText('Slide 12–32° to charge pressure — straighten out to burst. Salt shoulder slows you; rails spark.', 640, 634);
  ctx.textAlign = 'left';
}

// Results panel: six places, times, gaps, best lap. (380,180) 520x350.
export function drawFinishResults(ctx, results, playerBestLap) {
  ctx.fillStyle = 'rgba(11,20,28,0.93)';
  ctx.beginPath();
  ctx.roundRect(380, 180, 520, 350, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SALTWORKS CUP — RESULTS', 640, 228);
  ctx.textAlign = 'left';
  ctx.font = '30px sans-serif';
  results.forEach((row, i) => {
    const y = 272 + i * 40;
    ctx.fillStyle = row.color;
    ctx.fillRect(404, y - 22, 26, 26);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(row.number), 417, y - 4);
    ctx.textAlign = 'left';
    ctx.fillStyle = row.isPlayer ? '#FFFFFF' : PALETTE.hudText;
    ctx.font = row.isPlayer ? 'bold 30px sans-serif' : '30px sans-serif';
    const label = `${row.place}. ${row.model}${row.isPlayer ? ' (YOU)' : ''}`;
    ctx.fillText(label, 444, y);
    ctx.textAlign = 'right';
    ctx.font = '26px sans-serif';
    ctx.fillStyle = 'rgba(255,242,209,0.85)';
    ctx.fillText(row.time === 'RACING' ? 'RACING' : `${row.time}  ${row.gap}`, 876, y);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = 'rgba(255,242,209,0.75)';
  ctx.font = '22px sans-serif';
  ctx.fillText(`Your best lap: ${playerBestLap}   ·   Press R to race again`, 404, 516);
}

// BRINEBREAK race director: grid, countdown, checkpoints, laps, results.
// One job: decide where every car stands and when the race is over.
import { FIXED_STEP, TOTAL_LAPS } from './config.js';
import { nearestTrackSample, trackHeadingAt } from './track-definitions.js';

export const COUNTDOWN_LIGHTS = 5;
export const COUNTDOWN_SECONDS_PER_LIGHT = 0.5;

export function createRaceState(track, cars) {
  return {
    track,
    cars,
    screen: 'title',
    raceTime: 0,
    countdownTime: 0,
    lightsLit: 0,
    green: false,
    message: '',
    messageTime: 0,
    results: null,
    playerFinishedAt: null,
    overTime: 0,
  };
}

// Six marked grid slots, two rows of three, behind the finish line.
export function placeCarsOnGrid(state) {
  const track = state.track;
  const startIndex = 0;
  const heading = trackHeadingAt(track, startIndex);
  const backX = Math.cos(heading);
  const backY = Math.sin(heading);
  const sideX = -backY;
  const sideY = backX;
  state.cars.forEach((car, i) => {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const behind = 46 + row * 52;
    const lateral = (col - 1) * 26;
    const index = (startIndex - Math.round(behind / 6) + track.points.length * 2) % track.points.length;
    const point = track.points[index];
    car.x = point.x + sideX * lateral;
    car.y = point.y + sideY * lateral;
    car.angle = heading;
    car.velocityX = 0;
    car.velocityY = 0;
    car.progress = -behind;
    car.lastS = track.cum[index];
    car.lap = 1;
    car.nextCheckpoint = 1;
    car.finished = false;
    car.finishTime = null;
    car.bestLap = null;
    car.lapStartTime = 0;
    car.lastLapTime = null;
    car.pressure = 0;
    car.boostTime = 0;
    car.lapStartTime = 0;
  });
}

export function startRaceCountdown(state) {
  placeCarsOnGrid(state);
  state.screen = 'countdown';
  state.raceTime = 0;
  state.countdownTime = 0;
  state.lightsLit = 0;
  state.green = false;
  state.results = null;
  state.playerFinishedAt = null;
  state.overTime = 0;
  showRaceMessage(state, 'BRINEBREAK', 1.2);
}

// Advance the five-light gantry. Returns true on the step the lights go out.
export function advanceRaceCountdown(state, dt = FIXED_STEP) {
  state.countdownTime += dt;
  const lit = Math.min(COUNTDOWN_LIGHTS, Math.floor(state.countdownTime / COUNTDOWN_SECONDS_PER_LIGHT) + 1);
  state.lightsLit = lit;
  if (state.countdownTime >= COUNTDOWN_LIGHTS * COUNTDOWN_SECONDS_PER_LIGHT) {
    state.green = true;
    state.screen = 'racing';
    state.raceTime = 0;
    for (const car of state.cars) car.lapStartTime = 0;
    showRaceMessage(state, 'GO!', 1.0);
    return true;
  }
  return false;
}

// A finish-line crossing only counts after the checkpoints, in order.
export function validateFinishLineCrossing(car, state) {
  const track = state.track;
  const sample = nearestTrackSample(track, car.x, car.y);
  const s = sample.s;
  // Advance progress along the track, wrapped so lap changes read cleanly.
  let delta = s - car.lastS;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  car.progress += delta;
  car.lastS = s;
  // Checkpoint gates: quarters of the lap, in order.
  const checkpointS = track.checkpoints[car.nextCheckpoint - 1];
  if (car.nextCheckpoint <= 3 && Math.abs(((s - checkpointS + track.length * 1.5) % track.length) - track.length / 2) < track.length * 0.02) {
    car.nextCheckpoint++;
  }
  // Finish: near s = 0, moving forward, all checkpoints passed, and the car
  // has actually travelled most of a lap since the last crossing.
  if (car.nextCheckpoint > 3 && s < track.length * 0.02 && car.progress > track.length * 0.85) {
    completeLapForCar(car, state);
  }
  return sample;
}

function completeLapForCar(car, state) {
  const lapTime = state.raceTime - car.lapStartTime;
  car.lastLapTime = lapTime;
  if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lapStartTime = state.raceTime;
  car.progress = 0;
  car.nextCheckpoint = 1;
  if (car.lap >= TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = state.raceTime;
    if (car.isPlayer) {
      state.playerFinishedAt = state.raceTime;
      showRaceMessage(state, 'FINISH!', 1.2);
    }
  } else {
    car.lap++;
    if (car.isPlayer) {
      showRaceMessage(state, car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}/${TOTAL_LAPS}`, 1.2);
    }
  }
}

// Rank by laps completed, then progress along the current lap.
export function rankRacePositions(state) {
  const ranked = [...state.cars].sort((a, b) => {
    const lapsA = a.finished ? TOTAL_LAPS + 1 : a.lap;
    const lapsB = b.finished ? TOTAL_LAPS + 1 : b.lap;
    if (lapsA !== lapsB) return lapsB - lapsA;
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    return b.progress - a.progress;
  });
  ranked.forEach((car, i) => {
    car.place = i + 1;
  });
  return ranked;
}

export function showRaceMessage(state, text, seconds) {
  state.message = text;
  state.messageTime = seconds;
}

export function tickRaceMessage(state, dt = FIXED_STEP) {
  if (state.messageTime > 0) {
    state.messageTime -= dt;
    if (state.messageTime <= 0) state.message = '';
  }
}

export function formatRaceTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(3).padStart(6, '0')}`;
}

export function buildFinishResults(state) {
  const ranked = rankRacePositions(state);
  return ranked.map((car) => ({
    place: car.place,
    number: car.number,
    model: car.spec.name,
    color: car.spec.color,
    isPlayer: car.isPlayer,
    time: car.finished ? formatRaceTime(car.finishTime) : 'RACING',
    gap: car.finished && car.place > 1 && ranked[0].finishTime !== null
      ? `+${(car.finishTime - ranked[0].finishTime).toFixed(3)}`
      : car.finished ? '—' : '—',
    bestLap: car.bestLap === null ? '—' : formatRaceTime(car.bestLap),
  }));
}

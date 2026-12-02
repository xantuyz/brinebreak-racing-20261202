// BRINEBREAK opponent drivers: five AI racers on the same rules as the player.
// One job: steer, brake and pace each rival so the field stays close all race.
import { FIXED_STEP, PACE_ADJUST_MAX, PACE_GAP_SECONDS } from './config.js';
import { kmhToPxPerSecond, pxPerSecondToKmh } from './driving-physics.js';
import { nearestTrackSample, trackHeadingAt, trackMaxCurvatureAhead, trackPointAhead } from './track-definitions.js';
import { createSeededRandom, seededRange } from './random.js';

export function createOpponentDriver(car, seed) {
  const random = createSeededRandom(seed);
  return {
    car,
    random,
    // Each rival prefers its own line: slightly inside or outside the centre.
    lateralOffset: seededRange(random, -16, 16),
    // Small seeded braking mistakes keep the field human.
    mistakeTimer: seededRange(random, 8, 25),
    mistakeBrake: 0,
    paceFactor: 1,
    aggression: seededRange(random, 0.9, 1.1),
    lowSpeedTime: 0,
    reversingTime: 0,
  };
}

// Pick the racing line point a rival aims for: ahead on the centreline,
// shifted to its preferred lateral offset. Off the road, aim at the nearest
// centreline point instead, so the car drives back onto the road.
export function chooseOpponentRacingLine(driver, track) {
  const car = driver.car;
  const speed = Math.hypot(car.velocityX, car.velocityY);
  const sample = nearestTrackSample(track, car.x, car.y);
  if (car.offRoad) {
    const heading = trackHeadingAt(track, sample.index);
    const point = track.points[sample.index];
    return { x: point.x, y: point.y, heading };
  }
  const lookAhead = 50 + speed * 0.8;
  const ahead = trackPointAhead(track, sample.index, lookAhead);
  const heading = trackHeadingAt(track, ahead.index);
  const sideX = -Math.sin(heading);
  const sideY = Math.cos(heading);
  return {
    x: ahead.point.x + sideX * driver.lateralOffset,
    y: ahead.point.y + sideY * driver.lateralOffset,
    heading,
  };
}

// Brake for the corner ahead: the tighter the bend, the earlier and harder.
// A corner's speed limit comes from the turn rate the rival trusts: a gentle
// sweeper takes flat-out speed, a hairpin does not.
export function planCornerBraking(driver, track) {
  const car = driver.car;
  const speedKmh = pxPerSecondToKmh(Math.hypot(car.velocityX, car.velocityY));
  const sample = nearestTrackSample(track, car.x, car.y);
  const curvature = trackMaxCurvatureAhead(track, sample.index, 200);
  const trustedTurnRate = 0.85;
  const cornerSpeedPx = curvature > 0.0005 ? trustedTurnRate / curvature : Infinity;
  const cornerSpeedKmh = Math.max(48, Math.min(135, pxPerSecondToKmh(cornerSpeedPx)));
  return speedKmh > cornerSpeedKmh ? Math.min(1, (speedKmh - cornerSpeedKmh) / 25) : 0;
}

// Pace follows the time gap along the circuit, never teleporting, never
// beyond the car's own physics. Frozen for the final half-lap.
export function adjustOpponentTargetPace(driver, state) {
  const player = state.cars.find((car) => car.isPlayer);
  const car = driver.car;
  if (!player || !state.green) {
    driver.paceFactor = 1;
    return driver.paceFactor;
  }
  const trackLength = state.track.length;
  const playerProgress = player.lap * trackLength + Math.max(0, player.progress);
  const myProgress = car.lap * trackLength + Math.max(0, car.progress);
  const gapMetres = (playerProgress - myProgress) / 3;
  const gapSeconds = gapMetres / Math.max(10, pxPerSecondToKmh(90) / 3.6);
  const finalHalfLap = car.lap >= 3 && car.progress > trackLength * 0.5;
  if (finalHalfLap) {
    driver.paceFactor = 1;
    return driver.paceFactor;
  }
  const adjust = Math.max(-PACE_ADJUST_MAX, Math.min(PACE_ADJUST_MAX, gapSeconds / PACE_GAP_SECONDS * PACE_ADJUST_MAX));
  driver.paceFactor = 1 + adjust * driver.aggression;
  return driver.paceFactor;
}

// One fixed step of AI driving: same throttle, brake, steer and handbrake
// inputs the player gets, from the same physics.
export function driveOpponentCar(driver, state, dt = FIXED_STEP) {
  const car = driver.car;
  const track = state.track;
  const speedKmh = pxPerSecondToKmh(Math.hypot(car.velocityX, car.velocityY));
  // Finished cars keep racing the line at a cruise pace; they never drive blind.
  const pace = car.finished ? 0.6 : driver.paceFactor;
  // Stuck recovery: pinned against a rail, reverse out for a second.
  if (driver.reversingTime > 0) {
    driver.reversingTime -= dt;
    return { throttle: 0, brake: 1, steer: 0, handbrake: false };
  }
  if (speedKmh < 12) {
    driver.lowSpeedTime += dt;
    if (driver.lowSpeedTime > 1.0) {
      driver.lowSpeedTime = 0;
      driver.reversingTime = 1.2;
      return { throttle: 0, brake: 1, steer: 0, handbrake: false };
    }
  } else {
    driver.lowSpeedTime = 0;
  }
  driver.mistakeTimer -= dt;
  if (driver.mistakeTimer <= 0) {
    driver.mistakeBrake = 0.5;
    driver.mistakeTimer = 12 + driver.random() * 18;
  }
  if (driver.mistakeBrake > 0) driver.mistakeBrake -= dt;
  const target = chooseOpponentRacingLine(driver, track);
  const desiredHeading = Math.atan2(target.y - car.y, target.x - car.x);
  let steerAngle = desiredHeading - car.angle;
  while (steerAngle > Math.PI) steerAngle -= 2 * Math.PI;
  while (steerAngle < -Math.PI) steerAngle += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, steerAngle * 2.2));
  const brake = Math.max(planCornerBraking(driver, track), driver.mistakeBrake > 0 ? 0.6 : 0);
  const topSpeed = car.spec.topSpeedKmh * pace;
  // Off the road, ease off and steer back on instead of fighting the rail.
  const throttle = car.offRoad
    ? 0.4
    : brake > 0.15 ? 0 : speedKmh < topSpeed ? 1 : 0.25;
  const handbrake = Math.abs(steerAngle) > 0.9 && speedKmh > 75 && brake < 0.3;
  return { throttle, brake: car.offRoad ? Math.max(brake, 0.2) : brake, steer, handbrake };
}

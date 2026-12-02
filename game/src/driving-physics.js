// BRINEBREAK driving physics: grip, braking, slide, pressure and boost.
// One job: move one car one fixed step, honestly, on the road or off it.
import {
  BOOST_SECONDS,
  BOOST_TOP_SPEED_BONUS,
  FIXED_STEP,
  OFF_ROAD_SLOWDOWN,
  PIXELS_PER_METRE,
  SLIDE_CHARGE_SECONDS,
  SLIDE_MAX_DEGREES,
  SLIDE_MIN_DEGREES,
  STRAIGHTEN_DEGREES,
} from './config.js';
import { nearestTrackSample, trackHeadingAt } from './track-definitions.js';

const KMH_TO_PX_PER_SECOND = PIXELS_PER_METRE / 3.6;

export function kmhToPxPerSecond(kmh) {
  return kmh * KMH_TO_PX_PER_SECOND;
}

export function pxPerSecondToKmh(pxPerSecond) {
  return pxPerSecond / KMH_TO_PX_PER_SECOND;
}

export function speedKmhOf(car) {
  return pxPerSecondToKmh(Math.hypot(car.velocityX, car.velocityY));
}

// Slip angle: degrees between where the car points and where it travels.
export function measureSlipDegrees(car) {
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.velocityX * forwardX + car.velocityY * forwardY;
  const lateralSpeed = -car.velocityX * forwardY + car.velocityY * forwardX;
  const speed = Math.hypot(car.velocityX, car.velocityY);
  if (speed < 4) return 0;
  return (Math.atan2(Math.abs(lateralSpeed), Math.abs(forwardSpeed)) * 180) / Math.PI;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Push a car back inside the rails when it runs wide; returns true on a hit.
function resolveRailCollision(car, track) {
  const sample = nearestTrackSample(track, car.x, car.y);
  const halfWidth = track.width / 2;
  if (sample.distance <= halfWidth + 10) return false;
  const point = track.points[sample.index];
  const dx = car.x - point.x;
  const dy = car.y - point.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const push = sample.distance - (halfWidth + 10);
  car.x -= (dx / length) * push;
  car.y -= (dy / length) * push;
  // Kill the outward velocity, keep the along-road part.
  const outward = (car.velocityX * dx + car.velocityY * dy) / length;
  if (outward > 0) {
    car.velocityX -= (dx / length) * outward * 1.4;
    car.velocityY -= (dy / length) * outward * 1.4;
  }
  car.velocityX *= 0.72;
  car.velocityY *= 0.72;
  car.sparkTime = 0.25;
  car.pressure = 0;
  return true;
}

// One fixed step of driving. input: {throttle 0..1, brake 0..1, steer -1..1, handbrake bool}.
export function integrateCarMotion(car, input, track, dt = FIXED_STEP) {
  const spec = car.spec;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;
  let forwardSpeed = car.velocityX * forwardX + car.velocityY * forwardY;
  let lateralSpeed = car.velocityX * rightX + car.velocityY * rightY;
  const topSpeed = kmhToPxPerSecond(spec.topSpeedKmh) * (car.boostTime > 0 ? BOOST_TOP_SPEED_BONUS : 1);

  // Steering: sharper when slow, gentler flat-out; handbrake frees the rear.
  // The human player's binary full-lock input is yaw-capped by speed (a
  // ~45 px minimum turn radius) so holding a key carves a turn instead of
  // spinning donuts. The AI keeps full authority: its proportional steering
  // and braking need the whole range to track Switchfin's hairpins.
  const speedFactor = clamp(Math.abs(forwardSpeed) / kmhToPxPerSecond(60), 0.25, 1);
  const steerAuthority = spec.turnRate * (1.15 - 0.55 * speedFactor);
  let yaw = input.steer * steerAuthority * clamp(forwardSpeed / kmhToPxPerSecond(30), -1, 1) * (forwardSpeed < -1 ? -1 : 1);
  if (input.human) {
    const yawCap = Math.max(0.35, Math.abs(forwardSpeed) / 45);
    yaw = clamp(yaw, -yawCap, yawCap);
  }
  car.angle += yaw * dt;

  // Engine and brakes. Shared grip budget: hard braking while turning widens the arc.
  const accel = kmhToPxPerSecond(100) / spec.zeroToHundredSeconds;
  if (car.wheelspinTime > 0) {
    car.wheelspinTime -= dt;
  } else if (input.throttle > 0 && forwardSpeed < topSpeed) {
    forwardSpeed += accel * input.throttle * dt * (1 - forwardSpeed / (topSpeed * 1.25));
  }
  if (input.brake > 0) {
    const brakePower = kmhToPxPerSecond(150) * input.brake;
    const gripCost = Math.abs(input.steer) > 0.4 ? 0.55 : 1;
    forwardSpeed -= brakePower * gripCost * dt * Math.sign(forwardSpeed || 1);
    if (forwardSpeed < 0 && input.throttle <= 0) forwardSpeed = Math.max(forwardSpeed, -kmhToPxPerSecond(25));
  }
  // Rolling drag, light when coasting.
  forwardSpeed -= forwardSpeed * 0.12 * dt;

  // Lateral grip aligns velocity with the nose. Handbrake slashes rear grip.
  let grip = spec.grip;
  if (input.handbrake) grip *= 0.22 * spec.slideEase + 0.08;
  lateralSpeed *= Math.exp(-grip * dt);

  car.velocityX = forwardX * forwardSpeed + rightX * lateralSpeed;
  car.velocityY = forwardY * forwardSpeed + rightY * lateralSpeed;
  // Slip cap: past 50 degrees the nose follows the velocity, so a slide
  // stays a slide and never becomes a full spin. Normal slides (12-32 deg)
  // and sharp-corner driving stay well under this cap.
  const velocityHeading = Math.atan2(car.velocityY, car.velocityX);
  let headingGap = velocityHeading - car.angle;
  while (headingGap > Math.PI) headingGap -= 2 * Math.PI;
  while (headingGap < -Math.PI) headingGap += 2 * Math.PI;
  if (Math.abs(headingGap) > 0.87 && Math.hypot(car.velocityX, car.velocityY) > 5) {
    car.angle += headingGap * 0.3;
  }
  car.x += car.velocityX * dt;
  car.y += car.velocityY * dt;

  // Road state: salt shoulder slows the car, rails stop it.
  const sample = nearestTrackSample(track, car.x, car.y);
  car.offRoad = sample.distance > track.width / 2;
  if (car.offRoad) {
    car.velocityX *= 1 - (1 - OFF_ROAD_SLOWDOWN) * dt * 3;
    car.velocityY *= 1 - (1 - OFF_ROAD_SLOWDOWN) * dt * 3;
  }
  if (sample.distance > track.width / 2 + 10) resolveRailCollision(car, track);

  // Slide, pressure, boost: the one rule of BRINEBREAK.
  car.slipDegrees = measureSlipDegrees(car);
  const speedKmh = speedKmhOf(car);
  const inSlideWindow = car.slipDegrees >= SLIDE_MIN_DEGREES && car.slipDegrees <= SLIDE_MAX_DEGREES;
  car.sliding = inSlideWindow && speedKmh > 35 && !car.offRoad;
  if (car.sliding) {
    car.pressure = Math.min(1, car.pressure + dt / SLIDE_CHARGE_SECONDS);
  } else if (car.slipDegrees > SLIDE_MAX_DEGREES + 8 || car.offRoad) {
    car.pressure = 0;
  }
  if (car.boostTime > 0) car.boostTime -= dt;
  if (car.pressure >= 0.34 && car.slipDegrees < STRAIGHTEN_DEGREES && speedKmh > 30 && car.boostTime <= 0) {
    releaseCornerExitBoost(car);
  }
  if (car.sparkTime > 0) car.sparkTime -= dt;
  return sample;
}

// Straightening out of a charged slide releases the corner-exit burst.
export function releaseCornerExitBoost(car) {
  car.boostTime = BOOST_SECONDS;
  car.pressure = 0;
  return car.boostTime;
}

// Keep a car glued to the road centre for staging: used by shot replays only.
export function snapCarToTrackCentre(car, track, s) {
  const index = Math.floor((s / track.length) * track.points.length) % track.points.length;
  const point = track.points[index];
  car.x = point.x;
  car.y = point.y;
  car.angle = trackHeadingAt(track, index);
  car.velocityX = Math.cos(car.angle) * kmhToPxPerSecond(60);
  car.velocityY = Math.sin(car.angle) * kmhToPxPerSecond(60);
}

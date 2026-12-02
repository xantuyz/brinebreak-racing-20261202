// BRINEBREAK car definitions: the three saltworks racers.
// One job: each model's handling numbers and its readable silhouette.
import { CAR_COLORS } from './config.js';

export const CAR_MODELS = ['needle', 'latch', 'sluice'];

export function createNeedleSpecification() {
  return {
    model: 'needle',
    name: 'Needle',
    color: CAR_COLORS.needle,
    secondary: '#FFE9E4',
    topSpeedKmh: 136,
    zeroToHundredSeconds: 4.6,
    grip: 2.8,
    turnRate: 2.5,
    slideEase: 0.55,
    chargeRate: 1.0,
    length: 40,
    width: 16,
    nose: 'pointed',
    blurb: 'Long nose, steady slide. Wins by braking early on wide arcs.',
  };
}

export function createLatchSpecification() {
  return {
    model: 'latch',
    name: 'Latch',
    color: CAR_COLORS.latch,
    secondary: '#3A4416',
    topSpeedKmh: 124,
    zeroToHundredSeconds: 4.0,
    grip: 3.4,
    turnRate: 3.1,
    slideEase: 0.35,
    chargeRate: 0.8,
    length: 32,
    width: 20,
    nose: 'hex',
    blurb: 'Short hex hatch. Quick turn-in, forgiving out of hairpins.',
  };
}

export function createSluiceSpecification() {
  return {
    model: 'sluice',
    name: 'Sluice',
    color: CAR_COLORS.sluice,
    secondary: '#E9DEFF',
    topSpeedKmh: 130,
    zeroToHundredSeconds: 4.4,
    grip: 2.0,
    turnRate: 2.9,
    slideEase: 0.9,
    chargeRate: 1.35,
    length: 34,
    width: 24,
    nose: 'flat',
    blurb: 'Squat cab, twin pressure tanks. Chains slides, lives sideways.',
  };
}

export function specificationForModel(model) {
  if (model === 'needle') return createNeedleSpecification();
  if (model === 'latch') return createLatchSpecification();
  return createSluiceSpecification();
}

// A fresh race car: position, heading and velocity in world space.
export function createRaceCar(spec, x, y, angle, number, isPlayer) {
  return {
    spec,
    number,
    isPlayer: Boolean(isPlayer),
    x,
    y,
    angle,
    velocityX: 0,
    velocityY: 0,
    progress: 0,
    lastS: 0,
    lap: 1,
    nextCheckpoint: 1,
    finished: false,
    finishTime: null,
    bestLap: null,
    lapStartTime: 0,
    lastLapTime: null,
    pressure: 0,
    boostTime: 0,
    slipDegrees: 0,
    sliding: false,
    offRoad: false,
    wheelspinTime: 0,
    sparkTime: 0,
    place: 0,
  };
}

// The six-car field: two of each model, roof numbers tell twins apart.
export function createSaltworksField() {
  const models = ['needle', 'needle', 'latch', 'latch', 'sluice', 'sluice'];
  return models.map((model, index) => ({
    spec: specificationForModel(model),
    number: index + 1,
    isPlayer: index === 0,
  }));
}

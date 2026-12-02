// BRINEBREAK seeded shot replays: deterministic autopilot staging for screenshots.
// One job: play the real rules forward until a shot's moment arrives, then freeze.
// Nothing here fakes state: the frozen frame is a real race position.
import { FIXED_STEP, TOTAL_LAPS } from './config.js';
import { pxPerSecondToKmh } from './driving-physics.js';
import { nearestTrackSample, trackHeadingAt, trackPointAhead } from './track-definitions.js';
import { createOpponentDriver, driveOpponentCar } from './opponent-drivers.js';

export const SHOT_NAMES = ['cover', 'start', 'slide', 'finish'];

export function shotDefinitionForName(name) {
  const definitions = {
    cover: {
      name: 'cover',
      file: '1-cover.jpg',
      trackIndex: 0,
      playerModel: 'needle',
      seed: 7,
      playerPace: 0.99,
      leadRivalPace: 1.03,
      rivalPace: 0.97,
      maxSteps: 60 * 150,
      // The leader is the Latch (field index 2): inside line, clean run.
      leaderIndex: 2,
      playerOffset: 0,
      playerCleanRun: true,
      // Slide window: the hairpin approach on lap 2, by distance-along-track fraction.
      // The left-tip hairpin sits at s = 0.226, so the window starts just before it.
      slideLap: 2,
      slideSStart: 0.19,
      slideSEnd: 0.27,
    },
    start: {
      name: 'start',
      file: '2-start.jpg',
      trackIndex: 1,
      playerModel: 'latch',
      seed: 11,
      playerPace: 1.0,
      leadRivalPace: 1.0,
      rivalPace: 1.0,
      maxSteps: 60 * 20,
      leaderIndex: null,
      playerOffset: 0,
      playerCleanRun: false,
      secondsAfterGreen: 0.35,
    },
    slide: {
      name: 'slide',
      file: '3-slide.jpg',
      trackIndex: 2,
      playerModel: 'sluice',
      seed: 13,
      playerPace: 1.0,
      leadRivalPace: 0.98,
      rivalPace: 0.98,
      maxSteps: 60 * 180,
      leaderIndex: null,
      playerOffset: 0,
      playerCleanRun: false,
      boostLap: 3,
    },
    finish: {
      name: 'finish',
      file: '4-finish.jpg',
      trackIndex: 0,
      playerModel: 'latch',
      seed: 17,
      playerPace: 1.04,
      leadRivalPace: 0.97,
      rivalPace: 0.97,
      maxSteps: 60 * 240,
      leaderIndex: null,
      playerOffset: -12,
      playerCleanRun: true,
      secondsAfterFinish: 0.8,
    },
  };
  return definitions[name] ?? null;
}

// The player's autopilot: the same driver brain as the rivals, no shortcuts.
// A shot may give it the inside line and a clean run, as a player fighting
// for the win would take them; the physics stay identical for every car.
export function createSeededRaceReplay(shot, playerCar) {
  const driver = createOpponentDriver(playerCar, shot.seed);
  driver.paceFactor = shot.playerPace;
  driver.lateralOffset = shot.playerOffset ?? driver.lateralOffset;
  if (shot.playerCleanRun) driver.mistakeTimer = 9999;
  return {
    shot,
    driver,
    steps: 0,
    bestSlip: 0,
    moment: null,
  };
}

// One autopilot input for the player car, from the shared driver brain.
export function advanceAutopilotControls(driver, state) {
  return driveOpponentCar(driver, state, FIXED_STEP);
}

// Has the shot's moment arrived? Returns a short label or null.
export function detectScreenshotMoment(shot, state, replay) {
  const player = state.cars.find((car) => car.isPlayer);
  if (!player) return null;
  const speedKmh = pxPerSecondToKmh(Math.hypot(player.velocityX, player.velocityY));
  if (shot.name === 'cover') {
    const sFraction = player.progress < 0 ? 0 : (player.progress % state.track.length) / state.track.length;
    if ((player.lap === shot.slideLap || player.lap === shot.slideLap + 1) && sFraction >= shot.slideSStart && sFraction <= shot.slideSEnd) {
      if (player.slipDegrees > replay.bestSlip) replay.bestSlip = player.slipDegrees;
      const minSlip = player.lap === shot.slideLap ? 18 : 16;
      const minSpeed = player.lap === shot.slideLap ? 62 : 55;
      if (player.slipDegrees >= minSlip && player.slipDegrees <= 28 && speedKmh >= minSpeed) {
        return `cover slip ${player.slipDegrees.toFixed(1)}deg at ${speedKmh.toFixed(0)} km/h, lap ${player.lap}, place ${player.place}`;
      }
    }
    return null;
  }
  if (shot.name === 'start') {
    if (state.green && state.raceTime >= shot.secondsAfterGreen) {
      return `start ${state.raceTime.toFixed(2)}s after lights out, place ${player.place}`;
    }
    return null;
  }
  if (shot.name === 'slide') {
    if (player.lap >= shot.boostLap && player.boostTime > 0.05) {
      return `slide boost on lap ${player.lap}, ${speedKmh.toFixed(0)} km/h, place ${player.place}`;
    }
    return null;
  }
  if (shot.name === 'finish') {
    if (player.finished && state.raceTime >= player.finishTime + shot.secondsAfterFinish) {
      return `finish place ${player.place}, ${player.finishTime.toFixed(3)}s`;
    }
    return null;
  }
  return null;
}

// Play the race forward, one fixed step at a time, until the moment arrives.
// world: { state, playerDriver, stepOnce(playerInput) } — stepOnce advances
// the whole race one fixed step and returns the new race state.
export function stageSeededShot(shot, world) {
  const replay = createSeededRaceReplay(shot, world.state.cars.find((car) => car.isPlayer));
  world.playerDriver = replay.driver;
  let moment = null;
  let steps = 0;
  let lap3Step = null;
  while (steps < shot.maxSteps) {
    const player = world.state.cars.find((car) => car.isPlayer);
    let input = advanceAutopilotControls(replay.driver, world.state);
    // Cover script: force a hard turn-in with the handbrake through the
    // hairpin approach, so the slide builds while entry speed is still high.
    // The autopilot alone steers too gently to reach the slip window.
    if (shot.name === 'cover' && (player.lap === shot.slideLap || player.lap === shot.slideLap + 1)) {
      const sFraction = player.progress < 0 ? 0 : (player.progress % world.state.track.length) / world.state.track.length;
      const speedKmh = pxPerSecondToKmh(Math.hypot(player.velocityX, player.velocityY));
      if (sFraction >= shot.slideSStart && sFraction <= shot.slideSEnd && player.slipDegrees < 24 && speedKmh > 55) {
        const sample = nearestTrackSample(world.state.track, player.x, player.y);
        const nowHeading = trackHeadingAt(world.state.track, sample.index);
        const ahead = trackPointAhead(world.state.track, sample.index, 150);
        let turn = trackHeadingAt(world.state.track, ahead.index) - nowHeading;
        while (turn > Math.PI) turn -= 2 * Math.PI;
        while (turn < -Math.PI) turn += 2 * Math.PI;
        input = { ...input, steer: turn >= 0 ? 1 : -1, handbrake: true, brake: Math.max(input.brake, 0.15), throttle: 0.6 };
      }
    }
    world.stepOnce(input);
    steps++;
    if (player.lap >= TOTAL_LAPS && lap3Step === null) lap3Step = steps;
    moment = detectScreenshotMoment(shot, world.state, replay);
    if (moment) break;
    // Slide fallback: only after 20 s into the final lap, so a real boost
    // gets its chance to fire first; a charged slide still tells the story.
    if (shot.name === 'slide' && player.lap >= TOTAL_LAPS && player.sliding && player.pressure > 0.5 && lap3Step !== null && steps - lap3Step > 60 * 20) {
      moment = `slide fallback: charged slide on lap ${player.lap}, place ${player.place}`;
      break;
    }
    // Cover fallback: the race moved past lap 3 without the ideal slip window.
    if (shot.name === 'cover' && player.lap > shot.slideLap + 1) {
      moment = `cover fallback: best slip ${replay.bestSlip.toFixed(1)}deg, lap ${player.lap}, place ${player.place}`;
      break;
    }
  }
  replay.steps = steps;
  replay.moment = moment ?? `staged ${steps} steps without the exact moment`;
  return replay;
}

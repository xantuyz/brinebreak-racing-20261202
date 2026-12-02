// BRINEBREAK main: boot, fixed-step loop, screens, and screenshot staging.
// One job: own the game loop and wire every module together.
import { FIXED_STEP } from './config.js';
import { createRaceCar, specificationForModel } from './car-definitions.js';
import { allTrackDefinitions } from './track-definitions.js';
import { integrateCarMotion, pxPerSecondToKmh } from './driving-physics.js';
import {
  advanceRaceCountdown,
  buildFinishResults,
  createRaceState,
  formatRaceTime,
  rankRacePositions,
  showRaceMessage,
  startRaceCountdown,
  tickRaceMessage,
  validateFinishLineCrossing,
} from './race-director.js';
import { adjustOpponentTargetPace, createOpponentDriver, driveOpponentCar } from './opponent-drivers.js';
import { attachInputListeners, createInputState, readCombinedDrivingInput, readKeyboardDrivingInput } from './input-controls.js';
import { drawSaltworksCircuit } from './world-renderer.js';
import {
  createPresentationState,
  drawFinishResults,
  drawRaceInstruments,
  drawStartLights,
  drawTitleScreen,
  drawTyreTrails,
  paintTyreTrailsAndParticles,
} from './race-presentation.js';
import { shotDefinitionForName, stageSeededShot } from './seeded-shot-replays.js';

const TRACKS = allTrackDefinitions();
const CAR_MODELS = ['needle', 'latch', 'sluice'];

// Build the six-car field: two of each model, roof numbers tell twins apart.
// playerSlot is the grid slot the player starts from (0 = pole).
function buildSaltworksField(playerModel, playerSlot = 0) {
  const others = CAR_MODELS.filter((model) => model !== playerModel);
  const rivalModels = [playerModel, others[0], others[0], others[1], others[1]];
  const entries = rivalModels.map((model) => ({ model, isPlayer: false }));
  entries.splice(playerSlot, 0, { model: playerModel, isPlayer: true });
  return entries.map((entry, index) => {
    const spec = specificationForModel(entry.model);
    return createRaceCar(spec, 0, 0, 0, index + 1, entry.isPlayer);
  });
}

function buildDrivers(state, seedBase) {
  return state.cars.map((car, i) => {
    if (car.isPlayer) return null;
    return createOpponentDriver(car, seedBase + i * 7 + 3);
  });
}

export function startBrinebreak(canvas) {
  const ctx = canvas.getContext('2d');
  const input = createInputState();
  attachInputListeners(input, canvas);
  const presentation = createPresentationState();
  const selection = { carIndex: 0, trackIndex: 0 };
  let state = createRaceState(TRACKS[0], buildSaltworksField(CAR_MODELS[0]));
  let drivers = buildDrivers(state, 41);
  let paused = false;
  let framesPainted = 0;
  let shotReplay = null;

  function rebuildRace(playerSlot = 0) {
    const track = TRACKS[selection.trackIndex];
    const cars = buildSaltworksField(CAR_MODELS[selection.carIndex], playerSlot);
    state = createRaceState(track, cars);
    drivers = buildDrivers(state, 41);
    state.screen = 'title';
    presentation.skidMarks.length = 0;
    presentation.dust.length = 0;
    presentation.sparks.length = 0;
  }

  function saveBestLap() {
    try {
      const player = state.cars.find((car) => car.isPlayer);
      if (!player || player.bestLap === null) return;
      const key = `brinebreak-best-${state.track.name}`;
      const previous = Number(window.localStorage.getItem(key) ?? Infinity);
      if (player.bestLap < previous) window.localStorage.setItem(key, String(player.bestLap));
    } catch {
      // Storage may be off (private window); the game plays on without it.
    }
  }

  // One fixed step of the whole race. playerInput is the human input, or the
  // autopilot input while a screenshot is being staged.
  function stepRace(playerInput) {
    if (state.screen === 'countdown') {
      const jumpStart = !state.shotMode && playerInput.throttle > 0
        && state.countdownTime >= 2.5 - 0.25 && state.countdownTime < 2.5;
      const wentGreen = advanceRaceCountdown(state);
      if (wentGreen && jumpStart) {
        const player = state.cars.find((car) => car.isPlayer);
        player.wheelspinTime = 0.6;
        showRaceMessage(state, 'JUMP START — WHEELSPIN', 1.2);
      }
      tickRaceMessage(state);
      return;
    }
    if (state.screen !== 'racing' && state.screen !== 'over') return;
    state.raceTime += FIXED_STEP;
    for (let i = 0; i < state.cars.length; i++) {
      const car = state.cars[i];
      const driver = drivers[i];
      let carInput;
      if (car.isPlayer) {
        carInput = state.screen === 'over' ? { throttle: 0, brake: 0, steer: 0, handbrake: false } : playerInput;
      } else if (driver) {
        if (!state.shotMode) adjustOpponentTargetPace(driver, state);
        carInput = driveOpponentCar(driver, state);
      } else {
        carInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
      }
      integrateCarMotion(car, carInput, state.track);
      validateFinishLineCrossing(car, state);
      drawTyreTrails(ctx, presentation, car, FIXED_STEP);
    }
    rankRacePositions(state);
    tickRaceMessage(state);
    const player = state.cars.find((car) => car.isPlayer);
    if (player.finished && state.screen === 'racing') {
      state.screen = 'over';
      state.results = buildFinishResults(state);
      state.overTime = 0;
      saveBestLap();
    }
    if (state.screen === 'over') {
      state.overTime += FIXED_STEP;
      state.results = buildFinishResults(state);
    }
  }

  function render() {
    drawSaltworksCircuit(ctx, state);
    paintTyreTrailsAndParticles(ctx, presentation);
    if (state.screen === 'title') {
      drawTitleScreen(ctx, state, selection);
    } else {
      drawRaceInstruments(ctx, state);
      drawStartLights(ctx, state);
      if (state.screen === 'over' && state.results) {
        const player = state.cars.find((car) => car.isPlayer);
        drawFinishResults(ctx, state.results, formatRaceTime(player.bestLap));
      }
      if (state.screen === 'shot' && state.results) {
        const player = state.cars.find((car) => car.isPlayer);
        drawFinishResults(ctx, state.results, formatRaceTime(player.bestLap));
      }
    }
    framesPainted++;
    if (state.screen === 'shot' && framesPainted >= 2 && !window.__shotReady) {
      window.__shotReady = true;
    }
  }

  // --- Screenshot staging: ?shot=<name>&seed=N plays the real race forward
  // until the moment arrives, then freezes the frame for the camera.
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const shotSeed = Number(params.get('seed') ?? 7);
  if (shotName) {
    const shot = shotDefinitionForName(shotName);
    if (shot) {
      shot.seed = Number.isFinite(shotSeed) ? shotSeed : shot.seed;
      selection.trackIndex = shot.trackIndex;
      selection.carIndex = CAR_MODELS.indexOf(shot.playerModel);
      // The start shot wants the player 4th on the grid, not on pole.
      rebuildRace(shot.name === 'start' ? 3 : 0);
      state.shotMode = true;
      // Fixed rival pace for the shot: the leader stays ahead, the rest behind.
      drivers.forEach((driver, i) => {
        if (!driver) return;
        driver.paceFactor = i === 1 ? shot.leadRivalPace : shot.rivalPace;
        // Cover/finish staging: one rival on the inside line up front, the
        // rest on the outside line, so the player's place reads as staged.
        if (shot.leaderIndex !== null && shot.leaderIndex !== undefined) {
          if (i === shot.leaderIndex) {
            driver.lateralOffset = -12;
            driver.mistakeTimer = 9999;
          } else if (shot.name === 'cover' || shot.name === 'finish') {
            driver.lateralOffset = 14;
          }
        } else if (shot.name === 'finish') {
          driver.lateralOffset = 14;
        }
      });
      startRaceCountdown(state);
      const world = {
        state,
        stepOnce: (playerInput) => stepRace(playerInput),
      };
      shotReplay = stageSeededShot(shot, world);
      state.screen = 'shot';
      if (shot.name === 'finish') state.results = buildFinishResults(state);
      window.__brinebreakShot = {
        name: shot.name,
        steps: shotReplay.steps,
        moment: shotReplay.moment,
        playerPlace: state.cars.find((car) => car.isPlayer).place,
        playerLap: state.cars.find((car) => car.isPlayer).lap,
        playerSpeedKmh: Math.round(pxPerSecondToKmh(Math.hypot(
          state.cars.find((car) => car.isPlayer).velocityX,
          state.cars.find((car) => car.isPlayer).velocityY,
        ))),
        playerSlip: Number(state.cars.find((car) => car.isPlayer).slipDegrees.toFixed(1)),
      };
      // Keep the countdown lights out of the frozen frame: the race is running.
      render();
      render();
      window.__shotReady = true;
    }
  }

  // --- Live play loop.
  let lastTime = performance.now();
  let accumulator = 0;
  let pausePressed = false;
  let restartPressed = false;

  function frame(now) {
    const elapsed = Math.min(0.25, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += elapsed;
    const keys = readKeyboardDrivingInput(input);
    if (state.screen === 'title') {
      if (keys.start) {
        startRaceCountdown(state);
      } else {
        if (input.keys.has('1')) selection.carIndex = 0;
        if (input.keys.has('2')) selection.carIndex = 1;
        if (input.keys.has('3')) selection.carIndex = 2;
        if (input.keys.has('q')) selection.trackIndex = 0;
        if (input.keys.has('w')) selection.trackIndex = 1;
        if (input.keys.has('e')) selection.trackIndex = 2;
        const wantedTrack = TRACKS[selection.trackIndex];
        const wantedCar = CAR_MODELS[selection.carIndex];
        if (state.track !== wantedTrack || state.cars[0].spec.model !== wantedCar) rebuildRace();
      }
    } else if (state.screen === 'racing' || state.screen === 'countdown' || state.screen === 'over') {
      if (keys.pause && !pausePressed) paused = !paused;
      pausePressed = keys.pause;
      if (keys.restart && !restartPressed) {
        paused = false;
        startRaceCountdown(state);
      }
      restartPressed = keys.restart;
      if (!paused) {
        const player = state.cars.find((car) => car.isPlayer);
        const driving = readCombinedDrivingInput(input, player);
        while (accumulator >= FIXED_STEP) {
          stepRace(driving);
          accumulator -= FIXED_STEP;
        }
      } else {
        accumulator = 0;
      }
    }
    render();
    requestAnimationFrame(frame);
  }

  // Debug handle for play-tests: screen, lap, place, speed, slip.
  window.__brinebreak = {
    state: () => state,
    selection: () => ({ ...selection }),
    screen: () => state.screen,
    player: () => {
      const player = state.cars.find((car) => car.isPlayer);
      return {
        lap: player.lap,
        place: player.place,
        speedKmh: Math.round(pxPerSecondToKmh(Math.hypot(player.velocityX, player.velocityY))),
        slip: Number(player.slipDegrees.toFixed(1)),
        pressure: Number(player.pressure.toFixed(2)),
        progress: Math.round(player.progress),
        finished: player.finished,
      };
    },
    start: () => startRaceCountdown(state),
    shot: () => window.__brinebreakShot ?? null,
  };

  if (!shotName) {
    // Live play only: shot mode already staged and rendered its frozen frame.
    rebuildRace();
    requestAnimationFrame(frame);
  }
  return { state: () => state, selection };
}

const canvas = document.getElementById('game');
if (canvas) startBrinebreak(canvas);

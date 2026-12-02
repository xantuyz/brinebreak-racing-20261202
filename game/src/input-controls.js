// BRINEBREAK input controls: keyboard and mouse driving.
// One job: turn keys and pointer state into one driving input per frame.
export function createInputState() {
  return {
    keys: new Set(),
    mouseX: 640,
    mouseY: 360,
    mouseLeft: false,
    mouseRight: false,
  };
}

export function attachInputListeners(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    input.keys.add(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 720;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.mouseLeft = true;
    if (event.button === 2) input.mouseRight = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseLeft = false;
    if (event.button === 2) input.mouseRight = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

function keyDown(input, ...names) {
  return names.some((name) => input.keys.has(name));
}

// Keyboard driving: WASD or arrows, Space handbrake, R restart, P pause.
// human: true marks the binary key input so the physics can cap its yaw.
export function readKeyboardDrivingInput(input) {
  return {
    throttle: keyDown(input, 'arrowup', 'w') ? 1 : 0,
    brake: keyDown(input, 'arrowdown', 's') ? 1 : 0,
    steer: (keyDown(input, 'arrowleft', 'a') ? -1 : 0) + (keyDown(input, 'arrowright', 'd') ? 1 : 0),
    handbrake: keyDown(input, ' '),
    restart: keyDown(input, 'r'),
    pause: keyDown(input, 'p'),
    start: keyDown(input, ' '),
    human: true,
  };
}

// Mouse driving: hold left to drive toward the cursor, hold right to brake.
// A sharp turn while braking starts the same slide as the handbrake.
export function readMouseDrivingInput(input, car) {
  if (!input.mouseLeft && !input.mouseRight) return null;
  const dx = input.mouseX - car.x;
  const dy = input.mouseY - car.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 12) return { throttle: 0, brake: 0, steer: 0, handbrake: false };
  const desired = Math.atan2(dy, dx);
  let turn = desired - car.angle;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return {
    throttle: input.mouseLeft ? 1 : 0,
    brake: input.mouseRight ? 1 : 0,
    steer: Math.max(-1, Math.min(1, turn * 2.4)),
    handbrake: input.mouseRight && Math.abs(turn) > 0.7,
  };
}

// Merge keyboard and mouse: mouse steers only while its button is held.
// The human yaw cap applies only while the binary keyboard steer is active;
// the proportional mouse steer and the autopilot steer are left uncapped.
export function readCombinedDrivingInput(input, car) {
  const keyboard = readKeyboardDrivingInput(input);
  const mouse = readMouseDrivingInput(input, car);
  if (!mouse) return keyboard;
  return {
    throttle: Math.max(keyboard.throttle, mouse.throttle),
    brake: Math.max(keyboard.brake, mouse.brake),
    steer: keyboard.steer !== 0 ? keyboard.steer : mouse.steer,
    handbrake: keyboard.handbrake || mouse.handbrake,
    restart: keyboard.restart,
    pause: keyboard.pause,
    start: keyboard.start,
    human: keyboard.steer !== 0,
  };
}

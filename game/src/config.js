// BRINEBREAK shared constants: palette, canvas size, race rules.
// One job: every magic number the other modules agree on lives here.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const FIXED_STEP = 1 / 60;
export const PIXELS_PER_METRE = 3;
export const TOTAL_LAPS = 3;
export const FIELD_SIZE = 6;

export const PALETTE = {
  night: '#101F2B',
  road: '#283640',
  roadEdge: '#14202A',
  kerb: '#FFF2D1',
  brineBright: '#48D8CA',
  brineDeep: '#218F9C',
  pondPink: '#E89AAA',
  salt: '#FFF2D1',
  amber: '#FFB84D',
  coral: '#FF695F',
  ink: '#0B141C',
  white: '#FFFFFF',
  hudPanel: '#0B141C',
  hudText: '#FFF2D1',
};

export const CAR_COLORS = {
  needle: '#FF695F',
  latch: '#E3EE65',
  sluice: '#AD8BFF',
};

// Slide window that earns pressure, in degrees of slip angle.
export const SLIDE_MIN_DEGREES = 12;
export const SLIDE_MAX_DEGREES = 32;
export const SLIDE_CHARGE_SECONDS = 0.7;
export const BOOST_SECONDS = 0.45;
export const BOOST_TOP_SPEED_BONUS = 1.1;
export const STRAIGHTEN_DEGREES = 8;
export const OFF_ROAD_SLOWDOWN = 0.65;
export const SKID_MARK_SECONDS = 6;

// Field spread: AI pace follows the time gap to the player, capped here.
export const PACE_ADJUST_MAX = 0.04;
export const PACE_GAP_SECONDS = 2.5;

export const TRACK_BOUNDS = { minX: 180, maxX: 1100, minY: 140, maxY: 660 };
export const ROAD_WIDTH = 72;

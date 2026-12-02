// BRINEBREAK seeded random numbers (mulberry32).
// One job: deterministic randomness so replays and screenshots repeat exactly.
export function createSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextSeededRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededRange(random, min, max) {
  return min + random() * (max - min);
}

export function seededPick(random, items) {
  return items[Math.floor(random() * items.length) % items.length];
}

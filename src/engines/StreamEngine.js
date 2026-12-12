import { createRandom } from '@/core/useRandom.js';

const LETTERS = 'BDFGHKLMNPRSTWZ'.split('');
const SIDES = ['left', 'right', 'up', 'down'];

/**
 * Trials for peripheral flashes. Half of the trials use the near distance, half the far one.
 * @param {number} seed
 * @param {{ trials:number, distances:[number, number] }} cfg distances as fractions of the viewport edge
 */
export function buildFlashTrials(seed, { trials, distances }) {
  const r = createRandom(seed);
  const list = Array.from({ length: trials }, (_, i) => ({
    side: SIDES[i % 4],
    distance: distances[i % 2 === 0 ? 0 : 1],
    far: i % 2 === 1,
    letter: r.pick(LETTERS),
  }));
  const shuffled = r.shuffle(list);
  return shuffled.map((t) => ({ ...t, choices: flashChoices(r, t.letter) }));
}

/** Four letters, one correct (chance level is 25%). */
export function flashChoices(r, correct) {
  const others = r.shuffle(LETTERS.filter((l) => l !== correct)).slice(0, 3);
  return r.shuffle([correct, ...others]);
}

/**
 * Pixel offset of the flash from the centre.
 * @param {{ side:string, distance:number }} trial
 * @param {{ width:number, height:number }} box
 * @param {number} [minPx]
 */
export function flashOffset(trial, box, minPx = 80) {
  const horizontal = trial.side === 'left' || trial.side === 'right';
  const edge = horizontal ? box.width : box.height;
  const d = Math.max(minPx, trial.distance * edge);
  const max = edge / 2 - 24;
  const px = Math.min(d, max);
  return {
    x: trial.side === 'left' ? -px : trial.side === 'right' ? px : 0,
    y: trial.side === 'up' ? -px : trial.side === 'down' ? px : 0,
  };
}

/** Accuracy overall, for the far trials and for the near trials. */
export function summariseFlash(results) {
  const acc = (list) => (list.length ? list.filter((r) => r.correct).length / list.length : 0);
  return {
    accuracy: acc(results),
    accuracyFar: acc(results.filter((r) => r.far)),
    accuracyNear: acc(results.filter((r) => !r.far)),
  };
}

/**
 * N-back sequence with about `targetRate` targets (letter equals the one n steps back).
 * @param {number} seed
 * @param {{ n:number, trials:number, targetRate?:number }} cfg
 * @returns {{ letter:string, target:boolean }[]}
 */
export function buildNBack(seed, { n, trials, targetRate = 0.3 }) {
  const r = createRandom(seed);
  const pool = 'BCDFGHKLMNPRST'.split('');
  const out = [];
  for (let i = 0; i < trials; i++) {
    const canTarget = i >= n;
    const target = canTarget && r.chance(targetRate);
    let letter;
    if (target) letter = out[i - n].letter;
    else {
      do { letter = r.pick(pool); } while (canTarget && letter === out[i - n].letter);
    }
    out.push({ letter, target });
  }
  return out;
}

/**
 * Summary counts for an N-back run. `responses[i]` is true when the person pressed during trial i.
 * Trials before index n cannot be targets and are not scored.
 */
export function scoreNBack(seq, responses, n) {
  let hits = 0; let misses = 0; let falseAlarms = 0; let correctRejections = 0;
  seq.forEach((t, i) => {
    if (i < n) return;
    if (t.target) { if (responses[i]) hits += 1; else misses += 1; }
    else if (responses[i]) falseAlarms += 1; else correctRejections += 1;
  });
  return { hits, misses, falseAlarms, correctRejections };
}

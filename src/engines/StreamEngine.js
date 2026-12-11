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

import { progressScore, ANCHORS, COMPREHENSION_PASS } from '@/core/scoring.js';
import { readingVerdict, readingWpmForLevel } from '@/core/staircase.js';

/**
 * @typedef {Object} ExerciseDefinition
 * @property {string} id
 * @property {'reading'|'eye'|'memory'} category
 * @property {'must'|'should'} priority
 * @property {string} titleKey
 * @property {string} instructionsKey
 * @property {() => Promise<any>} component
 * @property {number} minLevel
 * @property {number} maxLevel
 * @property {number} startLevel
 * @property {(level:number) => object} paramsForLevel
 * @property {(raw:object, params:object) => boolean} levelPassed
 * @property {(raw:object) => number} rawValue
 * @property {{zero:number, hundred:number}} anchors
 * @property {boolean} scored
 * @property {boolean} flashing
 * @property {boolean} adaptive
 * @property {number} estimatedSec
 * @property {null|{ pool:'baseline'|'training', questions:number }} content
 * @property {'reading'|'eye'|'memory'} [warmup]
 */

/** Above this, a normal-reading run is a skim, not a measurement. */
export const MAX_PLAUSIBLE_WPM = 1500;

const readingPassed = (raw) => readingVerdict(raw.recent ?? [], raw.comprehension).passed;
const readingRaw = (raw) => (raw.comprehension >= COMPREHENSION_PASS ? raw.trainingWpm : 0);

const E1_LIMIT_S = { 3: 18, 4: 32, 5: 55 };

/** @type {ExerciseDefinition[]} */
export const exercises = [
  {
    id: 'reading-normal',
    code: 'R1',
    category: 'reading',
    priority: 'must',
    titleKey: 'ex.r1.title',
    instructionsKey: 'ex.r1.instructions',
    component: () => import('./reading/NormalReading.vue'),
    minLevel: 1, maxLevel: 1, startLevel: 1,
    paramsForLevel: () => ({ questions: 8 }),
    levelPassed: (raw) => raw.comprehension >= COMPREHENSION_PASS && raw.transferWpm <= MAX_PLAUSIBLE_WPM,
    rawValue: (raw) => (raw.comprehension >= COMPREHENSION_PASS && raw.transferWpm <= MAX_PLAUSIBLE_WPM ? raw.transferWpm : 0),
    anchors: ANCHORS.r1,
    scored: true, flashing: false, adaptive: false, estimatedSec: 240,
    content: { pool: 'baseline', questions: 8 },
  },
  {
    id: 'reading-rsvp',
    code: 'R2',
    category: 'reading',
    priority: 'must',
    titleKey: 'ex.r2.title',
    instructionsKey: 'ex.r2.instructions',
    component: () => import('./reading/RsvpReading.vue'),
    minLevel: 1, maxLevel: 26, startLevel: 4,
    paramsForLevel: (level) => ({ wpm: readingWpmForLevel(level), chunkSize: 1 }),
    levelPassed: readingPassed,
    rawValue: readingRaw,
    anchors: ANCHORS.reading,
    scored: true, flashing: false, adaptive: true, estimatedSec: 180,
    content: { pool: 'training', questions: 5 },
  },
  {
    id: 'reading-chunks',
    code: 'R3',
    category: 'reading',
    priority: 'must',
    titleKey: 'ex.r3.title',
    instructionsKey: 'ex.r3.instructions',
    component: () => import('./reading/RsvpReading.vue'),
    minLevel: 1, maxLevel: 26, startLevel: 5,
    paramsForLevel: (level) => ({ wpm: readingWpmForLevel(level), chunkSize: 3 }),
    levelPassed: readingPassed,
    rawValue: readingRaw,
    anchors: ANCHORS.reading,
    scored: true, flashing: false, adaptive: true, estimatedSec: 180,
    content: { pool: 'training', questions: 5 },
  },
  {
    id: 'reading-pacer',
    code: 'R4',
    category: 'reading',
    priority: 'must',
    titleKey: 'ex.r4.title',
    instructionsKey: 'ex.r4.instructions',
    component: () => import('./reading/PacerReading.vue'),
    minLevel: 1, maxLevel: 26, startLevel: 5,
    paramsForLevel: (level) => ({ wpm: readingWpmForLevel(level), column: false }),
    levelPassed: readingPassed,
    rawValue: readingRaw,
    anchors: ANCHORS.reading,
    scored: true, flashing: false, adaptive: true, estimatedSec: 240,
    content: { pool: 'training', questions: 5 },
  },
  {
    id: 'reading-column',
    code: 'R5',
    category: 'reading',
    priority: 'must',
    titleKey: 'ex.r5.title',
    instructionsKey: 'ex.r5.instructions',
    component: () => import('./reading/PacerReading.vue'),
    minLevel: 1, maxLevel: 26, startLevel: 5,
    paramsForLevel: (level) => ({ wpm: readingWpmForLevel(level), column: true }),
    levelPassed: readingPassed,
    rawValue: readingRaw,
    anchors: ANCHORS.reading,
    scored: true, flashing: false, adaptive: true, estimatedSec: 240,
    content: { pool: 'training', questions: 5 },
  },
  {
    id: 'reading-subvocal',
    code: 'R6',
    category: 'reading',
    priority: 'must',
    titleKey: 'ex.r6.title',
    instructionsKey: 'ex.r6.instructions',
    component: () => import('./reading/RsvpReading.vue'),
    // Level 12 = 450 WPM, the minimum for this exercise.
    minLevel: 12, maxLevel: 26, startLevel: 12,
    paramsForLevel: (level) => ({ wpm: readingWpmForLevel(level), chunkSize: 1, metronome: true, metronomeMs: 500 }),
    levelPassed: readingPassed,
    rawValue: readingRaw,
    anchors: ANCHORS.reading,
    scored: true, flashing: false, adaptive: true, estimatedSec: 180,
    content: { pool: 'training', questions: 5 },
  },
  {
    id: 'eye-schulte',
    code: 'E1',
    category: 'eye',
    priority: 'must',
    titleKey: 'ex.e1.title',
    instructionsKey: 'ex.e1.instructions',
    component: () => import('./eye/SchulteTable.vue'),
    minLevel: 1, maxLevel: 3, startLevel: 1,
    paramsForLevel: (level) => ({ gridSize: level + 2 }),
    levelPassed: (raw, params) => raw.errors <= 1 && raw.timeMs / 1000 <= E1_LIMIT_S[params.gridSize],
    // Seconds per 25 cells, so all grid sizes share one scale.
    rawValue: (raw) => (raw.timeMs / 1000 / (raw.gridSize ** 2)) * 25,
    anchors: ANCHORS.e1,
    scored: true, flashing: false, adaptive: true, estimatedSec: 60,
    content: null,
  },
  {
    id: 'memory-digits',
    code: 'M1',
    category: 'memory',
    priority: 'must',
    titleKey: 'ex.m1.title',
    instructionsKey: 'ex.m1.instructions',
    component: () => import('./memory/DigitSpan.vue'),
    minLevel: 1, maxLevel: 2, startLevel: 1,
    paramsForLevel: (level) => ({ backward: level === 2, start: 3 }),
    levelPassed: (raw, params) => raw.maxSpan >= (params.backward ? 6 : 7),
    rawValue: (raw) => raw.maxSpan,
    anchors: ANCHORS.m1,
    scored: true, flashing: false, adaptive: true, estimatedSec: 90,
    content: null,
  },
];

export const getExercise = (id) => exercises.find((e) => e.id === id);

/** Compute the 0..100 progress score of a run. */
export function scoreRun(def, raw) {
  return def.scored ? progressScore(def.rawValue(raw), def.anchors) : 0;
}

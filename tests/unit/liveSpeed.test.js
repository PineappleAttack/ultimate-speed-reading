import { describe, it, expect } from 'vitest';
import { stepSpeed, rescaleDurations, createSpeedTracker, SPEED_MIN, SPEED_MAX } from '@/core/liveSpeed.js';

describe('live speed control', () => {
  it('steps by 25 WPM and stays within limits', () => {
    expect(stepSpeed(300, 1)).toBe(325);
    expect(stepSpeed(300, -1)).toBe(275);
    expect(stepSpeed(SPEED_MIN, -1)).toBe(SPEED_MIN);
    expect(stepSpeed(SPEED_MAX, 1)).toBe(SPEED_MAX);
  });

  it('rescales the remaining durations inversely to the speed', () => {
    expect(rescaleDurations([100, 200, 300], 1, 300, 600)).toEqual([100, 150]);
    expect(rescaleDurations([100, 200, 300], 0, 300, 150)).toEqual([200, 400, 600]);
    expect(rescaleDurations([100], 1, 300, 300)).toEqual([]);
  });

  it('reports the time-weighted average speed', () => {
    const t = createSpeedTracker();
    expect(t.average(300)).toBe(300); // nothing recorded yet: fall back to the planned speed
    t.record(100, 300);
    expect(t.average(0)).toBe(300);
    t.record(100, 600); // 100 words at 300 WPM + 100 at 600 WPM = 200 words in 0.5 min
    expect(t.average(0)).toBe(400);
    expect(t.changes).toBe(1);
  });
});

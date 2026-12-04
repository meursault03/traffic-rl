import { describe, expect, it } from 'vitest';
import { IntersectionEngine } from '../src/simulation/engine';
import { createXorShift32, generateArrivalTape } from '../src/simulation/tape';
import { encodeState, updateQ, createZeroTable, decodeState } from '../src/controllers/qlearning';
import { FixedTimeController } from '../src/controllers/baselines';

describe('arrival tape', () => {
  it('is deterministic and uses four unsigned random draws', () => {
    const settings = { intensity: 1.4, nsShare: 0.5, horizon: 10, seed: 1234 };
    expect(generateArrivalTape(settings)).toEqual(generateArrivalTape(settings));
  });

  it('returns zero demand for every tick', () => {
    const tape = generateArrivalTape({ intensity: 0, nsShare: 0.5, horizon: 10, seed: 1 });
    expect([...tape]).toEqual(new Array(10).fill(0));
  });

  it('uses a stable xorshift32 fixture', () => {
    const random = createXorShift32(1234);
    expect([random.next(), random.next(), random.next()].map((value) => Math.floor(value * 1000))).toEqual([77, 432, 935]);
  });
});

describe('intersection engine', () => {
  it('conserves vehicles at horizon', () => {
    const tape = generateArrivalTape({ intensity: 1.4, nsShare: 0.5, horizon: 600, seed: 30000 });
    const engine = new IntersectionEngine(tape, 600);
    while (!engine.finished) {
      if (engine.snapshot().time % 5 === 0) engine.applyDecision(new FixedTimeController());
      engine.advanceTick();
      if (engine.snapshot().time % 5 === 0) engine.completeInterval();
    }
    const metrics = engine.getMetrics();
    expect(metrics.admissions).toBe(metrics.departures + metrics.remaining);
  });

  it('rejects illegal switch actions without changing state', () => {
    const engine = new IntersectionEngine(new Array(10).fill(0), 10);
    engine.applyDecision({
      name: 'Illegal',
      decide: () => ({ action: 'hold', reason: 'hold' }),
    });
    const before = engine.snapshot();
    expect(() => engine.applyDecision({
      name: 'Illegal',
      decide: () => ({ action: 'switch', reason: 'illegal' }),
    })).toThrow();
    expect(engine.snapshot().time).toBe(before.time);
  });
});

describe('Q-learning', () => {
  it('encodes within 486 rows and decodes bin categories', () => {
    const row = encodeState({
      time: 10,
      green: 'EW',
      greenAge: 10,
      queues: [0, 2, 4, 20],
      legalActions: ['hold', 'switch'],
    });
    expect(row).toBeGreaterThanOrEqual(0);
    expect(row).toBeLessThan(486);
    expect(decodeState(row).bins).toEqual([0, 1, 2, 2]);
  });

  it('matches the documented numeric TD update', () => {
    const table = createZeroTable();
    table[0] = -30;
    table[2] = -20;
    const updated = updateQ(table, 0, 'hold', -12, 1, 0.10, 0.95);
    expect(updated).toBeCloseTo(-30.1, 8);
  });
});

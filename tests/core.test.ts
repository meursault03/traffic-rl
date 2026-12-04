import { describe, expect, it } from 'vitest';
import { IntersectionEngine } from '../src/simulation/engine';
import { createXorShift32, generateArrivalTape } from '../src/simulation/tape';
import { encodeState, updateQ, createZeroTable, decodeState } from '../src/controllers/qlearning';
import { FixedTimeController } from '../src/controllers/baselines';
import { readFileSync } from 'node:fs';
import { getTickDuration, getVehicleTransitionDuration } from '../src/ui/playback';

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

describe('traffic visualization', () => {
  it('accelerates only wall-clock playback, leaving explicit simulation steps intact', () => {
    expect(getTickDuration(1)).toBe(1000);
    expect(getTickDuration(2)).toBe(500);
    expect(getVehicleTransitionDuration(2, 'queue')).toBe(400);
    expect(getVehicleTransitionDuration(2, 'crossing')).toBe(675);
    expect(getVehicleTransitionDuration(2, 'arrival', 300)).toBeCloseTo(1071.43, 2);
    expect(getVehicleTransitionDuration(2, 'crossing', 530)).toBeCloseTo(1472.22, 2);
    expect(getVehicleTransitionDuration(1, 'crossing', 530)).toBeCloseTo(2944.44, 2);
  });

  it('uses a vertical top-down car sprite and horizontal/vertical lane orientation', () => {
    const styles = readFileSync('src/styles.css', 'utf8');
    expect(styles).toContain('width: 24px; height: 38px');
    expect(styles).toContain('.animated-car.is-entering { transition: left var(--arrival-motion-duration, 600ms) linear');
    expect(styles).not.toContain('crosswalk.horizontal');
    expect(styles).not.toContain('crosswalk.vertical');
  });

  it('uses an animation-frame playback scheduler and no ladder crosswalk markup', () => {
    const source = readFileSync('src/main.ts', 'utf8');
    expect(source).toContain('window.requestAnimationFrame(runPlaybackFrame)');
    expect(source).toContain('advanceOneSecond();');
    expect(source).toContain('playbackRate: PlaybackRate = 2');
    expect(source).toContain('Math.min(frameTime - lastFrameTime, 1000)');
    expect(source).not.toContain('crosswalk.horizontal');
    expect(source).not.toContain('crosswalk.vertical');
  });

  it('points animated cars in the correct travel direction', () => {
    const source = readFileSync('src/main.ts', 'utf8');
    expect(source).toContain('function positionNewCar(car: VisualCar): void');
    expect(source).toContain('setVisualPosition(car, centerX - 64, -44, 180)');
    expect(source).toContain('setVisualPosition(car, centerX + 40, height + 44, 0)');
    expect(source).toContain('setVisualPosition(car, width + 7, centerY + 33, 270)');
    expect(source).toContain('setVisualPosition(car, -56, centerY - 71, 90)');
    expect(source).not.toContain('atStopLine');
    expect(source).toContain('const fromSpawn = head.state === \'entering\'');
    expect(source).toContain("fromSpawn ? 'arrival' : 'crossing'");
    expect(source).toContain("getVehicleTransitionDuration(playbackRate, 'arrival', arrivalDistance)");
    expect(source).toContain("car.element.addEventListener('transitionend', finishArrival)");
    expect(source).toContain('window.getComputedStyle(car.element).left');
    expect(source).toContain("destination = [centerX - 64, height + 44]");
    expect(source).toContain("destination = [centerX + 40, -44]");
    expect(source).toContain("destination = [-56, centerY + 33]");
    expect(source).toContain("destination = [width + 7, centerY - 71]");
    expect(source).toContain('const CAR_SPACING = 43');
  });
});

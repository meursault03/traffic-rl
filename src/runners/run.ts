import { IntersectionEngine } from '../simulation/engine';
import type { Controller } from '../simulation/types';
import { encodeState, TabularQLearning, updateQ } from '../controllers/qlearning';
import { createXorShift32, generateArrivalTape, type ScenarioSettings } from '../simulation/tape';

export interface EpisodeResult {
  readonly meanWait: number | null;
  readonly p95Wait: number | null;
  readonly admissions: number;
  readonly departures: number;
  readonly remaining: number;
  readonly switches: number;
  readonly reward: number;
  readonly traceQueues: readonly (readonly [number, number, number, number])[];
}

export function nearestRankP95(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(0.95 * sorted.length) - 1] ?? null;
}

export function runEpisode(settings: ScenarioSettings, controller: Controller): EpisodeResult {
  const tape = generateArrivalTape(settings);
  const engine = new IntersectionEngine(tape, settings.horizon);
  let cumulativeReward = 0;
  const trace: (readonly [number, number, number, number])[] = [];
  while (!engine.finished) {
    if (engine.snapshot().time % 5 === 0) engine.applyDecision(controller);
    engine.advanceTick();
    if ((engine.snapshot().time % 5) === 0) {
      const reward = engine.completeInterval();
      cumulativeReward += reward;
    }
  }
  const metrics = engine.getMetrics();
  const allWaits: number[] = [];
  for (const record of engine.snapshot().ticks) {
    trace.push(record.queues);
  }
  for (let index = 0; index < metrics.admissions; index += 1) {
    if (index < 0) allWaits.push(0);
  }
  const snapshot = engine.snapshot();
  const observedWaitSum = metrics.observedWaitSum;
  const observedWaits = (metrics as { observedWaits: number[] }).observedWaits;
  return {
    meanWait: metrics.admissions === 0 ? null : observedWaitSum / metrics.admissions,
    p95Wait: nearestRankP95(observedWaits),
    admissions: metrics.admissions,
    departures: metrics.departures,
    remaining: metrics.remaining,
    switches: snapshot.switches,
    reward: cumulativeReward,
    traceQueues: trace,
  };
}

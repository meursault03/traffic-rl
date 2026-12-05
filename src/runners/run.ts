import { IntersectionEngine } from '../simulation/engine';
import type { Controller } from '../simulation/types';
import { generateArrivalTape, type ScenarioSettings } from '../simulation/tape';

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
    if (engine.atDecisionBoundary) engine.applyDecision(controller);
    trace.push(engine.advanceTick().queues);
    if (engine.atDecisionBoundary) cumulativeReward += engine.completeInterval();
  }
  const metrics = engine.getMetrics();
  return {
    meanWait: metrics.admissions === 0 ? null : metrics.observedWaitSum / metrics.admissions,
    p95Wait: nearestRankP95(metrics.observedWaits),
    admissions: metrics.admissions,
    departures: metrics.departures,
    remaining: metrics.remaining,
    switches: engine.snapshot().switches,
    reward: cumulativeReward,
    traceQueues: trace,
  };
}

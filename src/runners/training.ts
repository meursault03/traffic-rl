import { IntersectionEngine } from '../simulation/engine';
import { createZeroTable, encodeState, TabularQLearning, updateQ, decodeState } from '../controllers/qlearning';
import { createXorShift32, generateArrivalTape, type ScenarioSettings } from '../simulation/tape';
import type { Action } from '../simulation/types';

export interface TrainingConfig {
  episodes: number;
  alpha: number;
  gamma: number;
  epsilonStart: number;
  epsilonEnd: number;
  seed: number;
  balancedNSShare: number;
  nsHeavyNSShare: number;
  intensity: number;
  horizon: number;
}

export function validateTrainingConfig(config: TrainingConfig): void {
  if (!Number.isInteger(config.episodes) || config.episodes < 2) throw new Error('Use pelo menos 2 episódios.');
  if (!(config.alpha > 0 && config.alpha <= 1)) throw new Error('α deve estar em (0, 1].');
  if (!(config.gamma >= 0 && config.gamma <= 1)) throw new Error('γ deve estar em [0, 1].');
  if (!(config.epsilonEnd >= 0 && config.epsilonEnd <= config.epsilonStart && config.epsilonStart <= 1)) {
    throw new Error('Exploração inicial/final inválida.');
  }
}

export function train(config: TrainingConfig, onProgress?: (episode: number, reward: number, epsilon: number) => void): {
  table: Float64Array;
  rewards: number[];
} {
  validateTrainingConfig(config);
  const table = createZeroTable();
  const agentRandom = createXorShift32(config.seed);
  const learner = new TabularQLearning(table, 0, agentRandom, 'Treinado');
  const rewards: number[] = [];
  for (let episode = 0; episode < config.episodes; episode += 1) {
    const epsilon = config.epsilonStart +
      (config.epsilonEnd - config.epsilonStart) * (episode / (config.episodes - 1));
    learner.exploration = epsilon;
    const nsShare = episode % 2 === 0 ? config.balancedNSShare : config.nsHeavyNSShare;
    const tape = generateArrivalTape({
      intensity: config.intensity,
      nsShare,
      horizon: config.horizon,
      seed: 10000 + 1000 * 0 + episode,
    });
    const engine = new IntersectionEngine(tape, config.horizon);
    let cumulativeReward = 0;
    while (!engine.finished) {
      let stateRow: number | null = null;
      let action: Action | null = null;
      if (engine.snapshot().time % 5 === 0) {
        const observation = engine.getObservation();
        stateRow = encodeState(observation);
        const decision = learner.decide(observation);
        action = decision.action;
        engine.applyDecision({
          name: learner.name,
          decide: () => decision,
        });
      }
      for (let tick = 0; tick < 5 && !engine.finished; tick += 1) {
        engine.advanceTick();
      }
      const reward = engine.completeInterval();
      cumulativeReward += reward;
      if (stateRow !== null && action !== null) {
        const terminal = engine.finished;
        const nextRow = terminal ? null : encodeState(engine.getObservation());
        updateQ(table, stateRow, action, reward, nextRow, config.alpha, config.gamma);
      }
    }
    rewards.push(cumulativeReward);
    onProgress?.(episode + 1, cumulativeReward, epsilon);
  }
  return { table, rewards };
}

export async function trainAsync(
  config: TrainingConfig,
  onProgress: (episode: number, reward: number, epsilon: number) => void,
  isCancelled: () => boolean,
): Promise<{ table: Float64Array; rewards: number[]; cancelled: boolean }> {
  validateTrainingConfig(config);
  const table = createZeroTable();
  const agentRandom = createXorShift32(config.seed);
  const learner = new TabularQLearning(table, 0, agentRandom, 'Treinado');
  const rewards: number[] = [];
  for (let episode = 0; episode < config.episodes; episode += 1) {
    if (isCancelled()) return { table, rewards, cancelled: true };
    const epsilon = config.epsilonStart +
      (config.epsilonEnd - config.epsilonStart) * (episode / (config.episodes - 1));
    learner.exploration = epsilon;
    const nsShare = episode % 2 === 0 ? config.balancedNSShare : config.nsHeavyNSShare;
    const tape = generateArrivalTape({
      intensity: config.intensity,
      nsShare,
      horizon: config.horizon,
      seed: 10000 + episode,
    });
    const engine = new IntersectionEngine(tape, config.horizon);
    let cumulativeReward = 0;
    while (!engine.finished) {
      let stateRow: number | null = null;
      let action: Action | null = null;
      if (engine.snapshot().time % 5 === 0) {
        const observation = engine.getObservation();
        stateRow = encodeState(observation);
        const decision = learner.decide(observation);
        action = decision.action;
        engine.applyDecision({ name: learner.name, decide: () => decision });
      }
      for (let tick = 0; tick < 5 && !engine.finished; tick += 1) engine.advanceTick();
      const reward = engine.completeInterval();
      cumulativeReward += reward;
      if (stateRow !== null && action !== null) {
        const nextRow = engine.finished ? null : encodeState(engine.getObservation());
        updateQ(table, stateRow, action, reward, nextRow, config.alpha, config.gamma);
      }
    }
    rewards.push(cumulativeReward);
    onProgress(episode + 1, cumulativeReward, epsilon);
    if (episode % 5 === 4) await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
  }
  return { table, rewards, cancelled: false };
}

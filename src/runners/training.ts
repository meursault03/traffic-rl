import { IntersectionEngine } from '../simulation/engine';
import { createZeroTable, encodeState, TabularQLearning, updateQ } from '../controllers/qlearning';
import { createXorShift32, generateArrivalTape } from '../simulation/tape';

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

function* trainingEpisodes(config: TrainingConfig, table: Float64Array) {
  const learner = new TabularQLearning(table, 0, createXorShift32(config.seed), 'Treinado');
  for (let episode = 0; episode < config.episodes; episode += 1) {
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
      const observation = engine.getObservation();
      const decision = learner.decide(observation);
      engine.applyDecision({ name: learner.name, decide: () => decision });
      do {
        engine.advanceTick();
      } while (!engine.atDecisionBoundary);
      const reward = engine.completeInterval();
      cumulativeReward += reward;
      const nextRow = engine.finished ? null : encodeState(engine.getObservation());
      updateQ(table, encodeState(observation), decision.action, reward, nextRow, config.alpha, config.gamma);
    }
    yield { episode: episode + 1, reward: cumulativeReward, epsilon };
  }
}

export function train(config: TrainingConfig, onProgress?: (episode: number, reward: number, epsilon: number) => void): {
  table: Float64Array;
  rewards: number[];
} {
  validateTrainingConfig(config);
  const table = createZeroTable();
  const rewards: number[] = [];
  for (const { episode, reward, epsilon } of trainingEpisodes(config, table)) {
    rewards.push(reward);
    onProgress?.(episode, reward, epsilon);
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
  const rewards: number[] = [];
  const episodes = trainingEpisodes(config, table);
  while (!isCancelled()) {
    const next = episodes.next();
    if (next.done) return { table, rewards, cancelled: false };
    const { episode, reward, epsilon } = next.value;
    rewards.push(reward);
    onProgress(episode, reward, epsilon);
    if (episode < config.episodes && episode % 5 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  return { table, rewards, cancelled: true };
}

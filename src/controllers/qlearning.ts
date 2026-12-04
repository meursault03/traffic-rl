import type { Action, Axis, Controller, DecisionObservation } from '../simulation/types';
import type { RandomSource } from '../simulation/tape';

export const ROW_COUNT = 486;
export const HOLD_INDEX = 0;
export const SWITCH_INDEX = 1;

export function binQueue(length: number): number {
  if (length === 0) return 0;
  if (length <= 3) return 1;
  return 2;
}

export function encodeState(observation: DecisionObservation): number {
  const bins = [
    binQueue(observation.queues[0]),
    binQueue(observation.queues[1]),
    binQueue(observation.queues[2]),
    binQueue(observation.queues[3]),
  ];
  const binsIndex = ((((bins[0] ?? 0) * 3 + (bins[1] ?? 0)) * 3 + (bins[2] ?? 0)) * 3 + (bins[3] ?? 0));
  const axisIndex = observation.green === 'NS' ? 0 : 1;
  const ageIndex = observation.greenAge < 5 ? 0 : observation.greenAge < 10 ? 1 : 2;
  return (binsIndex * 2 + axisIndex) * 3 + ageIndex;
}

export function decodeState(row: number): { bins: readonly [number, number, number, number]; green: Axis; age: number } {
  const age = row % 3;
  const axisAndBins = Math.floor(row / 3);
  const axis = axisAndBins % 2;
  const binsIndex = Math.floor(axisAndBins / 2);
  const w = binsIndex % 3;
  const e = Math.floor(binsIndex / 3) % 3;
  const s = Math.floor(binsIndex / 9) % 3;
  const n = Math.floor(binsIndex / 27);
  return { bins: [n, s, e, w], green: axis === 0 ? 'NS' : 'EW', age };
}

export function isSwitchLegal(row: number): boolean {
  return decodeState(row).age === 2;
}

export class TabularQLearning implements Controller {
  readonly name: string;
  constructor(
    public table: Float64Array,
    public exploration: number,
    private readonly random: RandomSource,
    readonly sourceName = 'Q-Learning',
  ) {
    this.name = sourceName;
  }

  getGreedyAction(observation: DecisionObservation): Action {
    const row = encodeState(observation);
    if (!observation.legalActions.includes('switch')) return 'hold';
    const holdValue = this.table[row * 2 + HOLD_INDEX] ?? 0;
    const switchValue = this.table[row * 2 + SWITCH_INDEX] ?? 0;
    return switchValue > holdValue ? 'switch' : 'hold';
  }

  decide(observation: DecisionObservation): import('../simulation/types').Decision {
    if (!observation.legalActions.includes('switch')) {
      return { action: 'hold', reason: 'Ação forçada: o mínimo verde ainda não terminou.' };
    }
    if (this.exploration > 0 && this.random.next() < this.exploration) {
      const action = this.random.next() < 0.5 ? 'hold' : 'switch';
      return { action, reason: 'ε-greedy: ação escolhida por exploração.' };
    }
    const action = this.getGreedyAction(observation);
    const row = encodeState(observation);
    const hold = this.table[row * 2 + HOLD_INDEX] ?? 0;
    const switchValue = this.table[row * 2 + SWITCH_INDEX] ?? 0;
    return {
      action,
      reason: action === 'switch'
        ? `Seleção greedy: trocar (${switchValue.toFixed(2)} > ${hold.toFixed(2)}).`
        : `Seleção greedy: manter (${hold.toFixed(2)} >= ${switchValue.toFixed(2)}); empate favorece hold.`,
    };
  }
}

export function createZeroTable(): Float64Array {
  return new Float64Array(ROW_COUNT * 2);
}

export function updateQ(
  table: Float64Array,
  stateRow: number,
  action: Action,
  reward: number,
  nextRow: number | null,
  alpha: number,
  gamma: number,
): number {
  if (table.length !== ROW_COUNT * 2) throw new Error('Tabela Q incompatível.');
  const actionIndex = action === 'hold' ? HOLD_INDEX : SWITCH_INDEX;
  const stateActionIndex = stateRow * 2 + actionIndex;
  const current = table[stateActionIndex] ?? 0;
  let target = reward;
  if (nextRow !== null) {
    const hold = table[nextRow * 2 + HOLD_INDEX] ?? 0;
    const nextObservationAge = decodeState(nextRow).age;
    const switchValue = nextObservationAge === 2 ? (table[nextRow * 2 + SWITCH_INDEX] ?? 0) : 0;
    const nextMax = nextObservationAge === 2 ? Math.max(hold, switchValue) : hold;
    target += gamma * nextMax;
  }
  const updated = current + alpha * (target - current);
  table[stateActionIndex] = updated;
  return updated;
}

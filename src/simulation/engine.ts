import type { Action, Axis, Controller, DecisionObservation, TickRecord } from './types';

export const DECISION_INTERVAL = 5;

export interface EngineSnapshot {
  readonly time: number;
  readonly green: Axis;
  readonly greenAge: number;
  readonly phase: 'green' | 'yellow' | 'allRed';
  readonly yellowAxis: Axis | null;
  readonly queues: readonly [number, number, number, number];
  readonly switches: number;
  readonly activeControllerReason: string;
  readonly lastDecisionTime: number | null;
  readonly lastAction: Action | null;
  readonly lastObservation: DecisionObservation | null;
  readonly pendingIntervalReward: number | null;
  readonly completedIntervalReward: number | null;
}

export class IntersectionEngine {
  private readonly queues: [number[], number[], number[], number[]] = [[], [], [], []];
  private time = 0;
  private green: Axis = 'NS';
  private greenAge = 0;
  private phase: 'green' | 'yellow' | 'allRed' = 'green';
  private yellowAxis: Axis | null = null;
  private yellowRemaining = 0;
  private allRedRemaining = 0;
  private switchTarget: Axis = 'EW';
  private switches = 0;
  private activeReason = 'Aguardando a primeira decisão.';
  private lastDecisionTime: number | null = null;
  private lastAction: Action | null = null;
  private lastObservation: DecisionObservation | null = null;
  private pendingReward = 0;
  private completedReward: number | null = null;
  private readonly departedWaits: number[] = [];
  private readonly tape: readonly number[];
  private readonly horizon: number;

  constructor(tape: readonly number[], horizon: number) {
    if (horizon <= 0 || horizon % DECISION_INTERVAL !== 0) throw new Error('Horizonte inválido.');
    if (tape.length !== horizon) throw new Error('A fita não corresponde ao horizonte.');
    this.tape = tape;
    this.horizon = horizon;
  }

  getObservation(): DecisionObservation {
    const queues = this.queues.map((queue) => queue.length) as [number, number, number, number];
    const legalActions: Action[] = this.phase === 'green' && this.greenAge >= 10 ? ['hold', 'switch'] : ['hold'];
    return { time: this.time, green: this.green, greenAge: this.greenAge, queues, legalActions };
  }

  applyDecision(controller: Controller): void {
    if (this.time >= this.horizon) throw new Error('O episódio terminou.');
    if (!this.atDecisionBoundary) throw new Error('Decisões só podem ocorrer em limites de intervalo.');
    const observation = this.getObservation();
    const decision = controller.decide(observation);
    if (!observation.legalActions.includes(decision.action)) {
      throw new Error('Ação ilegal solicitada ao motor.');
    }
    this.lastDecisionTime = observation.time;
    this.lastAction = decision.action;
    this.lastObservation = Object.freeze({
      ...observation,
      queues: Object.freeze([...observation.queues]) as [number, number, number, number],
      legalActions: Object.freeze([...observation.legalActions]),
    });
    this.activeReason = decision.reason;
    this.pendingReward = 0;
    this.completedReward = null;
    if (decision.action === 'switch' && observation.legalActions.includes('switch')) {
      this.switches += 1;
      this.yellowAxis = this.green;
      this.phase = 'yellow';
      this.switchTarget = this.green === 'NS' ? 'EW' : 'NS';
      this.yellowRemaining = 3;
      this.allRedRemaining = 2;
    }
  }

  advanceTick(): TickRecord {
    if (this.time >= this.horizon) throw new Error('O horizonte foi atingido.');
    const mask = this.tape[this.time] ?? 0;
    const arrivals = [0, 0, 0, 0];
    for (let index = 0; index < 4; index += 1) {
      if ((mask & (1 << index)) !== 0) {
        const queue = this.queues[index];
        if (!queue) continue;
        queue.push(this.time);
        arrivals[index] = 1;
      }
    }

    const queueLengthsBeforeService = this.queues.map((queue) => queue.length) as [number, number, number, number];
    const departures = [0, 0, 0, 0];
    if (this.phase === 'green') {
      const indexes = this.green === 'NS' ? [0, 1] : [2, 3];
      for (const index of indexes) {
        const queue = this.queues[index];
        const arrival = queue?.shift();
        if (arrival !== undefined) {
          this.departedWaits.push(this.time + 1 - arrival);
          departures[index] = 1;
        }
      }
    }

    this.time += 1;
    if (this.phase === 'green') this.greenAge += 1;
    if (this.phase === 'yellow') {
      this.yellowRemaining -= 1;
      if (this.yellowRemaining === 0) this.phase = 'allRed';
    } else if (this.phase === 'allRed') {
      this.allRedRemaining -= 1;
      if (this.allRedRemaining === 0) {
        this.phase = 'green';
        this.green = this.switchTarget;
        this.greenAge = 0;
        this.yellowAxis = null;
      }
    }

    this.pendingReward -= queueLengthsBeforeService.reduce((sum, length) => sum + length, 0);
    return Object.freeze({
      time: this.time,
      arrivals: Object.freeze(arrivals),
      departures: Object.freeze(departures),
      queues: Object.freeze(queueLengthsBeforeService),
      green: this.green,
      phase: this.phase,
      yellowAxis: this.yellowAxis,
    });
  }

  completeInterval(): number {
    this.completedReward = this.pendingReward;
    const reward = this.pendingReward;
    this.pendingReward = 0;
    return reward;
  }

  snapshot(): EngineSnapshot {
    const queues = this.queues.map((queue) => queue.length) as [number, number, number, number];
    return {
      time: this.time,
      green: this.green,
      greenAge: this.greenAge,
      phase: this.phase,
      yellowAxis: this.yellowAxis,
      queues,
      switches: this.switches,
      activeControllerReason: this.activeReason,
      lastDecisionTime: this.lastDecisionTime,
      lastAction: this.lastAction,
      lastObservation: this.lastObservation,
      pendingIntervalReward: this.pendingReward,
      completedIntervalReward: this.completedReward,
    };
  }

  get finished(): boolean {
    return this.time >= this.horizon;
  }

  get atDecisionBoundary(): boolean {
    return this.time % DECISION_INTERVAL === 0;
  }

  getMetrics(): {
    admissions: number;
    departures: number;
    remaining: number;
    observedWaitSum: number;
    observedWaits: number[];
  } {
    const departures = this.departedWaits.length;
    const observedWaits = [...this.departedWaits];
    let remaining = 0;
    for (const queue of this.queues) {
      remaining += queue.length;
      for (const arrival of queue) {
        observedWaits.push(this.time - arrival);
      }
    }
    const observedWaitSum = observedWaits.reduce((sum, wait) => sum + wait, 0);
    return { admissions: departures + remaining, departures, remaining, observedWaitSum, observedWaits };
  }
}

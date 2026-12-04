import type { Action, Axis, Controller, DecisionObservation, TickRecord } from './types';

interface Vehicle {
  readonly id: number;
  readonly arrivalTime: number;
  departureTime: number | null;
}

export interface EngineSnapshot {
  readonly time: number;
  readonly green: Axis;
  readonly greenAge: number;
  readonly phase: 'green' | 'yellow' | 'allRed';
  readonly yellowAxis: Axis | null;
  readonly queues: readonly [number, number, number, number];
  readonly arrivals: readonly number[];
  readonly departures: readonly number[];
  readonly switches: number;
  readonly ticks: readonly TickRecord[];
  readonly activeControllerReason: string;
  readonly lastDecisionTime: number | null;
  readonly lastAction: Action | null;
  readonly lastObservation: DecisionObservation | null;
  readonly pendingIntervalReward: number | null;
  readonly completedIntervalReward: number | null;
}

export class IntersectionEngine {
  private readonly queues: [Vehicle[], Vehicle[], Vehicle[], Vehicle[]] = [[], [], [], []];
  private time = 0;
  private green: Axis = 'NS';
  private greenAge = 0;
  private phase: 'green' | 'yellow' | 'allRed' = 'green';
  private yellowAxis: Axis | null = null;
  private yellowRemaining = 0;
  private allRedRemaining = 0;
  private switchTarget: Axis = 'EW';
  private nextVehicleId = 0;
  private switches = 0;
  private readonly ticks: TickRecord[] = [];
  private activeReason = 'Aguardando a primeira decisão.';
  private lastDecisionTime: number | null = null;
  private lastAction: Action | null = null;
  private lastObservation: DecisionObservation | null = null;
  private pendingReward = 0;
  private completedReward: number | null = null;
  private readonly admittedWaits: number[] = [];
  private readonly remainingArrivalTimes: number[] = [];
  private readonly tape: readonly number[];
  private readonly horizon: number;

  constructor(tape: readonly number[], horizon: number) {
    if (horizon <= 0 || horizon % 5 !== 0) throw new Error('Horizonte inválido.');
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
    if (this.time % 5 !== 0) throw new Error('Decisões só podem ocorrer em limites de intervalo.');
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
        queue.push({ id: this.nextVehicleId++, arrivalTime: this.time, departureTime: null });
        arrivals[index] = 1;
      }
    }

    const queueLengthsBeforeService = this.queues.map((queue) => queue.length) as [number, number, number, number];
    const departures = [0, 0, 0, 0];
    if (this.phase === 'green') {
      const indexes = this.green === 'NS' ? [0, 1] : [2, 3];
      for (const index of indexes) {
        const queue = this.queues[index];
        if (queue && queue.length > 0) {
          const vehicle = queue.shift();
          if (vehicle) {
            vehicle.departureTime = this.time + 1;
            this.admittedWaits.push(vehicle.departureTime - vehicle.arrivalTime);
          }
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

    const queueLengths = this.queues.map((queue) => queue.length) as [number, number, number, number];
    this.pendingReward -= queueLengthsBeforeService.reduce((sum, length) => sum + length, 0);
    const record = Object.freeze({
      time: this.time,
      arrivals: Object.freeze([...arrivals]),
      departures: Object.freeze([...departures]),
      queues: Object.freeze([...queueLengthsBeforeService]) as unknown as readonly [number, number, number, number],
      green: this.green,
      phase: this.phase,
      yellowAxis: this.yellowAxis,
    }) as TickRecord;
    this.ticks.push(record);
    return record;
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
      arrivals: Object.freeze([]),
      departures: Object.freeze([]),
      switches: this.switches,
      ticks: Object.freeze([...this.ticks]),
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

  get horizonValue(): number {
    return this.horizon;
  }

  getMetrics(): {
    admissions: number;
    departures: number;
    remaining: number;
    observedWaitSum: number;
    observedWaits: number[];
  } {
    let admissions = 0;
    let departures = 0;
    const observedWaits = [...this.admittedWaits];
    for (let index = 0; index < this.tape.length; index += 1) {
      const mask = this.tape[index] ?? 0;
      for (let approach = 0; approach < 4; approach += 1) {
        if ((mask & (1 << approach)) !== 0) admissions += 1;
      }
    }
    const departedByApproach = [0, 0, 0, 0];
    for (const tick of this.ticks) {
      for (let approach = 0; approach < 4; approach += 1) {
        if (tick.departures[approach] === 1) departedByApproach[approach] = (departedByApproach[approach] ?? 0) + 1;
      }
    }
    departures = departedByApproach.reduce((sum, value) => sum + value, 0);
    let remaining = 0;
    for (const queue of this.queues) {
      remaining += queue.length;
      for (const vehicle of queue) {
        observedWaits.push(this.horizon - vehicle.arrivalTime);
      }
    }
    const observedWaitSum = observedWaits.reduce((sum, wait) => sum + wait, 0);
    return { admissions, departures, remaining, observedWaitSum, observedWaits };
  }
}

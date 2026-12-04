export type Axis = 'NS' | 'EW';
export type Action = 'hold' | 'switch';
export type Approach = 'north' | 'south' | 'east' | 'west';

export type Queues = readonly [number, number, number, number];

export interface DecisionObservation {
  readonly time: number;
  readonly green: Axis;
  readonly greenAge: number;
  readonly queues: Queues;
  readonly legalActions: readonly Action[];
}

export interface Decision {
  readonly action: Action;
  readonly reason: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface Controller {
  readonly name: string;
  decide(observation: DecisionObservation): Decision;
}

export interface TickRecord {
  readonly time: number;
  readonly arrivals: readonly number[];
  readonly departures: readonly number[];
  readonly queues: Queues;
  readonly green: Axis;
  readonly phase: 'green' | 'yellow' | 'allRed';
  readonly yellowAxis: Axis | null;
}

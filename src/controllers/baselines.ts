import type { Action, Controller, DecisionObservation } from '../simulation/types';

export class FixedTimeController implements Controller {
  readonly name = 'Tempo fixo';
  decide(observation: DecisionObservation): import('../simulation/types').Decision {
    if (observation.legalActions.includes('switch') && observation.greenAge >= 25) {
      return { action: 'switch', reason: `O verde atingiu 25 s no eixo ${observation.green}; a troca é permitida.` };
    }
    return { action: 'hold', reason: `Tempo fixo: verde há ${observation.greenAge} s; alvo de 25 s.` };
  }
}

export class QueueHeuristicController implements Controller {
  readonly name = 'Heurística de filas';
  decide(observation: DecisionObservation): import('../simulation/types').Decision {
    const [north, south, east, west] = observation.queues;
    const ns = (north ?? 0) + (south ?? 0);
    const ew = (east ?? 0) + (west ?? 0);
    const active = observation.green === 'NS' ? ns : ew;
    const opposing = observation.green === 'NS' ? ew : ns;
    if (observation.legalActions.includes('switch') && opposing > active) {
      return { action: 'switch', reason: `Eixo oposto ${opposing} > eixo ativo ${active}; trocar agora.` };
    }
    return { action: 'hold', reason: `Eixo ativo ${active} não é menor que o oposto ${opposing}, ou o mínimo verde ainda não terminou.` };
  }
}

export interface ScenarioSettings {
  intensity: number;
  nsShare: number;
  horizon: number;
  seed: number;
}

export interface RandomSource {
  next(): number;
}

export function createXorShift32(seed: number): RandomSource {
  let state = (seed >>> 0) || 0x6d2b79f5;
  return {
    next(): number {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 0x100000000;
    },
  };
}

export function validateScenario(settings: ScenarioSettings): void {
  if (!Number.isInteger(settings.seed) || settings.seed < 0 || settings.seed > 0xffffffff) {
    throw new Error('A semente deve ser um inteiro sem sinal de 32 bits.');
  }
  if (settings.intensity < 0 || settings.intensity > 2) throw new Error('Intensidade inválida.');
  if (settings.nsShare < 0 || settings.nsShare > 1) throw new Error('Distribuição inválida.');
  if (!Number.isInteger(settings.horizon) || settings.horizon <= 0 || settings.horizon % 5 !== 0) {
    throw new Error('O horizonte deve ser positivo e múltiplo de 5 segundos.');
  }
  const probabilities = [
    settings.intensity * settings.nsShare / 2,
    settings.intensity * settings.nsShare / 2,
    settings.intensity * (1 - settings.nsShare) / 2,
    settings.intensity * (1 - settings.nsShare) / 2,
  ];
  if (probabilities.some((value) => value < 0 || value > 1)) {
    throw new Error('Uma das probabilidades por abordagem ficou fora de [0, 1].');
  }
}

export function generateArrivalTape(settings: ScenarioSettings): readonly number[] {
  validateScenario(settings);
  const random = createXorShift32(settings.seed);
  const p = [
    settings.intensity * settings.nsShare / 2,
    settings.intensity * settings.nsShare / 2,
    settings.intensity * (1 - settings.nsShare) / 2,
    settings.intensity * (1 - settings.nsShare) / 2,
  ];
  const tape: number[] = [];
  for (let tick = 0; tick < settings.horizon; tick += 1) {
    let mask = 0;
    for (let approach = 0; approach < 4; approach += 1) {
      const probability = p[approach] ?? 0;
      const draw = random.next();
      const admitted = probability === 1 || (probability > 0 && draw < probability);
      if (admitted && probability > 0) mask |= 1 << approach;
    }
    tape.push(mask);
  }
  return tape;
}

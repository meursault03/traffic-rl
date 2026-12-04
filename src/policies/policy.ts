export interface PolicyArtifact {
  readonly formatVersion: 1;
  readonly simulationVersion: '1';
  readonly encodingVersion: 'qbin-mixed-radix-v1';
  readonly qValues: readonly number[];
  readonly provenance: {
    readonly trainingParameters: Readonly<Record<string, number>>;
    readonly scenarioIds: readonly string[];
    readonly seeds: readonly number[];
  };
}

export function validatePolicy(value: unknown): asserts value is PolicyArtifact {
  if (!value || typeof value !== 'object') throw new Error('JSON de política inválido.');
  const policy = value as Partial<PolicyArtifact>;
  if (policy.formatVersion !== 1) throw new Error('Versão de formato não suportada.');
  if (policy.simulationVersion !== '1') throw new Error('Versão da simulação incompatível.');
  if (policy.encodingVersion !== 'qbin-mixed-radix-v1') throw new Error('Codificação Q incompatível.');
  if (!Array.isArray(policy.qValues) || policy.qValues.length !== 972) throw new Error('Tabela Q com tamanho inesperado.');
  if (policy.qValues.some((item) => typeof item !== 'number' || !Number.isFinite(item))) {
    throw new Error('A tabela contém valores inválidos.');
  }
  if (!policy.provenance || !Array.isArray(policy.provenance.scenarioIds) || !Array.isArray(policy.provenance.seeds)) {
    throw new Error('Proveniência ausente.');
  }
}

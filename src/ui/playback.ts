export const PLAYBACK_RATES = [1, 2] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export function getTickDuration(rate: PlaybackRate): number {
  if (!PLAYBACK_RATES.includes(rate)) throw new Error('Ritmo de reprodução inválido.');
  return 1000 / rate;
}

export function getVehicleTransitionDuration(
  rate: PlaybackRate,
  phase: 'queue' | 'crossing' | 'arrival',
  distance = 0,
): number {
  const tickDuration = getTickDuration(rate);
  if (phase === 'queue') return tickDuration * 0.8;
  if (phase === 'arrival') return Math.max(tickDuration * 1.2, distance / (140 * rate) * 1000);
  return Math.max(tickDuration * 1.35, distance / (180 * rate) * 1000);
}

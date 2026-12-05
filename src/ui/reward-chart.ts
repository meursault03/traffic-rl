const AVERAGE_WINDOW = 20;
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function drawRewardChart(canvas: HTMLCanvasElement, rewards: readonly number[], episodes: number): void {
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!context || !width || !height) return;
  const plot = context;

  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.scale(scale, scale);
  context.font = '12px system-ui';
  context.fillStyle = '#475569';
  if (!rewards.length) {
    context.textAlign = 'center';
    context.fillText('Inicie o treino para acompanhar as recompensas.', width / 2, height / 2, width - 16);
    return;
  }

  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  const movingAverage = rewards.map((reward, index) => {
    min = Math.min(min, reward);
    max = Math.max(max, reward);
    sum += reward - (rewards[index - AVERAGE_WINDOW] ?? 0);
    return sum / Math.min(index + 1, AVERAGE_WINDOW);
  });

  const padding = Math.max((max - min) * 0.07, 1);
  const lower = min - padding;
  const upper = Math.min(0, max + padding);
  const left = 72;
  const right = width - 20;
  const top = 37;
  const bottom = height - 51;
  const x = (index: number): number => left + index / (episodes - 1) * (right - left);
  const y = (value: number): number => bottom - (value - lower) / (upper - lower) * (bottom - top);

  context.fillText('Recompensa (veículo·s)', 12, 21);
  for (let i = 0; i <= 4; i += 1) {
    const value = lower + (upper - lower) * i / 4;
    const row = y(value);
    context.textAlign = 'right';
    context.fillText(number.format(value), left - 8, row + 4);
    context.strokeStyle = '#dbe4ef';
    context.beginPath();
    context.moveTo(left, row);
    context.lineTo(right, row);
    context.stroke();
  }

  context.textAlign = 'center';
  const xSteps = Math.min(episodes - 1, width < 450 ? 3 : 5);
  for (let i = 0; i <= xSteps; i += 1) {
    const index = Math.round((episodes - 1) * i / xSteps);
    context.fillText(number.format(index + 1), x(index), bottom + 20);
  }
  context.fillText('Episódio', (left + right) / 2, height - 9);

  function drawSeries(values: readonly number[], color: string, weight: number): void {
    plot.strokeStyle = color;
    plot.lineWidth = weight;
    plot.lineJoin = 'round';
    plot.beginPath();
    values.forEach((value, index) => {
      if (index === 0) plot.moveTo(x(index), y(value));
      else plot.lineTo(x(index), y(value));
    });
    plot.stroke();
    if (values.length === 1) {
      plot.fillStyle = color;
      plot.beginPath();
      plot.arc(x(0), y(values[0]!), weight + 1, 0, 2 * Math.PI);
      plot.fill();
    }
  }

  drawSeries(rewards, '#718eb5', 1);
  drawSeries(movingAverage, '#1746b0', 2.5);
}

import './styles.css';
import { IntersectionEngine } from './simulation/engine';
import { generateArrivalTape, type ScenarioSettings } from './simulation/tape';
import type { Action, Controller, DecisionObservation } from './simulation/types';
import { FixedTimeController, QueueHeuristicController } from './controllers/baselines';
import { createZeroTable, decodeState, encodeState, TabularQLearning } from './controllers/qlearning';
import { runEpisode } from './runners/run';
import { trainAsync, validateTrainingConfig, type TrainingConfig } from './runners/training';
import { validatePolicy, type PolicyArtifact } from './policies/policy';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Elemento raiz não encontrado.');

type ControllerMode = 'fixed' | 'heuristic' | 'untrained' | 'trained';

let intensity = 1.4;
let nsShare = 0.5;
let seed = 30000;
let mode: ControllerMode = 'fixed';
let horizon = 600;
let tape = generateArrivalTape({ intensity, nsShare, horizon, seed });
let engine = new IntersectionEngine(tape, horizon);
let playing = false;
let playTimer: number | null = null;
let playbackSpeed = 250;
let trainedTable = createZeroTable();
let trainedReady = false;
let trainingRewards: number[] = [];

const fixedController = new FixedTimeController();
const heuristicController = new QueueHeuristicController();
const untrainedController = new TabularQLearning(createZeroTable(), 0, { next: () => 0 }, 'Q-Learning sem treino');
const trainedController = new TabularQLearning(trainedTable, 0, { next: () => 0 }, 'Política treinada');

app.innerHTML = `
  <header class="topbar">
    <div>
      <p class="eyebrow">Seminário de Engenharia de Computação</p>
      <h1>Cruzamento inteligente</h1>
    </div>
    <div class="status-pills">
      <span id="stateStatus" class="pill">Parado</span>
      <span id="offlineStatus" class="pill ok">Offline pronto</span>
    </div>
  </header>
  <main class="layout">
    <section class="panel intersection-panel">
      <div class="intersection-header">
        <div><strong id="timeLabel">Tempo 0 / 600 s</strong><span id="boundaryLabel">Próxima decisão: 0 s</span></div>
        <div class="phase-chip" id="phaseChip">NS verde · 0 s</div>
      </div>
      <div id="intersection" class="intersection" aria-label="Representação do cruzamento">
        <div class="road road-ns"></div><div class="road road-ew"></div>
        <div class="crosswalk horizontal"></div><div class="crosswalk vertical"></div>
        <div class="approach north"><div class="queue-label">NORTE <strong id="northCount">0</strong></div><div id="northCars" class="cars"></div></div>
        <div class="approach south"><div class="queue-label">SUL <strong id="southCount">0</strong></div><div id="southCars" class="cars"></div></div>
        <div class="approach east"><div class="queue-label">LESTE <strong id="eastCount">0</strong></div><div id="eastCars" class="cars"></div></div>
        <div class="approach west"><div class="queue-label">OESTE <strong id="westCount">0</strong></div><div id="westCars" class="cars"></div></div>
        <div id="northSignal" class="signal north-signal" aria-label="Sinal norte">N</div>
        <div id="southSignal" class="signal south-signal" aria-label="Sinal sul">S</div>
        <div id="eastSignal" class="signal east-signal" aria-label="Sinal leste">L</div>
        <div id="westSignal" class="signal west-signal" aria-label="Sinal oeste">O</div>
      </div>
      <div class="controls">
        <label>Controlador
          <select id="controllerSelect">
            <option value="fixed">Tempo fixo</option>
            <option value="heuristic">Heurística de filas</option>
            <option value="untrained">Q-Learning sem treino</option>
            <option value="trained">Q-Learning treinado</option>
          </select>
        </label>
        <label>Intensidade
          <select id="intensitySelect"><option value="0.8">0,8 veículos/s</option><option value="1.4" selected>1,4 veículos/s</option><option value="1.8">1,8 veículos/s</option></select>
        </label>
        <label>Distribuição NS/EW
          <select id="shareSelect"><option value="0.5" selected>50 / 50</option><option value="0.65">65 / 35</option><option value="0.35">35 / 65</option></select>
        </label>
        <label>Semente <input id="seedInput" type="number" min="0" max="4294967295" value="30000"></label>
        <button id="playButton" class="primary">Iniciar</button>
        <button id="pauseButton">Pausar</button>
        <button id="stepButton">Avançar 1 s</button>
        <button id="resetButton">Reiniciar</button>
      </div>
    </section>

    <aside class="panel decision-panel">
      <h2>Decisão atual</h2>
      <div id="decisionReason" class="reason">Aguardando a primeira decisão.</div>
      <dl class="decision-data">
        <div><dt>Tempo</dt><dd id="decisionTime">—</dd></div>
        <div><dt>Ação</dt><dd id="decisionAction">—</dd></div>
        <div><dt>Intervalo</dt><dd id="intervalReward">Pendente</dd></div>
      </dl>
      <h3>Tabela Q da observação</h3>
      <div class="row-selectors">
        <select id="rowBins" aria-label="Linha por filas">
          <option value="current">Linha da última decisão</option>
          <option value="0">Todas as filas vazias</option>
          <option value="40">Filas médias: N/S</option>
          <option value="80">Filas altas: N/S</option>
        </select>
        <select id="rowAxis"><option value="NS">Eixo NS</option><option value="EW">Eixo EW</option></select>
      </div>
      <div id="qTable" class="q-table"></div>
      <p id="policySource" class="source">Fonte: tabela zerada</p>
    </aside>

    <section class="panel training-panel">
      <h2>Treino</h2>
      <div class="training-grid">
        <label>Episódios <input id="episodesInput" type="number" value="300" min="2"></label>
        <label>Taxa α <input id="alphaInput" type="number" value="0.10" min="0.001" max="1" step="0.01"></label>
        <label>Desconto γ <input id="gammaInput" type="number" value="0.95" min="0" max="1" step="0.01"></label>
        <label>Exploração inicial ε <input id="epsilonStartInput" type="number" value="0.30" min="0" max="1" step="0.01"></label>
        <label>Exploração final ε <input id="epsilonEndInput" type="number" value="0.02" min="0" max="1" step="0.01"></label>
      </div>
      <div class="training-actions"><button id="trainButton">Iniciar treino</button><button id="cancelTrainButton" disabled>Cancelar</button><button id="applyPolicyButton" disabled>Usar política concluída</button></div>
      <p id="trainingStatus">Pronta para treinar. A política em tela ainda é a tabela zerada.</p>
      <canvas id="rewardChart" width="560" height="180" aria-label="Recompensa acumulada por episódio"></canvas>
    </section>

    <section class="panel comparison-panel">
      <h2>Comparação</h2>
      <div class="comparison-actions">
        <button id="compareButton">Executar comparação balanceada</button>
        <select id="comparisonScenario"><option value="balanced">Balanceado 50/50</option><option value="ns">NS pesado 65/35</option><option value="ew">EW pesado 35/65</option></select>
      </div>
      <div id="comparisonTable" class="comparison-table">Selecione a comparação para calcular os 20 testes emparelhados.</div>
      <p class="caveat">Os resultados são limitados ao horizonte de 600 s e ao modelo de filas do cruzamento.</p>
    </section>
  </main>
`;

function getController(): Controller {
  if (mode === 'heuristic') return heuristicController;
  if (mode === 'untrained') return untrainedController;
  if (mode === 'trained') return trainedController;
  return fixedController;
}

function makeCars(container: HTMLElement, count: number, prefix: string): void {
  container.replaceChildren();
  for (let index = 0; index < Math.min(count, 8); index += 1) {
    const car = document.createElement('span');
    car.className = `car ${prefix}`;
    car.textContent = '';
    container.append(car);
  }
  if (count > 8) {
    const more = document.createElement('span');
    more.className = 'more';
    more.textContent = `+${count - 8}`;
    container.append(more);
  }
}

function signalLabel(axis: 'NS' | 'EW', phase: 'green' | 'yellow' | 'allRed'): string {
  if (phase === 'allRed') return 'VERMELHO';
  if (phase === 'yellow' && axis === 'NS') return 'AMARELO';
  if (phase === 'yellow' && axis === 'EW') return 'AMARELO';
  return 'VERDE';
}

function updateUI(): void {
  const snapshot = engine.snapshot();
  const [north, south, east, west] = snapshot.queues;
  document.querySelector('#timeLabel')!.textContent = `Tempo ${snapshot.time} / ${horizon} s`;
  document.querySelector('#boundaryLabel')!.textContent = `Próxima decisão: ${Math.ceil(snapshot.time / 5) * 5} s`;
  const phaseText = snapshot.phase === 'green'
    ? `${snapshot.green} verde · ${snapshot.greenAge} s`
    : snapshot.phase === 'yellow'
      ? `${snapshot.yellowAxis} amarelo`
      : 'Todos vermelhos';
  document.querySelector('#phaseChip')!.textContent = phaseText;
  document.querySelector('#northCount')!.textContent = String(north);
  document.querySelector('#southCount')!.textContent = String(south);
  document.querySelector('#eastCount')!.textContent = String(east);
  document.querySelector('#westCount')!.textContent = String(west);
  makeCars(document.querySelector('#northCars')!, north, 'north-car');
  makeCars(document.querySelector('#southCars')!, south, 'south-car');
  makeCars(document.querySelector('#eastCars')!, east, 'east-car');
  makeCars(document.querySelector('#westCars')!, west, 'west-car');

  const nsGreen = snapshot.phase === 'green' && snapshot.green === 'NS';
  const ewGreen = snapshot.phase === 'green' && snapshot.green === 'EW';
  for (const id of ['northSignal', 'southSignal']) {
    const element = document.querySelector<HTMLElement>(`#${id}`)!;
    element.className = `signal ${id} ${nsGreen ? 'green' : snapshot.phase === 'yellow' && snapshot.yellowAxis === 'NS' ? 'yellow' : 'red'}`;
    element.textContent = nsGreen ? 'V' : snapshot.phase === 'yellow' && snapshot.yellowAxis === 'NS' ? 'A' : 'R';
  }
  for (const id of ['eastSignal', 'westSignal']) {
    const element = document.querySelector<HTMLElement>(`#${id}`)!;
    element.className = `signal ${id} ${ewGreen ? 'green' : snapshot.phase === 'yellow' && snapshot.yellowAxis === 'EW' ? 'yellow' : 'red'}`;
    element.textContent = ewGreen ? 'V' : snapshot.phase === 'yellow' && snapshot.yellowAxis === 'EW' ? 'A' : 'R';
  }
  document.querySelector('#stateStatus')!.textContent = snapshot.time >= horizon ? 'Concluído' : playing ? 'Em execução' : 'Parado';
  document.querySelector('#decisionReason')!.textContent = snapshot.activeControllerReason;
  document.querySelector('#decisionTime')!.textContent = snapshot.lastDecisionTime == null ? '—' : `${snapshot.lastDecisionTime} s`;
  document.querySelector('#decisionAction')!.textContent = snapshot.lastAction == null ? '—' : snapshot.lastAction === 'hold' ? 'Manter' : 'Trocar';
  document.querySelector('#intervalReward')!.textContent =
    snapshot.completedIntervalReward == null ? 'Pendente' : `${snapshot.completedIntervalReward} veículo·s`;
  updateQTable(snapshot.lastObservation);
}

function updateQTable(observation: DecisionObservation | null): void {
  const container = document.querySelector<HTMLElement>('#qTable')!;
  const rowSelect = document.querySelector<HTMLSelectElement>('#rowBins')!;
  let row: number;
  if (rowSelect.value === 'current' && observation) {
    row = encodeState(observation);
  } else if (rowSelect.value === '0') {
    row = encodeState({ time: 0, green: 'NS', greenAge: 10, queues: [0, 0, 0, 0], legalActions: ['hold', 'switch'] });
  } else {
    row = encodeState({ time: 0, green: 'NS', greenAge: 10, queues: [4, 4, 1, 1], legalActions: ['hold', 'switch'] });
  }
  const axis = document.querySelector<HTMLSelectElement>('#rowAxis')!.value as 'NS' | 'EW';
  const decoded = decodeState(row);
  row = encodeState({ time: 0, green: axis, greenAge: decoded.age === 0 ? 0 : decoded.age === 1 ? 5 : 10,
    queues: [
      decoded.bins[0] === 0 ? 0 : decoded.bins[0] === 1 ? 2 : 5,
      decoded.bins[1] === 0 ? 0 : decoded.bins[1] === 1 ? 2 : 5,
      decoded.bins[2] === 0 ? 0 : decoded.bins[2] === 1 ? 2 : 5,
      decoded.bins[3] === 0 ? 0 : decoded.bins[3] === 1 ? 2 : 5,
    ], legalActions: decoded.age === 2 ? ['hold', 'switch'] : ['hold'] });
  const table = mode === 'trained' ? trainedTable : mode === 'untrained' ? untrainedController.table : createZeroTable();
  const switchAvailable = decoded.age === 2;
  container.innerHTML = `
    <div><span>Manter</span><strong>${(table[row * 2] ?? 0).toFixed(2)}</strong></div>
    <div><span>Trocar</span><strong>${switchAvailable ? (table[row * 2 + 1] ?? 0).toFixed(2) : 'Indisponível'}</strong></div>
  `;
  document.querySelector('#policySource')!.textContent =
    mode === 'trained' && trainedReady ? 'Fonte: política concluída localmente' :
    mode === 'trained' ? 'Fonte: política treinada (aguardando treino)' :
    mode === 'untrained' ? 'Fonte: tabela zerada' : 'Fonte: sem tabela Q ativa';
}

function applyDecisionBoundary(): void {
  if (engine.snapshot().time % 5 !== 0 || engine.finished) return;
  engine.applyDecision(getController());
}

function completeIntervalIfNeeded(): void {
  if (engine.snapshot().time % 5 === 0) engine.completeInterval();
}

function advanceOneSecond(): void {
  if (engine.finished) {
    stopPlayback();
    return;
  }
  if (engine.snapshot().time % 5 === 0) applyDecisionBoundary();
  engine.advanceTick();
  if (engine.snapshot().time % 5 === 0) completeIntervalIfNeeded();
  updateUI();
  if (engine.finished) stopPlayback();
}

function resetEpisode(): void {
  stopPlayback();
  const seedValue = Number(document.querySelector<HTMLInputElement>('#seedInput')!.value);
  if (!Number.isInteger(seedValue) || seedValue < 0 || seedValue > 0xffffffff) {
    alert('A semente deve ser um inteiro sem sinal de 32 bits.');
    return;
  }
  seed = seedValue;
  tape = generateArrivalTape({ intensity, nsShare, horizon, seed });
  engine = new IntersectionEngine(tape, horizon);
  applyDecisionBoundary();
  updateUI();
}

function startPlayback(): void {
  if (playing) return;
  playing = true;
  playTimer = window.setInterval(advanceOneSecond, playbackSpeed);
  updateUI();
}

function stopPlayback(): void {
  playing = false;
  if (playTimer !== null) window.clearInterval(playTimer);
  playTimer = null;
  updateUI();
}

function drawRewardChart(rewards: readonly number[]): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#rewardChart')!;
  const context = canvas.getContext('2d');
  if (!context || rewards.length === 0) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#f8fafc';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const min = Math.min(...rewards);
  const max = Math.max(...rewards);
  context.strokeStyle = '#2563eb';
  context.lineWidth = 2;
  context.beginPath();
  rewards.forEach((reward, index) => {
    const x = rewards.length === 1 ? 0 : index * canvas.width / (rewards.length - 1);
    const y = max === min ? canvas.height / 2 : (max - reward) * (canvas.height - 20) / (max - min) + 10;
    if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
  });
  context.stroke();
}

let trainingCancelled = false;
async function startTraining(): Promise<void> {
  try {
    const config: TrainingConfig = {
      episodes: Number(document.querySelector<HTMLInputElement>('#episodesInput')!.value),
      alpha: Number(document.querySelector<HTMLInputElement>('#alphaInput')!.value),
      gamma: Number(document.querySelector<HTMLInputElement>('#gammaInput')!.value),
      epsilonStart: Number(document.querySelector<HTMLInputElement>('#epsilonStartInput')!.value),
      epsilonEnd: Number(document.querySelector<HTMLInputElement>('#epsilonEndInput')!.value),
      seed: 20000,
      balancedNSShare: 0.5,
      nsHeavyNSShare: 0.65,
      intensity: 1.4,
      horizon: 600,
    };
    validateTrainingConfig(config);
    trainingCancelled = false;
    (document.querySelector('#trainButton') as HTMLButtonElement).disabled = true;
    (document.querySelector('#cancelTrainButton') as HTMLButtonElement).disabled = false;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 20));
    const result = await trainAsync(config, (episode, reward, epsilon) => {
      document.querySelector('#trainingStatus')!.textContent =
        `Episódio ${episode}/${config.episodes} · ε ${epsilon.toFixed(3)} · recompensa ${reward.toFixed(0)}`;
      trainingRewards.push(reward);
      if (episode % 10 === 0) drawRewardChart(trainingRewards);
    }, () => trainingCancelled);
    if (!result.cancelled) {
      trainedTable = result.table;
      trainedReady = true;
      trainedController.table = trainedTable;
      trainingRewards = result.rewards;
      drawRewardChart(trainingRewards);
      document.querySelector('#trainingStatus')!.textContent = `Treino concluído: ${config.episodes} episódios. Política pronta para aplicar.`;
      (document.querySelector('#applyPolicyButton') as HTMLButtonElement).disabled = false;
    }
  } catch (error) {
    document.querySelector('#trainingStatus')!.textContent = error instanceof Error ? error.message : 'Falha no treino.';
  } finally {
    (document.querySelector('#trainButton') as HTMLButtonElement).disabled = false;
    (document.querySelector('#cancelTrainButton') as HTMLButtonElement).disabled = true;
  }
}

function cancelTraining(): void {
  trainingCancelled = true;
  document.querySelector('#trainingStatus')!.textContent = 'Cancelamento solicitado. Conclua o lote atual antes de aplicar outra política.';
}

function compare(): void {
  const scenario = document.querySelector<HTMLSelectElement>('#comparisonScenario')!.value;
  const nsShareValue = scenario === 'ns' ? 0.65 : scenario === 'ew' ? 0.35 : 0.5;
  const policyTable = trainedReady ? trainedTable : createZeroTable();
  const controllers: { name: string; controller: Controller }[] = [
    { name: 'Tempo fixo', controller: fixedController },
    { name: 'Heurística', controller: heuristicController },
    { name: 'Q-Learning zerado', controller: untrainedController },
    { name: 'Q-Learning treinado', controller: new TabularQLearning(policyTable, 0, { next: () => 0 }, 'Treinado') },
  ];
  const rows = controllers.map(({ name, controller }) => {
    let waitSum = 0;
    let count = 0;
    let remaining = 0;
    let departures = 0;
    for (let tapeIndex = 0; tapeIndex < 20; tapeIndex += 1) {
      const result = runEpisode({
        intensity: 1.4,
        nsShare: nsShareValue,
        horizon: 600,
        seed: 30000 + (scenario === 'ns' ? 100 : scenario === 'ew' ? 200 : 0) + tapeIndex,
      }, controller);
      if (result.meanWait !== null) {
        waitSum += result.meanWait;
        count += 1;
      }
      remaining += result.remaining;
      departures += result.departures;
    }
    return { name, mean: count ? waitSum / count : null, remaining: remaining / 20, departures: departures / 20 };
  });
  document.querySelector('#comparisonTable')!.innerHTML = `
    <table><thead><tr><th>Controlador</th><th>Espera média observada</th><th>Na fila ao fim</th><th>Partidas</th></tr></thead>
    <tbody>${rows.map((row) => `<tr><td>${row.name}</td><td>${row.mean == null ? 'N/A' : `${row.mean.toFixed(2)} s`}</td><td>${row.remaining.toFixed(1)}</td><td>${row.departures.toFixed(1)}</td></tr>`).join('')}</tbody></table>`;
}

document.querySelector('#controllerSelect')!.addEventListener('change', (event) => {
  mode = (event.target as HTMLSelectElement).value as ControllerMode;
  resetEpisode();
});
document.querySelector('#intensitySelect')!.addEventListener('change', (event) => {
  intensity = Number((event.target as HTMLSelectElement).value);
  resetEpisode();
});
document.querySelector('#shareSelect')!.addEventListener('change', (event) => {
  nsShare = Number((event.target as HTMLSelectElement).value);
  resetEpisode();
});
document.querySelector('#playButton')!.addEventListener('click', startPlayback);
document.querySelector('#pauseButton')!.addEventListener('click', stopPlayback);
document.querySelector('#stepButton')!.addEventListener('click', advanceOneSecond);
document.querySelector('#resetButton')!.addEventListener('click', resetEpisode);
document.querySelector('#trainButton')!.addEventListener('click', () => void startTraining());
document.querySelector('#cancelTrainButton')!.addEventListener('click', cancelTraining);
document.querySelector('#applyPolicyButton')!.addEventListener('click', () => {
  mode = 'trained';
  (document.querySelector('#controllerSelect') as HTMLSelectElement).value = 'trained';
  resetEpisode();
  document.querySelector('#trainingStatus')!.textContent = 'Política concluída aplicada e congelada para avaliação.';
});
document.querySelector('#compareButton')!.addEventListener('click', compare);
document.querySelector('#comparisonScenario')!.addEventListener('change', compare);
document.querySelector('#rowBins')!.addEventListener('change', () => updateUI());
document.querySelector('#rowAxis')!.addEventListener('change', () => updateUI());

trainedController.table = trainedTable;
updateUI();

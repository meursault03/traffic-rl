import './styles.css';
import { DECISION_INTERVAL, IntersectionEngine } from './simulation/engine';
import { generateArrivalTape } from './simulation/tape';
import type { TickRecord, Controller, DecisionObservation } from './simulation/types';
import { FixedTimeController, QueueHeuristicController } from './controllers/baselines';
import { createZeroTable, decodeState, encodeState, HOLD_INDEX, SWITCH_INDEX, TabularQLearning } from './controllers/qlearning';
import { runEpisode } from './runners/run';
import { trainAsync, validateTrainingConfig, type TrainingConfig } from './runners/training';
import { drawRewardChart } from './ui/reward-chart';
import { getTickDuration, getVehicleTransitionDuration, type PlaybackRate } from './ui/playback';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Elemento raiz não encontrado.');

type ControllerMode = 'fixed' | 'heuristic' | 'untrained' | 'trained';


let seed = 30000;
let mode: ControllerMode = 'fixed';
const horizon = 600;
let engine = new IntersectionEngine(generateArrivalTape({ intensity: 1.4, nsShare: 0.5, horizon, seed }), horizon);
let playing = false;
let playbackFrame: number | null = null;
let playbackRate: PlaybackRate = 2;
let lastFrameTime = 0;
let playbackAccumulator = 0;
let completedTable: Float64Array | null = null;
let trainingRewards: number[] = [];
let trainingEpisodes = 300;

const fixedController = new FixedTimeController();
const heuristicController = new QueueHeuristicController();
const untrainedController = new TabularQLearning(createZeroTable(), 0, { next: () => 0 }, 'Q-Learning sem treino');
const trainedController = new TabularQLearning(createZeroTable(), 0, { next: () => 0 }, 'Política treinada');

app.innerHTML = `
  <header class="topbar">
    <div>
      <p class="eyebrow">Seminário de Engenharia de Computação</p>
      <h1>Cruzamento inteligente</h1>
    </div>
    <div class="status-pills">
      <span id="stateStatus" class="pill">Parado</span>
      <span class="pill ok">Simulação local</span>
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
        <div class="lane-marking marking-ns"></div><div class="lane-marking marking-ew"></div>
        <div id="carLayer" class="car-layer" aria-hidden="true"></div>
        <div class="stop-line stop-line-north"></div>
        <div class="stop-line stop-line-south"></div>
        <div class="stop-line stop-line-west"></div>
        <div class="stop-line stop-line-east"></div>
        <div class="approach north"><div class="queue-label">NORTE <strong id="northCount">0</strong></div></div>
        <div class="approach south"><div class="queue-label">SUL <strong id="southCount">0</strong></div></div>
        <div class="approach east"><div class="queue-label">LESTE <strong id="eastCount">0</strong></div></div>
        <div class="approach west"><div class="queue-label">OESTE <strong id="westCount">0</strong></div></div>
        <div id="northSignal" class="traffic-light north-signal" aria-label="Semáforo norte"><span class="lamp red"></span><span class="lamp yellow"></span><span class="lamp green"></span><b>N</b></div>
        <div id="southSignal" class="traffic-light south-signal" aria-label="Semáforo sul"><span class="lamp red"></span><span class="lamp yellow"></span><span class="lamp green"></span><b>S</b></div>
        <div id="eastSignal" class="traffic-light east-signal" aria-label="Semáforo leste"><span class="lamp red"></span><span class="lamp yellow"></span><span class="lamp green"></span><b>L</b></div>
        <div id="westSignal" class="traffic-light west-signal" aria-label="Semáforo oeste"><span class="lamp red"></span><span class="lamp yellow"></span><span class="lamp green"></span><b>O</b></div>
      </div>
      <div class="controls">
        <label>Controlador
          <select id="controllerSelect">
            <option value="fixed">Tempo fixo</option>
            <option value="heuristic">Heurística de filas</option>
            <option value="untrained">Q-Learning sem treino</option>
            <option value="trained" disabled>Q-Learning treinado</option>
          </select>
        </label>
        <label>Intensidade
          <select id="intensitySelect"><option value="0.8">0,8 veículos/s</option><option value="1.4" selected>1,4 veículos/s</option><option value="1.8">1,8 veículos/s</option></select>
        </label>
        <label>Distribuição NS/EW
          <select id="shareSelect"><option value="0.5" selected>50 / 50</option><option value="0.65">65 / 35</option><option value="0.35">35 / 65</option></select>
        </label>
        <label>Ritmo da reprodução
          <select id="playbackRateSelect"><option value="1">1× · tempo normal</option><option value="2" selected>2× · demonstração</option></select>
        </label>
        <label>Semente <input id="seedInput" type="number" required min="0" max="4294967295" value="30000"></label>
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
          <option value="medium">Filas médias: N/S</option>
          <option value="high">Filas altas: N/S</option>
        </select>
        <select id="rowAxis" aria-label="Eixo verde da linha"><option value="NS">Eixo NS</option><option value="EW">Eixo EW</option></select>
      </div>
      <p id="rowDetails" class="source" hidden></p>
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
      <p id="trainingStatus" role="status">Pronto para treinar.</p>
      <figure class="reward-figure">
        <figcaption>
          <strong>Recompensa por episódio</strong>
          <span class="reward-legend"><span>Por episódio</span><span>Média móvel de até 20 episódios</span></span>
        </figcaption>
        <canvas id="rewardChart" role="img" aria-label="Recompensa acumulada por episódio" aria-describedby="rewardSummary"></canvas>
        <p id="rewardSummary" class="caveat">A escala vertical se ajusta às recompensas registradas. Valores mais próximos de zero indicam menor espera total.</p>
      </figure>
    </section>

    <section class="panel comparison-panel">
      <h2>Comparação</h2>
      <div class="comparison-actions">
        <button id="compareButton">Executar comparação</button>
        <select id="comparisonScenario" aria-label="Distribuição da comparação"><option value="balanced">Balanceado 50/50</option><option value="ns">NS pesado 65/35</option><option value="ew">EW pesado 35/65</option></select>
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

type ApproachIndex = 0 | 1 | 2 | 3;
const CAR_SPACING = 43;

interface VisualCar {
  readonly element: HTMLSpanElement;
  readonly approach: ApproachIndex;
  state: 'entering' | 'waiting' | 'departing';
}

const visualCars: Record<ApproachIndex, VisualCar[]> = { 0: [], 1: [], 2: [], 3: [] };

function approachName(index: ApproachIndex): 'north' | 'south' | 'east' | 'west' {
  return (['north', 'south', 'east', 'west'] as const)[index];
}

function clearVisualCars(): void {
  document.querySelector('#carLayer')?.replaceChildren();
  for (const index of [0, 1, 2, 3] as const) visualCars[index] = [];
}

function createVisualCar(approach: ApproachIndex): VisualCar {
  const element = document.createElement('span');
  element.className = `animated-car ${approachName(approach)}-car`;
  setCarMotionDurations(element);
  document.querySelector('#carLayer')!.append(element);
  return { element, approach, state: 'entering' };
}

function setCarMotionDurations(element: HTMLElement, arrivalDistance = 0): void {
  if (element.classList.contains('is-departing')) return;
  element.style.setProperty('--queue-motion-duration', `${getVehicleTransitionDuration(playbackRate, 'queue')}ms`);
  element.style.setProperty('--arrival-motion-duration', `${getVehicleTransitionDuration(playbackRate, 'arrival', arrivalDistance)}ms`);
  element.style.setProperty('--crossing-motion-duration', `${getVehicleTransitionDuration(playbackRate, 'crossing')}ms`);
}

function setVisualPosition(car: VisualCar, left: number, top: number, angle = 0): void {
  car.element.style.left = `${left}px`;
  car.element.style.top = `${top}px`;
  car.element.style.transform = `rotate(${angle}deg)`;
}

function processVisualTick(latest: TickRecord): void {
  for (let approach = 0; approach < 4; approach += 1) {
    const index = approach as ApproachIndex;
    if (latest.arrivals[index] === 1) {
      const car = createVisualCar(index);
      visualCars[index].push(car);
      positionNewCar(car);
    }
  }

  const departingCars: { car: VisualCar; fromSpawn: boolean }[] = [];
  for (let approach = 0; approach < 4; approach += 1) {
    const index = approach as ApproachIndex;
    if (latest.departures[index] === 1) {
      const head = visualCars[index].shift();
      if (head) {
        const fromSpawn = head.state === 'entering' || head.element.classList.contains('is-entering');
        head.state = 'departing';
        departingCars.push({ car: head, fromSpawn });
      }
    }
  }
  positionWaitingCars(engine.snapshot().queues);
  for (const departure of departingCars) {
    window.requestAnimationFrame(() => departVisualCar(departure.car, departure.fromSpawn));
  }
}

function positionNewCar(car: VisualCar): void {
  const intersection = document.querySelector<HTMLElement>('#intersection')!;
  const width = intersection.clientWidth;
  const height = intersection.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  if (car.approach === 0) setVisualPosition(car, centerX - 64, -44, 180);
  if (car.approach === 1) setVisualPosition(car, centerX + 40, height + 44, 0);
  if (car.approach === 2) setVisualPosition(car, width + 7, centerY + 33, 270);
  if (car.approach === 3) setVisualPosition(car, -56, centerY - 71, 90);
  car.element.classList.add('is-entering');
  const finishArrival = (event: TransitionEvent): void => {
    if (event.target !== car.element || (event.propertyName !== 'left' && event.propertyName !== 'top')) return;
    if (car.state === 'waiting') car.element.classList.remove('is-entering');
    car.element.removeEventListener('transitionend', finishArrival);
  };
  car.element.addEventListener('transitionend', finishArrival);
  void car.element.offsetWidth;
  window.requestAnimationFrame(() => {
    if (car.state !== 'entering') return;
    car.state = 'waiting';
    positionWaitingCars(engine.snapshot().queues);
  });
}

function departVisualCar(car: VisualCar, fromSpawn: boolean): void {
  if (car.state !== 'departing') return;
  const startLeft = Number.parseFloat(window.getComputedStyle(car.element).left);
  const startTop = Number.parseFloat(window.getComputedStyle(car.element).top);
  car.element.classList.remove('is-entering');
  car.element.classList.add('is-departing');
  const intersection = document.querySelector<HTMLElement>('#intersection')!;
  const width = intersection.clientWidth;
  const height = intersection.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  let destination: readonly [left: number, top: number];
  if (car.approach === 0) destination = [centerX - 64, height + 44];
  else if (car.approach === 1) destination = [centerX + 40, -44];
  else if (car.approach === 2) destination = [-56, centerY + 33];
  else destination = [width + 7, centerY - 71];
  const distance = Math.hypot(destination[0] - startLeft, destination[1] - startTop);
  const duration = getVehicleTransitionDuration(playbackRate, fromSpawn ? 'arrival' : 'crossing', distance);
  car.element.style.setProperty('--crossing-motion-duration', `${duration}ms`);
  setVisualPosition(car, destination[0], destination[1], car.approach === 0 ? 180 : car.approach === 1 ? 0 : car.approach === 2 ? 270 : 90);
  window.setTimeout(() => car.element.remove(), duration + 80);
}

function positionWaitingCars(queues: readonly [number, number, number, number]): void {
  const intersection = document.querySelector<HTMLElement>('#intersection')!;
  const width = intersection.clientWidth;
  const height = intersection.clientHeight;
  const centerX = width / 2;
  const centerY = height / 2;
  for (let approach = 0; approach < 4; approach += 1) {
    const index = approach as ApproachIndex;
    const cars = visualCars[index].filter((car) => car.state === 'waiting');
    const visibleCount = Math.min(queues[index], cars.length, 8);
    cars.forEach((car, positionIndex) => {
      car.element.style.display = positionIndex < visibleCount ? '' : 'none';
    });
    cars.slice(0, visibleCount).forEach((car, positionIndex) => {
      let targetLeft: number;
      let targetTop: number;
      let angle: number;
      if (index === 0) [targetLeft, targetTop, angle] = [centerX - 64, centerY - 150 - positionIndex * CAR_SPACING, 180];
      else if (index === 1) [targetLeft, targetTop, angle] = [centerX + 40, centerY + 107 + positionIndex * CAR_SPACING, 0];
      else if (index === 2) [targetLeft, targetTop, angle] = [centerX + 114 + positionIndex * CAR_SPACING, centerY + 33, 270];
      else [targetLeft, targetTop, angle] = [centerX - 143 - positionIndex * CAR_SPACING, centerY - 71, 90];
      const currentLeft = Number.parseFloat(car.element.style.left);
      const currentTop = Number.parseFloat(car.element.style.top);
      const arrivalDistance = Math.hypot(targetLeft - currentLeft, targetTop - currentTop);
      if (arrivalDistance > 0) setCarMotionDurations(car.element, arrivalDistance);
      setVisualPosition(car, targetLeft, targetTop, angle);
    });
  }
}

function updateUI(): void {
  const snapshot = engine.snapshot();
  const [north, south, east, west] = snapshot.queues;
  const intersection = document.querySelector<HTMLElement>('#intersection')!;
  intersection.classList.toggle('is-playing', playing);
  intersection.classList.toggle('ns-flow', snapshot.phase === 'green' && snapshot.green === 'NS');
  intersection.classList.toggle('ew-flow', snapshot.phase === 'green' && snapshot.green === 'EW');
  intersection.classList.toggle('is-paused', !playing);
  document.querySelector('#timeLabel')!.textContent = `Tempo ${snapshot.time} / ${horizon} s`;
  const nextDecision = Math.ceil(snapshot.time / DECISION_INTERVAL) * DECISION_INTERVAL;
  document.querySelector('#boundaryLabel')!.textContent =
    snapshot.time === horizon ? 'Horizonte atingido' : nextDecision < horizon ? `Próxima decisão: ${nextDecision} s` : 'Último intervalo do episódio';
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

  const signalState = (axis: 'NS' | 'EW'): string => {
    if (snapshot.phase === 'green' && snapshot.green === axis) return 'green';
    if (snapshot.phase === 'yellow' && snapshot.yellowAxis === axis) return 'yellow';
    return 'red';
  };
  const ns = signalState('NS');
  const ew = signalState('EW');
  for (const [id, position, state] of [
    ['northSignal', 'north', ns], ['southSignal', 'south', ns],
    ['eastSignal', 'east', ew], ['westSignal', 'west', ew],
  ] as const) {
    document.querySelector(`#${id}`)!.className = `traffic-light ${position}-signal ${state}`;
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
  const details = document.querySelector<HTMLElement>('#rowDetails')!;
  const axisSelect = document.querySelector<HTMLSelectElement>('#rowAxis')!;
  axisSelect.disabled = rowSelect.value === 'current';
  const table = mode === 'trained' ? trainedController.table : mode === 'untrained' ? untrainedController.table : null;
  document.querySelector('#policySource')!.textContent =
    mode === 'trained' ? 'Fonte: política local aplicada' :
    mode === 'untrained' ? 'Fonte: tabela zerada' : 'Fonte: sem tabela Q ativa';
  details.hidden = !table || (rowSelect.value === 'current' && !observation);
  if (details.hidden || !table) {
    container.textContent = table ? 'Avance 1 s para registrar a primeira decisão.' : 'Selecione um controlador Q-Learning.';
    return;
  }

  const queues = rowSelect.value === '0' ? [0, 0, 0, 0] as const :
    rowSelect.value === 'medium' ? [2, 2, 0, 0] as const : [5, 5, 0, 0] as const;
  const row = encodeState(rowSelect.value === 'current' && observation ? observation : {
    time: 0, green: axisSelect.value === 'EW' ? 'EW' : 'NS', greenAge: 10, queues, legalActions: ['hold', 'switch'],
  });
  const { age, bins, green } = decodeState(row);
  const binLabels = ['0', '1–3', '4+'];
  const ageLabels = ['0–4', '5–9', '10+'];
  details.textContent = `Verde ${green} há ${ageLabels[age]} s · Faixas de fila N/S/L/O: ${bins.map((bin) => binLabels[bin]).join(' / ')}`;
  if (rowSelect.value === 'current') axisSelect.value = green;
  container.innerHTML = `
    <div><span>Manter</span><strong>${table[row * 2 + HOLD_INDEX]!.toFixed(2)}</strong></div>
    <div><span>Trocar</span><strong>${age === 2 ? table[row * 2 + SWITCH_INDEX]!.toFixed(2) : 'Indisponível'}</strong></div>
  `;
}

function advanceOneSecond(): void {
  if (engine.finished) {
    stopPlayback();
    return;
  }
  if (engine.atDecisionBoundary) engine.applyDecision(getController());
  const tick = engine.advanceTick();
  if (engine.atDecisionBoundary) engine.completeInterval();
  processVisualTick(tick);
  updateUI();
  if (engine.finished) stopPlayback();
}

function resetEpisode(): void {
  const seedInput = document.querySelector<HTMLInputElement>('#seedInput')!;
  const seedValue = seedInput.valueAsNumber;
  if (!seedInput.checkValidity()) {
    seedInput.reportValidity();
    seedInput.value = String(seed);
  } else {
    seed = seedValue;
  }
  const intensity = Number(document.querySelector<HTMLSelectElement>('#intensitySelect')!.value);
  const nsShare = Number(document.querySelector<HTMLSelectElement>('#shareSelect')!.value);
  mode = document.querySelector<HTMLSelectElement>('#controllerSelect')!.value as ControllerMode;
  engine = new IntersectionEngine(generateArrivalTape({ intensity, nsShare, horizon, seed }), horizon);
  clearVisualCars();
  stopPlayback();
}

function startPlayback(): void {
  if (playing || engine.finished) return;
  playing = true;
  lastFrameTime = 0;
  playbackAccumulator = 0;
  updateUI();
  playbackFrame = window.requestAnimationFrame(runPlaybackFrame);
}

function runPlaybackFrame(frameTime: number): void {
  if (!playing) return;
  if (lastFrameTime === 0) lastFrameTime = frameTime;
  const elapsed = Math.min(frameTime - lastFrameTime, 1000);
  lastFrameTime = frameTime;
  playbackAccumulator += elapsed;

  const tickDuration = getTickDuration(playbackRate);
  let processedTicks = 0;
  while (playbackAccumulator >= tickDuration && processedTicks < 4 && playing) {
    playbackAccumulator -= tickDuration;
    advanceOneSecond();
    processedTicks += 1;
  }
  if (playing) playbackFrame = window.requestAnimationFrame(runPlaybackFrame);
}

function stopPlayback(): void {
  playing = false;
  if (playbackFrame !== null) window.cancelAnimationFrame(playbackFrame);
  playbackFrame = null;
  lastFrameTime = 0;
  playbackAccumulator = 0;
  updateUI();
}

const rewardCanvas = document.querySelector<HTMLCanvasElement>('#rewardChart')!;
function renderTrainingChart(): void {
  drawRewardChart(rewardCanvas, trainingRewards, trainingEpisodes);
  const latest = trainingRewards.at(-1);
  document.querySelector('#rewardSummary')!.textContent = latest === undefined
    ? 'Valores mais próximos de zero indicam menor espera total.'
    : `Episódios registrados: ${trainingRewards.length}/${trainingEpisodes}. Última recompensa: ${latest.toLocaleString('pt-BR')} veículo·s. Valores mais próximos de zero indicam menor espera total.`;
}
new ResizeObserver(renderTrainingChart).observe(rewardCanvas);

let trainingCancelled = false;
async function startTraining(): Promise<void> {
  try {
    const config: TrainingConfig = {
      episodes: document.querySelector<HTMLInputElement>('#episodesInput')!.valueAsNumber,
      alpha: document.querySelector<HTMLInputElement>('#alphaInput')!.valueAsNumber,
      gamma: document.querySelector<HTMLInputElement>('#gammaInput')!.valueAsNumber,
      epsilonStart: document.querySelector<HTMLInputElement>('#epsilonStartInput')!.valueAsNumber,
      epsilonEnd: document.querySelector<HTMLInputElement>('#epsilonEndInput')!.valueAsNumber,
      seed: 20000,
      balancedNSShare: 0.5,
      nsHeavyNSShare: 0.65,
      intensity: 1.4,
      horizon: 600,
    };
    validateTrainingConfig(config);
    trainingCancelled = false;
    trainingRewards = [];
    trainingEpisodes = config.episodes;
    renderTrainingChart();
    document.querySelector('#trainingStatus')!.textContent = 'Iniciando treino…';
    (document.querySelector('#trainButton') as HTMLButtonElement).disabled = true;
    (document.querySelector('#cancelTrainButton') as HTMLButtonElement).disabled = false;
    (document.querySelector('#applyPolicyButton') as HTMLButtonElement).disabled = true;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 20));
    const result = await trainAsync(config, (episode, reward, epsilon) => {
      trainingRewards.push(reward);
      if (episode === 1 || episode % 10 === 0) {
        document.querySelector('#trainingStatus')!.textContent =
          `Episódio ${episode}/${config.episodes} · ε ${epsilon.toFixed(3)} · recompensa ${reward.toFixed(0)}`;
        renderTrainingChart();
      }
    }, () => trainingCancelled);
    renderTrainingChart();
    if (result.cancelled) {
      document.querySelector('#trainingStatus')!.textContent = `Treino cancelado após ${result.rewards.length} episódios.`;
    } else {
      completedTable = result.table;
      document.querySelector('#trainingStatus')!.textContent = `Treino concluído: ${config.episodes} episódios. Política pronta para aplicar.`;
      document.querySelector('#comparisonTable')!.textContent = 'Execute a comparação para incluir a política recém-treinada.';
    }
  } catch (error) {
    document.querySelector('#trainingStatus')!.textContent = error instanceof Error ? error.message : 'Falha no treino.';
  } finally {
    (document.querySelector('#applyPolicyButton') as HTMLButtonElement).disabled = completedTable === null;
    (document.querySelector('#trainButton') as HTMLButtonElement).disabled = false;
    (document.querySelector('#cancelTrainButton') as HTMLButtonElement).disabled = true;
  }
}

function cancelTraining(): void {
  trainingCancelled = true;
  document.querySelector('#trainingStatus')!.textContent = 'Cancelamento solicitado…';
}

function compare(): void {
  const scenario = document.querySelector<HTMLSelectElement>('#comparisonScenario')!.value;
  const firstSeed = scenario === 'ns' ? 30100 : scenario === 'ew' ? 30200 : 30000;
  const tapeCount = 20;
  const nsShareValue = scenario === 'ns' ? 0.65 : scenario === 'ew' ? 0.35 : 0.5;
  const tapes = Array.from({ length: tapeCount }, (_, index) =>
    generateArrivalTape({ intensity: 1.4, nsShare: nsShareValue, horizon, seed: firstSeed + index }),
  );
  const controllers: { name: string; controller: Controller }[] = [
    { name: 'Tempo fixo', controller: fixedController },
    { name: 'Heurística', controller: heuristicController },
    { name: 'Q-Learning zerado', controller: untrainedController },
  ];
  if (completedTable) {
    controllers.push({
      name: 'Q-Learning treinado',
      controller: new TabularQLearning(completedTable, 0, { next: () => 0 }, 'Treinado'),
    });
  }
  const rows = controllers.map(({ name, controller }) => {
    let waitSum = 0;
    let p95Sum = 0;
    let count = 0;
    let remaining = 0;
    let departures = 0;
    for (const tape of tapes) {
      const result = runEpisode(tape, controller);
      if (result.meanWait !== null && result.p95Wait !== null) {
        waitSum += result.meanWait;
        p95Sum += result.p95Wait;
        count += 1;
      }
      remaining += result.remaining;
      departures += result.departures;
    }
    return {
      name, mean: count ? waitSum / count : null, p95: count ? p95Sum / count : null,
      remaining: remaining / tapeCount, departures: departures / tapeCount,
    };
  });
  const delay = (value: number | null): string =>
    value === null ? 'N/A' : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} s`;
  const nsPercent = Math.round(nsShareValue * 100);
  document.querySelector('#comparisonTable')!.innerHTML = `
    <p id="comparisonContext">Demanda NS/EW ${nsPercent}/${100 - nsPercent}, intensidade 1,4 · ${tapeCount} fitas de ${horizon} s · sementes ${firstSeed}–${firstSeed + tapeCount - 1}. ${completedTable ? 'Q-Learning treinado usa o último treino concluído.' : 'Conclua um treino para incluir o Q-Learning treinado.'}</p>
    <div class="comparison-scroll" role="region" aria-label="Resultados da comparação" tabindex="0">
    <table aria-describedby="comparisonContext">
      <thead><tr><th scope="col">Controlador</th><th scope="col">Espera média observada</th><th scope="col">P95 médio por episódio</th><th scope="col">Na fila ao fim</th><th scope="col">Partidas</th></tr></thead>
      <tbody>${rows.map((row) => `<tr><th scope="row">${row.name}</th><td>${delay(row.mean)}</td><td>${delay(row.p95)}</td><td>${row.remaining.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</td><td>${row.departures.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</td></tr>`).join('')}</tbody>
    </table>
    </div>`;
}

for (const id of ['controllerSelect', 'intensitySelect', 'shareSelect']) {
  document.querySelector(`#${id}`)!.addEventListener('change', resetEpisode);
}
document.querySelector('#playbackRateSelect')!.addEventListener('change', (event) => {
  playbackRate = Number((event.target as HTMLSelectElement).value) as PlaybackRate;
  document.querySelectorAll<HTMLElement>('.animated-car').forEach(setCarMotionDurations);
});
document.querySelector('#playButton')!.addEventListener('click', startPlayback);
document.querySelector('#pauseButton')!.addEventListener('click', stopPlayback);
document.querySelector('#stepButton')!.addEventListener('click', advanceOneSecond);
document.querySelector('#resetButton')!.addEventListener('click', resetEpisode);
document.querySelector('#trainButton')!.addEventListener('click', () => void startTraining());
document.querySelector('#cancelTrainButton')!.addEventListener('click', cancelTraining);
document.querySelector('#applyPolicyButton')!.addEventListener('click', () => {
  if (!completedTable) return;
  const select = document.querySelector<HTMLSelectElement>('#controllerSelect')!;
  select.querySelector<HTMLOptionElement>('option[value="trained"]')!.disabled = false;
  trainedController.table = completedTable;
  select.value = 'trained';
  resetEpisode();
  document.querySelector('#trainingStatus')!.textContent = 'Política concluída aplicada e congelada para avaliação.';
});
document.querySelector('#compareButton')!.addEventListener('click', compare);
document.querySelector('#comparisonScenario')!.addEventListener('change', compare);
document.querySelector('#rowBins')!.addEventListener('change', () => updateUI());
document.querySelector('#rowAxis')!.addEventListener('change', () => updateUI());

updateUI();

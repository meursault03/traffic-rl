# Architecture

## Decision status

**Approved** means explicitly established by the project requirements. **Proposed** means recommended for approval. **Open** means a choice needs discussion or implementation evidence.

**Approved** The offline browser demo compares fixed-time, queue heuristic, and tabular Q-Learning controllers under equivalent conditions. Phase rules have a single owner. The simulation runs independently of React, rendering, training, and wall-clock time. Use strict TypeScript for the implementation.

| Status and problem | Recommendation, alternatives, and implications |
| --- | --- |
| **Proposed** Model traffic at the lowest useful fidelity | Use discrete FIFO queues with interpolated visual motion. Vehicle physics would require geometry, spacing and calibration. Queue dynamics give the seminar deterministic traces with explicit fidelity limits. Approve the numerical timing and demand defaults with the model. [Simulation](SIMULATION.md) |
| **Proposed** Encode decisions compactly | Use per-approach count bins, active axis and minimum-green age. Group totals reduce table size further and hide lane imbalance. Raw queues make the table grow with the maximum observed length. The proposed encoding stays small and creates observable aliasing. [Q-Learning](RL.md) |
| **Proposed** Connect the learning objective to the demonstration | Reward negative accumulated queue delay. Throughput or a weighted switch penalty would optimize a different target. Shared clearance imposes a measurable switching cost. Use the documented horizon, seeds and metrics to compare policies. [Q-Learning](RL.md) · [Experiments](EXPERIMENTS.md) |
| **Proposed** Keep the interface and stack proportionate | Use Vite for local development and the static build, React for playback and training state, and CSS/DOM for four lanes with bounded visible vehicles. Vite with vanilla TypeScript is viable if the UI state remains small. Canvas 2D would reduce per-vehicle DOM work if profiling shows a bottleneck, while requiring separate accessible readouts. Draw simple metric charts with browser SVG and a companion data table. Chart.js becomes useful if multiple complex chart interactions are needed. |
| **Proposed** Validate without expanding the toolchain | Use Vitest for pure logic and runner fixtures alongside Vite. A built-in test runner would be viable with a stable TypeScript execution setup. Skip browser test infrastructure initially and rehearse the deployed build manually on the presentation machine. |
| **Open** Establish practical browser training budget | Start with bounded work batches on the main thread and yield between them for progress and cancel. Compare a Web Worker only if measured batch durations or visible input delays remain too high on the presentation machine. A worker adds messaging and lifecycle overhead. Either approach must produce the same tables and metrics for the same inputs. [Roadmap](ROADMAP.md) |
| **Proposed** Limit comparison UI workload | Use one live viewport plus a result table and a queue plot driven by shared tape data. Synchronized views make timing differences more visible and increase layout, playback and projector testing work. Add them only after the single-view demonstration is ready. [Interface](UI.md) |
| **Proposed** Carry a trained policy into the offline demo | Use a small versioned JSON artifact. JS code or local storage alone makes provenance or transfer harder. Import and validate the bundled artifact using the same loader as any future file picker. [Product scope](PRODUCT.md) |

The current implementation uses vanilla TypeScript and DOM controls with a Canvas 2D reward chart. Canvas fits the existing renderer and requires a separate textual summary. The engine emits each tick directly and exposes a constant-size playback snapshot. The evaluator owns the queue trace because it needs the complete episode. Training and playback consume ticks without keeping that trace. See the [current interface](UI.md) and [simulation metrics](SIMULATION.md).

## Proposed layout and dependency direction

The paths below describe future work. Create each directory when its first milestone needs it.

```text
src/
  simulation/    # Phase rules, queues, episode clock, arrival tape generation
  controllers/   # Shared contract, fixed-time and heuristic policies, Q-Learning
  runners/       # Shared episode stepping, training and fixed-policy evaluation
  metrics/       # Queue trace, episode totals and experiment aggregation
  policies/      # JSON codec and compatibility validation
  ui/            # React controls, readouts, visualization and charts
  demo/          # Bundled policy, reproducibility manifest and result data
tests/           # Core and runner tests with small replay fixtures
```

The simulation owns its types and phase rules and imports no other project module. Controllers use simulation observation types. Metrics consume simulation events and observations. The policy codec uses the Q-table definition. Runners coordinate the engine, controllers and metric collection, with a training-specific update path. The UI depends on runners, view data, the policy loader and bundled artifacts. The core never imports the UI. Environment tape generation has no dependency on agent randomness.

## Shared decision contract

Proposed TypeScript contract. The observation is detached from internal engine storage.

```ts
type Action = 'hold' | 'switch'

type DecisionObservation = Readonly<{
  time: number
  green: 'NS' | 'EW'
  greenAge: number
  queues: readonly [north: number, south: number, east: number, west: number]
  legalActions: readonly Action[]
}>

interface Controller {
  decide(observation: DecisionObservation): Decision
}
```

`Decision` carries the requested `action` and a structured reason for the UI, such as a constrained choice, timer, queue comparison, exploration, or greedy selection. Localize reason text in the UI. The engine is authoritative for eligibility and phase transitions. The runner measures the result and records the observation and action, interval reward, and optional Q-values from the decision. A Q-table update belongs to the Q-Learning implementation and is invoked only by the training runner.

## Data flow and presentation

1. Build an episode from validated demand and horizon, an arrival tape, and an explicit controller. Start clock and queues from the common initial conditions.
2. At each decision boundary, read the engine observation, request one action, and apply it through the engine. Advance five explicit ticks, producing phase, queue and discharge data. Use those records for the interval reward and metrics.
3. Training supplies a learner, updates once after each interval and emits progress per batch. Evaluation accepts a greedy policy, runs the same episode mechanics and aggregates metrics. A result is tied to its controller, settings and arrival tape.
4. Playback steps through the same simulation rules. The UI uses a wall-clock scheduler for pacing and interpolates isolated snapshots for rendering. It can discard visual frames without changing simulated history. Presentation receives detached read-only data and has no direct write access to engine state.

## Policy and offline delivery

Use JSON with a format version, environment and Q-encoding compatibility version, a fixed-order flat Q-value array, and training provenance (parameters, scenario IDs and seeds). Tie behavior follows the versioned encoding. Freeze the schema and numeric shape before producing experiments. Validate the file size before parsing user-provided data, then reject unsupported versions, invalid provenance, unexpected array lengths, non-finite values, and nonzero illegal cells. Load only after validation succeeds. Preserve the previously selected policy on failure.

Bundle demo artifacts and assets in Vite's static output. Rehearse from a local HTTP server with the network disconnected. A normal development setup may need internet once to install dependencies. The prepared demonstration uses local assets, no CDN and no external services. See [the demo flow](UI.md).

## Testing strategy

- Verify small deterministic fixtures for arrival-tape generation, FIFO service, conservation, legal actions, minimum green, clearance and horizon termination.
- Verify baseline rules, row encoding, action masking, seeded exploration, one numeric Q update, terminal targets, and deterministic frozen decisions.
- Run replay integration tests that check identical arrivals across controllers, equivalent traces for an identical run, unchanged Q-values during evaluation, metric treatment of remaining vehicles, and policy round trips with incompatible input rejection.
- Rehearse the built UI at the intended projector resolution with keyboard controls and disconnected networking. Confirm progress and cancellation responsiveness while training and verify the policy and results fallback on a fresh load.

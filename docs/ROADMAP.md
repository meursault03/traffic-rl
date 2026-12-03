# Implementation roadmap

Implementation begins after the foundational documents are reviewed and the consequential proposals are approved. One student can work through the sequence. Each milestone leaves a testable result. An initial planning estimate for the MVP is **45–65 focused hours**, with the largest uncertainty in browser interaction, experiment review and rehearsal. Re-estimate after the deterministic runner and after testing the first visual playback.

### 1. Deterministic engine

- After design approval, initialize the TypeScript toolchain. Implement arrival tapes, tick clock, FIFO queues, signal rules and horizon.
- Deliver a headless simulation that accepts explicit actions, produces a tick trace, replays arrivals, and conserves vehicles.
- Test a known tape, empty approaches, simultaneous service, FIFO, clearance and termination. [Simulation](SIMULATION.md) · [Architecture](ARCHITECTURE.md)

### 2. Shared controller contract

- After 1, expose detached observations, the action mask and the decision interface.
- Deliver a fixture controller that completes an episode through the shared contract. Illegal actions leave simulation state unchanged.
- Test action eligibility at phase boundaries, rejection of illegal actions and observation isolation. [Architecture](ARCHITECTURE.md) · [Simulation](SIMULATION.md)

### 3. Conventional controllers

- After 2, implement fixed-time and queue heuristic controllers through the common interface.
- Run both on the same fixture and expose the reasons for timer and queue-based decisions.
- Verify the fixed green target, strict queue comparison, ties and forced holds. [Experiments](EXPERIMENTS.md)

### 4. Tabular Q-Learning

- After 2, implement encoding, action masking, seeded selection and the update rule.
- Deliver a learner that explains decisions and updates its table from explicit transitions.
- Check index bounds, seeded exploration, the numerical TD example and terminal handling. [Q-Learning](RL.md)

### 5. Headless runners and policy artifacts

- After 3 and 4, share episode mechanics across training, evaluation and metrics. Add policy JSON round trips.
- Produce a trained policy and a matched evaluation of all controllers from fixed seeds.
- Verify deterministic training, frozen evaluation, accounting at the horizon and rejection of incompatible policies. [Architecture](ARCHITECTURE.md) · [Experiments](EXPERIMENTS.md)

### 6. Integrated correctness and reproducibility

- After 5, combine the earlier unit checks with cross-module replay fixtures.
- Document one test command that covers critical invariants and a replay fixture for every controller.
- Check tape digests and repeat an identical run. Cover starvation, remaining vehicles, zero demand and metric arithmetic. [Simulation](SIMULATION.md) · [Experiments](EXPERIMENTS.md)

### 7. Simulation playback

- After 6, build one intersection view with playback, demand and seed controls.
- Replay a seeded episode in every controller mode, showing phases, queues and the latest decision.
- Check play, pause, step and reset. Verify that playing and single-stepping produce the same history and that the view is readable on the projector. [Product](PRODUCT.md) · [Interface](UI.md)

### 8. Training and Q-table inspection

- After 7, add validated inputs, batched training, progress, cancellation, Q-table inspection and bundled policy loading.
- Let the presenter explain the legal actions, Q-values and interval reward, then use a frozen trained policy.
- Verify invalid inputs and cancellation. Compare batched and headless outputs and measure responsiveness on the presentation machine before deciding on a worker. [Q-Learning](RL.md) · [Architecture](ARCHITECTURE.md) · [Interface](UI.md)

### 9. Comparison and documented experiments

- After 6, freeze the protocol and run the headless experiments. Use the UI from 7 and 8 to present the results.
- Show paired comparisons in one view. Bundle actual results, source revision, seeds and the preselected policy.
- Check tape pairings, recompute aggregates and review the interpretation of censored waits and variability. [Experiments](EXPERIMENTS.md) · [Interface](UI.md)

### 10. Offline rehearsal

- After 9, build the static demo and prepare the browser and slide fallbacks.
- Complete the 9 min 30 s flow from a fresh local load, including the recorded training path.
- Rehearse with the network disconnected. Check keyboard use, projector legibility, loaded artifacts and fallback results. [Product](PRODUCT.md) · [Interface](UI.md)

An occasional contributor can review the numerical example, rehearse from the documented script, review Portuguese copy, or adapt verified result plots for slides. Side-by-side playback and manual artifact import can follow the MVP once the presenter has completed the offline rehearsal.

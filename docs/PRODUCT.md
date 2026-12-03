# Product scope

`traffic-rl` is the practical segment of a 60-minute Computer Engineering seminar. The Brazilian Portuguese interface should let the audience connect state, action, reward, policy, exploration and exploitation to a visible decision at one intersection. One student owns the MVP.

## Required outcomes and proposed MVP

| User interaction | Acceptance criteria |
| --- | --- |
| Configure traffic and playback | A user can set total intensity, choose a directional split and enter a seed. They can play, pause, advance one tick, and reset. Reset starts from the documented initial conditions and reproduces the arrival tape for the same settings. |
| Observe the intersection | The screen shows four approaches, queues, vehicle arrivals and departures, and green, yellow and red indications. Route the controller's decision through the same signal constraints in every mode. Labels keep signal states distinguishable on a projector without color. |
| Switch among controller modes | Provide fixed-time, queue heuristic, untrained Q-Learning and trained Q-Learning. Switching restarts the run with the same scenario and seed. The current decision displays the timer, queue comparison, minimum-green constraint or Q-Learning rationale that determined the choice. |
| Investigate learning | Show the state recorded at the last decision, action, relevant legal Q-values, and reward once the interval ends. Inspect the Q-table row for the selected or current state. In training mode, let the user set episode count, learning rate, discount factor and exploration range, then track progress and cancel. Display completion or cancellation and allow playback with the completed policy. |
| Compare outcomes | Offer a replay or comparison results view for common conditions, with the documented delay and queue metrics. Make scenario, controller policies, seed or tape provenance, and horizon visible. Provide precomputed results and allow a matched comparison to be rerun. |
| Present offline | Load a bundled trained policy and reproducible results on a fresh browser session on the prepared machine with networking disconnected. The planned nine-to-ten-minute segment passes without waiting for a full training run. |

The proposed MVP is one simulation view, one panel combining decisions and Q-table inspection, one training section, and one comparison view. The exact presentation and comparison layout is provisional. See the [interface](UI.md), [experimental protocol](EXPERIMENTS.md) and [implementation sequence](ROADMAP.md).

## Optional after the rehearsal-ready MVP

- Synchronized side-by-side replays using the same arrival tape and simulated time.
- Local file-picker import and download controls for policy JSON or experiment results. The bundled policy and reproducibility artifacts already use the technical policy format in the MVP.
- Additional demand presets, richer policy inspection, or a second queue plot when a specific seminar question warrants it.

## Non-goals

- Real junction control, traffic-engineering calibration, or transportation planning.
- Multi-intersection networks, turns, pedestrians, spillback, and individual vehicle physics.
- Neural networks, Deep Q-Learning, or other RL algorithms.
- Accounts, backend, databases, online services, or competitive benchmarking beyond the documented scenarios.
- A required win for Q-Learning. The demonstration succeeds when the comparisons are fair and their outcomes can be explained.

# Simulation

The simulation must be deterministic and independent of rendering, browser timers, and controllers. The topology, timing, and demand model below are **Proposed** educational defaults.

## Intersection and demand

Use one isolated four-way intersection with one incoming FIFO queue per approach, in north, south, east, west order. Vehicles go straight through and leave the model at discharge. A north–south (NS) green serves north and south simultaneously. An east–west (EW) green serves east and west simultaneously. Each green approach can discharge one vehicle per tick. Red approaches and both clearance phases discharge zero.

Each tick admits at most one vehicle per approach. Generate independent Bernoulli draws in the fixed approach order, with constant probabilities within each episode. For total intensity `I` vehicles per simulated second and NS demand share `s`, each NS approach has probability `I × s / 2` and each EW approach has probability `I × (1 − s) / 2`. Validate that all four probabilities lie in [0, 1]. Proposed UI presets are 0.8, 1.4 and 1.8 vehicles/s and splits of 50/50, 65/35 and 35/65 (NS/EW). The share describes expected demand. The realized split varies across tapes.

Generate an arrival tape for the full horizon before starting the episode, with one four-bit mask per tick. Use an explicit, versioned seed-to-tape algorithm with an unsigned 32-bit seed and a fixed four-draw order even for probabilities of zero or one. **Approved** The implementation uses xorshift32, consumes one draw per approach in north, south, east, west order, and maps the unsigned state to a value in `[0,1)`. Probability one admits unconditionally after consuming its draw; probability zero still consumes and rejects its draw. The engine consumes masks and has no random number generator. The same tape can serve every controller even when their decision algorithms consume randomness differently.

## Clock and phases

Start at time 0 with empty queues and NS green of age 0. Use one-second ticks and a 600-second finite horizon. Validate horizons as positive multiples of the five-tick decision interval. The first decision occurs at time 0. The last occurs five seconds before the horizon. Stop at the horizon even with queued vehicles and retain their observed wait.

| Proposed parameter | Value and behavior |
| --- | --- |
| Decision interval | 5 s. Call the active controller at each boundary, including boundaries where only one action is legal. |
| Minimum green | 10 s from the start of the current green. Only `hold` is legal until that age is reached. |
| Clearance on switch | Display yellow on the relinquishing axis for 3 s, then all approaches red for 2 s. The opposing green begins at the next decision boundary with age 0. |
| Legal actions | `hold` keeps the current green. `switch` starts clearance toward the other axis when eligible. The engine exposes legal actions and rejects an illegal request before consuming time, arrivals, or changing state. |

At a decision boundary, apply the action before the next tick's arrivals. For a tick from `t` to `t + 1`:

1. Append the arrivals for `t` to their queues with timestamp `t` and stable within-episode IDs.
2. Sample the four queue lengths to account for one second of waiting for each queued vehicle.
3. Discharge the head of each nonempty green queue at `t + 1`. Then advance the signal clock and apply any phase transition at the boundary.

A vehicle can arrive and depart within one green tick. Its modeled wait is one second, which includes the service tick by convention. Each episode must satisfy `arrivals = departures + queued at the horizon`. Verify FIFO order and phase boundaries from tick records. Live metrics count only processed arrivals and censor queued waits at the current clock. At the horizon, this clock is the episode horizon used by the evaluation protocol. The proposed model has no maximum green. Starvation is observable and belongs in the experiment discussion.

## State and visual representation

The engine stores episode time, signal phase and timer, FIFO queues with arrival timestamps, and departure events as needed by measurement. The tape and configuration are episode inputs. Expose read-only observations and snapshots. Advance only by explicit calls, with no dependence on elapsed wall-clock time or frames. The UI can interpolate from queue positions and discharge events, even while the next tick is pending. Visual positions, approach animations, and rendered crossings have no effect on arrival, discharge, or waiting.

**Proposed** A point-queue model is sufficient to show the consequences of decisions and implement reproducible tests. Individual motion physics would add spacing, acceleration, car following, collision handling, geometry and calibration, with little benefit for the seminar. Queues have no storage limit or spillback. The model omits turns, pedestrians, downstream congestion, and saturation-flow calibration. Timing values are illustrative classroom parameters. See [Q-Learning](RL.md) and [experiments](EXPERIMENTS.md).

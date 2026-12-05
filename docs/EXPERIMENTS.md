# Experimental methodology

This is a **Proposed** protocol. Evaluate whether and under what demand each controller reduces delay. A conventional baseline may win. Report negative or inconclusive results as observed.

## Controllers and conditions

| Controller | Protocol |
| --- | --- |
| Fixed time | Request a switch at the first legal boundary when the current green age reaches 25 s. Both axes use the same green duration and engine clearance. |
| Queue heuristic | When legal, switch if the opposing axis has strictly more queued vehicles than the active axis. Sum the two approach queues per axis. Hold on ties. |
| Untrained Q-Learning | Greedy all-zero Q-table with the documented tie rule. Use this reference to show the effect of learning. Compare practical performance primarily with the two conventional baselines. |
| Trained Q-Learning | Greedy frozen policy from each independent training run. Disable exploration and updates. |

Use the same initial queues, initial signal, tick order, full horizon, and phase constraints for all controllers. Keep the proposed baseline rules fixed before evaluation. If tuning a baseline or Q-Learning parameters becomes necessary, use dedicated development tapes and disclose the protocol change.

## Scenarios, seeds, and independent repetitions

Use the medium intensity and demand presets from the [simulation model](SIMULATION.md).

| Scenario | NS/EW demand | Role |
| --- | --- | --- |
| Balanced | 50/50 | Training and matched evaluation on different tapes |
| NS-heavy | 65/35 | Training and matched evaluation on different tapes |
| EW-heavy | 35/65 | Held-out demand shift, used only for evaluation |

- Train five independent tables from zero. For repetition `r = 0…4` and episode `j = 0…299`, use arrival seed `10000 + 1000*r + j`. Alternate balanced and NS-heavy episodes, starting balanced. Seed the independent exploration stream with `20000 + r` at the start of the training run.
- Evaluate with 20 independent tapes per scenario. For scenario index `s = 0…2` in the order above and tape index `i = 0…19`, use arrival seed `30000 + 100*s + i`. Generate each tape once and replay the identical tick-indexed arrivals across controllers and trained tables. Capture an arrival-tape digest so pairing can be verified. Freeze configurations and policies before running this set.
- Save the source revision, simulation and policy schema versions, horizon, scenario parameters, seed lists, PRNG and tape format, tape digests, policy IDs, training parameters, per-episode training rewards, and raw evaluation metrics. Bundle reproducible results, the training curve, and one policy chosen by predeclared repetition index (`r=0`) for the demo. The demo may feature one episode, while the summary uses all repetitions.

## Measurement and reporting

At horizon $H$, define observed wait for each admitted vehicle with arrival time $a$ as $\min(d,H)-a$, where $d$ is its discharge time and $d=\infty$ for a vehicle still queued. The shared [tick order](SIMULATION.md) makes the sum equal to the sampled queue area, including each vehicle's service tick. Wait for vehicles left in the system is right-censored at $H$.

| Measure | Use |
| --- | --- |
| Mean observed wait per admitted vehicle (s) | Primary outcome. Divide the observed wait sum by all admissions. Use N/A for an episode with zero admissions and report the count of such episodes. |
| 95th percentile of observed wait (s) | Show long waits using the nearest-rank percentile across all admitted vehicles in an episode. Label it as observed to the horizon. |
| Queue length over time by approach | Explain congestion and possible starvation. Use a preselected tape for the demo and display it alongside the other controllers on that tape. |
| Throughput and remaining queue | Count departures and vehicles still queued at the horizon. They partition admissions, so show both for context without treating them as independent evidence. |
| Phase switches | Count clearance starts per episode. Interpret high or low switching frequency alongside delay and queues. |
| Cumulative training reward | Plot the undiscounted sum of interval rewards by training episode. Use it to illustrate learning, outside the controller comparison table. The optimization target uses the discounted return. |

Report results by scenario. Compute each controller's mean of episode-level metrics over shared tapes. Report matched differences in primary mean wait (Q-Learning minus baseline), and show the sample standard deviation of the per-tape differences for a frozen policy. For trained Q-Learning, summarize the five policy-level means and paired mean differences with mean and sample standard deviation across training runs. The same 20 tapes are reused for each trained table, so avoid treating all 100 combinations as independent evidence. Trace plots and point estimates should be accompanied by sample counts and experiment configuration.

This comparison covers one intersection model, a finite horizon, specific demand distributions, and untuned reference baselines. Horizon-censored waits are lower bounds for vehicles still queued. Starting with empty queues and NS green gives NS an initial advantage shared by each controller, and the EW-heavy scenario exposes the influence of that choice. Small samples, coarse observations, and the shared evaluation set limit generalization. Repeatedly selecting configurations on the evaluation set would compromise its held-out role. Dataset artifacts remain to be generated by the implementation.


## Local demonstration check

The browser check used one policy trained for 300 episodes with the default parameters (α = 0.10, γ = 0.95, ε from 0.30 to 0.02). It evaluated that policy and the reference controllers on 20 shared tapes per scenario. The values below are means of episode-level observed wait, in seconds.

| Demand NS/EW | Fixed time | Queue heuristic | Untrained Q-Learning | Trained Q-Learning |
| --- | ---: | ---: | ---: | ---: |
| 50/50 | 17.21 | 27.84 | 150.32 | 16.94 |
| 65/35 | 32.22 | 19.32 | 103.11 | 15.58 |
| 35/65 | 33.93 | 20.42 | 197.16 | 24.49 |

The trained policy had the lowest mean in the first two scenarios. The queue heuristic had the lowest mean under the held-out EW-heavy demand. The 0.27 s difference between trained Q-Learning and fixed time on balanced demand is inconclusive without paired dispersion and independent training repetitions.

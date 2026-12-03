# Tabular Q-Learning

The following design is **Proposed**. Q-Learning is the off-policy, one-step tabular algorithm described in Sutton and Barto, sections 3 and 6.5. [Reinforcement Learning: An Introduction, 2nd ed.](http://incompleteideas.net/book/the-book-2nd.html)

## Environment and state

The agent acts at the decision boundaries in the [simulation](SIMULATION.md). In the stochastic formulation before replay tapes are sampled, a full environment state includes exact queue lengths, the active axis and signal timing, demand probabilities, and time remaining. That state suffices for the modeled dynamics and queue-based reward. A pre-generated tape implements one realization. If modeling replay as a fully deterministic process, its unread portion is part of the environment input hidden from the agent.

Encode the controller observation into a Q-table row using:

| Axis of the encoding | Values |
| --- | --- |
| Queue bin, independently for north, south, east and west | 0, 1–3, 4+ vehicles |
| Active green axis | NS, EW |
| Elapsed green at a decision boundary | 0, 5, 10+ s |

Use a fixed, documented row order with a mixed-radix integer index. The 486 possible rows (3⁴ × 2 × 3) have two ordered action columns, `hold` and `switch`. A dense table allocates 972 values, of which 648 state–action pairs are legal (486 hold, 162 switch). Keep illegal cells at zero, mask them for both action selection and maximization, and display them as unavailable. A `Float64Array` requires 7,776 bytes for values. Initialize all legal values to zero.

The table represents an aggregated observation, so the learned policy sees a partial view of the underlying Markov process. For example, queues of four and twenty share a bin yet empty at different times. Mixing traffic distributions hides differences in future arrivals, and omitting time remaining aliases early and terminal decisions. Green age above the minimum aliases durations that are equivalent for switching and capacity in this model. Clearance has no decision boundaries, the arrival process has no platoon memory, and individual wait age affects reporting only. Tabular MDP convergence guarantees do not transfer directly to this observation encoding or finite training schedule.

## Actions, reward, and update

Ask the engine for the legal actions. Hold keeps the current axis green. Switch commits to one decision interval of clearance before green transfers. The policy may only choose from the legal set.

For decision interval `k`, let $r_{k+1}$ be the negative sum of the sampled total queue lengths times the one-second tick duration, in vehicle-seconds. Include every tick of the interval, even during clearance. This rewards lower accumulated delay and incorporates the cost of switching through lost service time. It can still leave a low-volume approach waiting. A direct throughput bonus or switch penalty would introduce extra weights and change what the demonstration optimizes. Log the interval reward as a learning signal and report [evaluation metrics](EXPERIMENTS.md) separately.

Apply discount per decision interval. With `K` intervals ending the episode, the return is $G_k=\sum_{j=0}^{K-k-1}\gamma^j r_{k+j+1}$. Use the off-policy target and temporal-difference error:

$$
y_k =
\begin{cases}
 r_{k+1}, & \text{if the horizon is reached},\\
 r_{k+1}+\gamma\max_{a'\in A(s_{k+1})}Q(s_{k+1}, a'), & \text{otherwise}.
\end{cases}
$$

$$
\delta_k = y_k - Q(s_k, a_k),
\qquad Q(s_k, a_k) \leftarrow Q(s_k, a_k) + \alpha\delta_k.
$$

For example, suppose a hold sees total queues of 3, 3, 2, 2, and 2 across the interval. The reward is −12. With current Q = −30, best legal next Q = −20, $\gamma=0.95$ and $\alpha=0.10$, the target is −12 + 0.95 × (−20) = −31. The TD error is −1 and the updated value is −30.1. At the horizon, use −12 as the target and skip the next-row lookup.

## Training and frozen policies

- Use ε-greedy behavior. With probability ε, sample uniformly from the legal actions using a separate agent RNG. Otherwise, take the highest legal Q-value with a deterministic tie in favor of hold. A greedy policy from an all-zero table therefore holds NS throughout the default episode. Show that behavior as the specified untrained reference.
- Proposed defaults are 300 training episodes, constant $\alpha=0.10$, $\gamma=0.95$ and ε decreasing linearly from 0.30 at the first episode to 0.02 at the last. Require at least two episodes for this schedule. Validate episode count and $0<\alpha\leq 1$, $0\leq\gamma\leq 1$, $0\leq\varepsilon_{end}\leq\varepsilon_{start}\leq 1$. The finite horizon makes $\gamma=1$ well-defined, while the experimental default discounts distant delay.
- Reset queues, signal clock, and episode counters each episode. Preserve the table within a training run and use a fresh table for each independent run. Update after each action interval, including the terminal one. A user cancellation stops the job and cannot replace the active policy with a partial result.
- Evaluation loads a frozen table and uses deterministic greedy action selection with no exploration, updates, or access to future arrivals. Compare an all-zero table and trained artifacts using the [experimental protocol](EXPERIMENTS.md).
- Export a completed run as a versioned JSON policy, and import it into a validated frozen controller before use. Retain its training configuration and seed provenance. The policy contains Q-values and compatibility metadata, so it can reproduce decisions on the same observation even across separate sessions. It does not represent a training checkpoint.

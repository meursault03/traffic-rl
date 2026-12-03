# AGENTS.md

`traffic-rl` is an offline browser demonstration of tabular reinforcement learning for a Computer Engineering seminar. Prioritize a small, mathematically correct MVP that one student can maintain and present in Brazilian Portuguese.

## Engineering and development

- Use strict TypeScript and avoid unjustified `any`. Prefer explicit data and pure logic where practical.
- Keep the engine independent of UI, rendering, training and wall-clock time. Centralize phase rules in the engine and expose detached read-only observations.
- Use one controller contract. Keep decision logic, learning updates, evaluation, metrics and presentation in their owning modules.
- Replay identical arrival tapes across controllers and keep exploration randomness separate. Freeze policies during evaluation. Report measured results, including inconclusive outcomes.
- Keep the app fully client-side with bundled assets for offline use. Add dependencies or deferred abstractions only for a demonstrated need.
- Write identifiers and technical specs in English. Use Brazilian Portuguese for README, the presentation script and user-facing text. Update the authoritative spec and cross-reference it.

## Find the relevant spec

| Task | Read |
| --- | --- |
| MVP or acceptance criteria | [Product](docs/PRODUCT.md) |
| Contracts, module ownership or dependencies | [Architecture](docs/ARCHITECTURE.md) |
| Arrivals, queues, signal phases or ticks | [Simulation](docs/SIMULATION.md) |
| State encoding, reward, Q-values or learning | [Q-Learning](docs/RL.md) |
| Metrics, seeds, baselines or reporting | [Experiments](docs/EXPERIMENTS.md) |
| Playback, visual explanations or rehearsal | [Interface](docs/UI.md) |
| Sequencing and milestone checks | [Roadmap](docs/ROADMAP.md) |

Read only the documents relevant to the task. Add nested instructions or additional documents only when a concrete need appears.

## Validation and changes

- This is the documentation phase. No project build, lint or test commands are available. Review local links, examples and consistency. Update this section when commands exist.
- After implementation is authorized, verify changes against the simulation invariants, controller behavior, Q-value updates and seeded replay relevant to the milestone.
- Record consequential choices as **Approved**, **Proposed** or **Open** in [Architecture](docs/ARCHITECTURE.md) and in the owning spec as needed. Include alternatives, trade-offs, the recommendation and its impact. Obtain approval before implementing consequential proposals.
- Preserve existing changes. Do not scaffold, install dependencies or configure infrastructure during the documentation phase. Commit, push and publish only with explicit authorization.

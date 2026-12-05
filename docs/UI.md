# Interface and presentation

The presentation machine runs a local browser build. All visible labels and help are in Brazilian Portuguese, retaining names such as Q-Learning and terms such as `ε-greedy` where they match the slides.

## Proposed single-view layout

- **Intersection.** Show vehicle movement along four approaches and through the complete crossing. Reuse simulation snapshots and discharge events; spawn every arriving car beyond the viewport edge, including arrivals discharged on the same tick, and animate discharged cars until they leave the viewport, independently of the next car's authorized departure. Keep a short visual following gap and animate queue advancement continuously between ticks. Scale arrival and crossing interpolation by travel distance so new cars do not teleport to the stop line or accelerate to cover a long route in one tick. Show each approach queue count, including vehicles beyond the visible stretch of road. Mark signal states by color and text or shape. Show the active phase and simulated time.
- **Simulation controls.** Use `Controlador`, `Intensidade`, `Distribuição`, `Ritmo da reprodução` and `Semente`, with `Iniciar`, `Pausar`, `Avançar 1 s` and `Reiniciar`. The playback rate (1× or 2×) changes only wall-clock pacing; every engine tick still represents one simulated second, and manual stepping advances exactly one tick. Render cars with smooth interpolation between engine events; render a departure only after the engine records it, so animation cannot create service, arrivals or policy decisions. Departed cars remain visible until they leave the viewport, while queued cars follow the available gap without waiting for the previous visual sprite to disappear. Start changed controller or demand settings from a new episode. Keep the current seed on reset. A boundary marker indicates when the next decision will occur.
- **Decision panel.** Show the observation at decision time, legal actions, selected action, and reason. For fixed time show elapsed and target green. For the heuristic show the two queue totals and the comparison. For Q-Learning show queue bins, green age category, legal Q-values, and exploration or greedy selection where applicable. Keep the previous decision visible when the current queues change and mark the interval reward as pending until it is complete.
- **Q-table inspection.** Initially follow the last decision row. Let the user select a row by queue bins, active axis and green age. Show both action columns and mark the illegal one as `Indisponível`. Display the current policy source, including the zero table, bundled policy, or completed local training.
- **Training.** Expose `Episódios`, `Taxa de aprendizado (α)`, `Desconto (γ)` and the initial and final `Exploração (ε)`. Validate values before starting. Show completed episodes, current ε, and a simple episode reward plot. Provide cancellation and a way to apply a completed policy. The interface can show a sampled training decision where the reason distinguishes exploration from exploitation. Playback evaluation remains greedy.
- **Comparison.** In `Comparação`, show the precomputed experiment summary and a one-tape matched comparison with a queue plot and table. Label live replay results with policy, scenario and seed. Show observed wait and vehicles remaining together, with dispersion in the experiment summary. Use the single intersection viewport to replay any controller from the same tape. Side-by-side replay is optional.
- **Policies.** Provide a bundled trained policy and reproducibility data for immediate selection. If a file picker is added later, report incompatible JSON in Portuguese and retain the active policy. See [architecture](ARCHITECTURE.md) and [experiments](EXPERIMENTS.md).

Use clear typography, strong contrast, keyboard-operable controls and visible focus. Prefer static counts, calm motion and a data table alongside charts. Expose paused and completed states in text. Keep the intersection readable at the projector resolution. Treat animation as a teaching aid and allow users to slow down by pausing and stepping.

## Current build

- The reward chart uses Canvas 2D with a separate text summary, a device-scaled backing buffer, episode and reward axes, and a trailing mean of up to 20 episodes. It clears when a valid new run starts and retains the partial curve after cancellation.
- Applying a completed policy resets playback. The applied policy remains frozen while another run trains. The comparison uses the most recently completed policy and offers the three reference modes before any training finishes.
- The current comparison table reports mean wait, the mean of episode-level nearest-rank P95 values, mean remaining vehicles and mean departures over 20 shared tapes. Its caption identifies demand, horizon, seed range and policy source. The bundled policy, precomputed summary and comparison queue plot are still planned. See the [experiment protocol](EXPERIMENTS.md).

## Roteiro da demonstração · 9 min 30 s

| Tempo | Ação na tela e ponto para explicar |
| --- | --- |
| 0:00–0:50 | Apresente o cruzamento. Mostre as quatro filas, as duas fases verdes, a intensidade e a semente. |
| 0:50–1:40 | Execute o controle por tempo fixo. Mostre o cronômetro e o momento da troca. |
| 1:40–2:30 | Reinicie com a mesma semente e mostre a heurística. Compare as filas dos dois eixos no instante da decisão. |
| 2:30–3:15 | Selecione o agente com a tabela zerada. Mostre por que ele mantém a fase quando os valores empatam. |
| 3:15–4:50 | Pause em uma decisão. Relacione as filas ao estado discretizado, as ações aos sinais e a recompensa à espera acumulada. Abra a linha correspondente na tabela Q. |
| 4:50–6:05 | Mostre os parâmetros e a evolução da recompensa. Inicie o treino para ilustrar exploração e aplique a política concluída. |
| 6:05–7:35 | Compare os controladores com as mesmas chegadas. Mostre a espera observada, as filas e os veículos que ainda aguardam. |
| 7:35–8:35 | Troque a distribuição para concentrar a demanda no outro eixo. Observe a reação da política e mencione o cenário reservado para avaliação. |
| 8:35–9:30 | Mostre os resultados medidos, a variação entre execuções e as limitações do modelo. Discuta em quais cenários cada controlador teve melhor desempenho e em quais os dados foram inconclusivos. |

Deixe o servidor local pronto e abra o cenário e a semente escolhidos antes do seminário. Na versão atual, prepare o treino na aba que será usada no seminário. Guarde nos slides os resultados medidos e uma captura da curva para cobrir uma falha de reprodução. Use resultados medidos e confira a demonstração com a rede desconectada.

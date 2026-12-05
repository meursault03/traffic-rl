# traffic-rl

`traffic-rl` é um simulador interativo de trânsito para a demonstração prática de um seminário de Engenharia de Computação sobre aprendizado por reforço. A ideia é reproduzir as mesmas chegadas de veículos em um cruzamento e mostrar como três controladores tomam decisões e afetam o tempo de espera.

| Controlador | Como decide |
| --- | --- |
| Tempo fixo | Alterna as fases seguindo um tempo de verde definido. |
| Heurística de filas | Solicita a troca quando o outro eixo tem mais veículos aguardando e o semáforo permite a mudança. |
| Q-Learning tabular | Aprende valores para as ações em estados que resumem as filas e o semáforo. A demonstração compara a tabela inicial com uma política treinada. |

A interface em português brasileiro permite ajustar o tráfego, controlar a reprodução, inspecionar a tabela Q e comparar resultados reproduzíveis. O simulador e o treino rodam no navegador, com recursos servidos por HTTP local.

## Estado atual

MVP implementado em TypeScript com motor determinístico, controladores fixo/heurístico/Q-Learning, treino no navegador, inspeção da tabela Q e comparação reproduzível de cenários.

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [Produto](docs/PRODUCT.md) | Escopo do MVP, interações e critérios de aceitação |
| [Arquitetura](docs/ARCHITECTURE.md) | Módulos, dependências, contratos e decisões |
| [Simulação](docs/SIMULATION.md) | Filas, chegadas, capacidade e regras do semáforo |
| [Q-Learning](docs/RL.md) | Estados, ações, recompensas, treino e política |
| [Experimentos](docs/EXPERIMENTS.md) | Cenários, sementes, métricas e protocolo |
| [Interface e roteiro](docs/UI.md) | Proposta de interface e roteiro do seminário em português |
| [Plano de implementação](docs/ROADMAP.md) | Ordem de trabalho, entregas e validação |
| [Convenções para agentes](AGENTS.md) | Orientação por tipo de tarefa |

## Desenvolvimento e execução

```bash
npm ci
npm run test
npm run build
npm run dev
```

## Ensaio offline

Instale as dependências e gere o build antes da apresentação. Na máquina do seminário, execute `npm exec --offline -- vite preview --host 127.0.0.1` e abra `http://127.0.0.1:4173`.

1. No cruzamento, escolha **Tempo fixo**, intensidade **1,4**, distribuição **50/50** e semente **30000**. Use **Avançar 1 s** para observar a decisão no início de cada intervalo de 5 s. Troque de controlador mantendo a semente para repetir as chegadas.
2. Em **Treino**, clique em **Iniciar treino** com os 300 episódios padrão. O gráfico mostra a recompensa por episódio e a média móvel de até 20 episódios. Valores mais próximos de zero significam menor espera total naquele episódio.
3. Clique em **Usar política concluída** para reproduzi-la com exploração desativada. No painel de decisões, mantenha **Linha da última decisão** para inspecionar a observação usada pelo agente.
4. Em **Comparação**, selecione a distribuição e clique em **Executar comparação**. A tabela usa as mesmas 20 fitas para todos os controladores. Leia a espera média e o P95 junto com a fila restante no horizonte de 600 s.

A política concluída fica na memória da aba. Para abrir uma sessão nova, reserve tempo para treinar novamente. A política pré-calculada e o resumo experimental completo continuam previstos para o MVP de apresentação. [Roteiro e detalhes da interface](docs/UI.md)

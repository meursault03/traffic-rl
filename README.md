# traffic-rl

`traffic-rl` é uma proposta de simulador interativo de trânsito para a demonstração prática de um seminário de Engenharia de Computação sobre aprendizado por reforço. A ideia é reproduzir as mesmas chegadas de veículos em um cruzamento e mostrar como três controladores tomam decisões e afetam o tempo de espera.

| Controlador | Como decide |
| --- | --- |
| Tempo fixo | Alterna as fases seguindo um tempo de verde definido. |
| Heurística de filas | Solicita a troca quando o outro eixo tem mais veículos aguardando e o semáforo permite a mudança. |
| Q-Learning tabular | Aprende valores para as ações em estados que resumem as filas e o semáforo. A demonstração compara a tabela inicial com uma política treinada. |

A interface proposta permite ajustar a intensidade e a distribuição do tráfego, controlar a reprodução, inspecionar a tabela Q e comparar métricas de execuções reproduzíveis. A demonstração será em português brasileiro e funcionará offline em uma máquina preparada, com uma política e resultados obtidos previamente.

## Estado atual

Fase de documentação inicial. A arquitetura e os parâmetros experimentais aguardam revisão. O simulador, os dados experimentais e o ambiente de desenvolvimento ainda serão criados.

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

## Desenvolvimento e execução · provisório

Nesta fase, o trabalho é revisar os arquivos Markdown e aprovar as decisões em [Arquitetura](docs/ARCHITECTURE.md). Ainda não há scripts de instalação, execução, build ou testes.

Após aprovação e inicialização, a rotina proposta será instalar as dependências locais, rodar os testes e iniciar o servidor de desenvolvimento. Para o seminário, a proposta é preparar uma versão estática com todos os recursos e servi-la por HTTP local. Os comandos e pré-requisitos exatos serão documentados quando estiverem disponíveis.

# Métricas do Constância (versão 3)

Todas as fórmulas estão implementadas em `Core` (bloco `CORE` do `index.html`) e cobertas por `test.js`.

## Conceitos

- **Ocorrência**: uma atividade prevista para uma data. Chave única `atividade|data`.
- **Elegível**: ocorrência prevista para a data (hábito dentro da frequência vigente e do período ativo; tarefa na sua data ou com registro na data).
- **Estados**: `pending`, `done`, `partial`, `postponed`, `cancelled`, `rest`.
- **Compromisso**: uma tarefa e todas as suas reprogramações. A ocorrência original é a *raiz* (nenhum adiamento aponta para ela).

## Quem entra na conta

| Estado | Denominador (planejadas) | Numerador (concluídas) |
|---|---|---|
| pending | sim | não |
| done | sim | sim |
| partial | sim | não (exibida à parte) |
| postponed | não (reprogramada) | não |
| cancelled | não | não |
| rest | não | não |

Só tarefas podem ser adiadas. Um adiamento move o compromisso para a data nova, onde ele conta normalmente. Assim, um compromisso adiado 4 vezes entra uma vez no denominador, na sua data final.

## Fórmulas (janela de N dias)

- **Taxa de execução** TE = concluídas ÷ planejadas × 100.
- **Regularidade** IR = dias consistentes ÷ dias planejados × 100. Dia planejado = dia com ao menos 1 ocorrência no denominador. Dia consistente = concluídas × 100 ≥ planejadas × limite (padrão 70).
- **Taxa de adiamento** TA = raízes adiadas ÷ raízes × 100. Raízes = ocorrências que não são destino de adiamento, excluídos cancelamentos e descansos. Cada compromisso conta uma vez, não importa quantas vezes foi reprogramado.
- **Sequência**: dias planejados consecutivos consistentes, terminando hoje. Dias sem planejamento não quebram nem somam. Se hoje já tem itens e ainda está abaixo do limite, a contagem começa em ontem. A resposta traz dois números: `planned` (dias planejados) e `calendar` (dias corridos entre o mais antigo e o mais recente da sequência).
- **Comparação**: janela atual contra a janela anterior de mesmo tamanho. A diferença em pontos só existe se as duas amostras forem suficientes.
- **Evolução de meta** EM = realizado ÷ alvo × 100. Se "menor é melhor": alvo ÷ realizado × 100 (realizado 0 vale 100).
- **Capacidade** IC = minutos planejados ÷ minutos disponíveis do dia da semana × 100. Planejado = minutos das ocorrências do denominador. Até a margem (padrão 80): `margem`; até 100: `exigente`; acima: `sobrecarga`; disponível 0 com planejado > 0: sobrecarga; nada planejado: `livre`. Semana = soma dos 7 dias.

## Amostra mínima

Todo percentual vem com o número absoluto (`a de b`). É marcado como amostra pequena quando b < 10 (TE e TA) ou b < 5 (IR). O limite é `cfg.minSample`. Comparações entre períodos não são calculadas com amostra pequena.

## Limitações conhecidas

- Dia em que todos os itens foram adiados fica sem planejamento (neutro). A TA mostra o efeito.
- Hábitos adiados antes da versão 3 continuam marcados como adiados, sem data de destino.
- O índice geral (IGD) ainda não foi implementado.

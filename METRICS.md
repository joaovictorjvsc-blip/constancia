# Métricas do Constância (Entrega 1.1)

Este documento descreve o comportamento **real** do código (`Core`, no bloco `CORE` do `index.html`). Cada regra tem teste em `test.js`.

## 1. Conceitos

- **Ocorrência**: atividade prevista para uma data. Chave única `atividade|data`.
- **Elegível**: hábito dentro da frequência vigente e do período ativo; tarefa na sua data ou com registro na data.
- **Estados**: `pending`, `done`, `partial`, `postponed`, `cancelled`, `rest`.
- **Compromisso**: uma tarefa e todas as suas reprogramações. **Raiz** = ocorrência que não é destino de nenhum adiamento.

## 2. Quem entra na conta (execução e regularidade)

| Estado | Denominador | Numerador |
|---|---|---|
| pending | sim | não |
| done | sim | sim |
| partial | sim | não (mostrada à parte) |
| postponed | não | não |
| cancelled | não | não |
| rest | não | não |

## 3. Dados ausentes

Todo percentual vem como `{v, a, b, low}`. Se o denominador `b` é 0, `v` é `null` e a tela mostra "—" (ou "Sem ocorrências planejadas"). Zero concluídas de b > 0 mostra 0%. Nunca se converte ausência em 0%.

`low` = amostra pequena: b < 10 (execução e adiamento) ou b < 5 dias (regularidade). Mínimo configurável em `cfg.minSample`. A comparação entre períodos só existe se as duas amostras não forem pequenas.

## 4. Fórmulas (janela de N dias)

- **Execução** = concluídas ÷ planejadas × 100.
- **Regularidade** = dias consistentes ÷ dias planejados × 100. Dia planejado = dia com ao menos 1 ocorrência no denominador. Dia consistente = concluídas × 100 ≥ planejadas × limite (padrão 70, configurável). Dia sem compromisso, só com descanso, só com cancelamento ou só com adiamento **não** é planejado e não entra.
- **Adiamento** = raízes adiadas ÷ raízes × 100. Raízes excluem cancelamento e descanso.
- **Sequência**: dias planejados consecutivos e consistentes até hoje. Dias não planejados não quebram nem somam. Se hoje já tem itens abaixo do limite, a contagem começa em ontem. Retorna `planned` (dias planejados) e `calendar` (dias corridos entre o mais antigo e o mais recente da sequência). A frequência vigente em cada data é a usada (mudar a frequência não altera o passado).
- **Comparação**: janela atual contra a anterior de mesmo tamanho; diferença em pontos.

## 5. Adiamentos

Só tarefas podem ser adiadas. Cada adiamento grava um evento `{act, from, to, reason}` e marca a ocorrência de origem como `postponed`.

- **Primeiro adiamento**: a origem sai do denominador de execução e entra como raiz adiada na taxa de adiamento. O destino conta normalmente no dia de destino.
- **Sucessivos**: origens intermediárias saem do denominador e não são raízes. O compromisso entra uma vez em execução (no destino final) e uma vez em adiamento (na data original). A quantidade de eventos aparece em `count`.
- **Cancelamento depois do adiamento**: o destino cancelado sai do denominador; a raiz continua contada como adiada.
- **Outra semana/mês**: igual, com `to` em qualquer data posterior.
- **Concluir depois**: os eventos antigos permanecem; a situação final aparece no histórico.
- **Quantidade x reincidência**: a taxa mede compromissos adiados ao menos uma vez, não quantos eventos houve. A reincidência por atividade (quantas vezes a mesma atividade foi adiada ao longo do tempo) não é calculada ainda; `count` por compromisso é o dado de base.

Consequência: um compromisso pendente numa data passada conta como não concluído nesse dia até ser movido. Ao movê-lo, o dia antigo deixa de contá-lo. Não há fechamento mensal que congele o denominador histórico.

## 6. Capacidade

- Planejado do dia = soma dos minutos das ocorrências do denominador. Adiadas, canceladas e descansos não somam; o destino soma no seu dia. Atividade com 0 minuto soma 0 e é contada em `unsized` (aviso na tela).
- Disponível = minutos configurados para o dia da semana (`cfg.avail`, domingo = 0). Deve ser o tempo que a pessoa realmente pode dedicar às atividades planejadas, não o tempo livre total. Não há obrigação de preenchê-lo.
- Percentual exato = planejado ÷ disponível × 100. O **nível usa o valor exato**; o número mostrado é arredondado (ex.: 80,3% mostra 80 e é "exigente").
- Níveis: até a margem (padrão 80): `margem`; acima da margem até 100: `exigente`; acima de 100: `sobrecarga`; nada planejado e nada disponível: `livre`; disponível 0 com planejado > 0: sobrecarga (∞).
- Semana = soma dos 7 dias, com o mesmo critério.

## 7. Metas e medições

**Medições** só acrescentam. O realizado da meta é o valor da medição **mais recente por data** (empate na mesma data: a inserida por último). `history()` devolve em ordem cronológica e recalcula `prev` e `delta`.

- **Uma medição por meta por data.** Duas medições da mesma meta na mesma data são rejeitadas (valor igual ou diferente) e a anterior nunca é substituída. Não há edição de medição.
- O mesmo valor pode ser registrado em datas diferentes.
- Inserir uma medição com data antiga não altera o realizado atual. Na tela, a data não pode ser futura.
- Dados de versões anteriores que já tinham duas medições na mesma data são importados sem apagar nada: as mais antigas ficam marcadas `legacy` (aviso na importação) e a última inserida vale como atual. `Core.validate` rejeita duplicatas não marcadas.

**Progresso** (`Core.progress`):

| Tipo | Fórmula |
|---|---|
| Maior é melhor (alvo > 0) | realizado ÷ alvo × 100 |
| Menor é melhor, alvo > 0 | alvo ÷ realizado × 100 (realizado ≤ 0 vale 100%) |
| Menor é melhor, alvo = 0 | realizado ≤ 0: 100%. Senão: (inicial − realizado) ÷ inicial × 100, mínimo 0%, onde **inicial = `base.value`** |
| Sem medição, alvo inválido ou, no alvo 0, sem referência inicial | sem progresso ("—") |

**Referência inicial (`base`)** de metas de redução:
- É informada explicitamente pela pessoa ao criar a meta (obrigatória se o alvo for 0) ou depois, em "Definir valor inicial". Nunca é deduzida da primeira medição: a tela só mostra a 1ª medição como sugestão no campo.
- Só pode ser definida uma vez e é preservada quando o alvo muda. Ao voltar ao alvo 0, o mesmo `base` é reutilizado.
- Alvo positivo não usa `base` (usa alvo ÷ realizado). Alvo 0 em meta que não é de redução não é aceito.
- Meta de redução com alvo 0 criada antes desta versão e sem `base` continua válida, mas mostra "—" até definir o valor inicial.

**Mudança de alvo** (`changeTarget`): exige justificativa e data, rejeita alvo igual ao atual e rejeita alvo 0 em meta de redução sem `base`. Acrescenta `{at, prev, value, reason}` em `targetHist`; medições e alvos antigos ficam. O progresso passa a usar o alvo novo sobre o realizado atual.

**Integridade validada** (`Core.validate`, também na importação e em cada gravação):
- Alvo nunca negativo. "Maior é melhor" exige alvo positivo; "menor é melhor" aceita 0.
- `base`, quando existe, é estritamente positiva e só existe em meta de redução.
- `targetHist`: cada registro parte do valor do anterior, em ordem cronológica, e o último valor é o alvo atual. O alvo original não é guardado à parte no V3: o `prev` do primeiro registro é tomado como o original e só é verificável pela cadeia.
- Metas de versões anteriores com alvo hoje inválido (negativo, ou zero em "maior é melhor") são aceitas, marcadas `legacy` e avisadas; ficam sem progresso até serem tratadas.

## 8. Limitações conhecidas

- Dia só com adiamentos fica sem planejamento (neutro); a taxa de adiamento mostra o efeito.
- Hábitos adiados antes da versão 3 continuam como "adiados" sem destino.
- A meta de redução com alvo 0 usa a primeira medição como base; sem ela, mostra 0% até zerar.
- Não existe fechamento mensal, IGD, reincidência por atividade, prazo de meta nem edição de medição.
- Registros `legacy` (medições repetidas na mesma data, metas com alvo incompatível, cadeias de adiamento antigas que não puderam ser reconstruídas) são preservados e avisados, mas não são corrigidos automaticamente.
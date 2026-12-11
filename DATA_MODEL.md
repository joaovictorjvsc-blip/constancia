# Modelo de dados do Constância (versão 3)

Estado único `S`, salvo em JSON na chave `constancia-v3` do `localStorage`. Chaves antigas (`constancia-v1`, `constancia-v2`) nunca são apagadas pelo app.

```
S = { v:3, acts[], occ{}, events[], goals[], meas[], log[], cfg{} }
```

## Entidades

- **acts** (atividades): `id, title, kind('habit'|'task'), pri(0-2), sec, min, start, arch(null|data)`.
  - hábito: `freq[] = {from, days[0-6]}`, em ordem. A frequência vigente numa data é a última com `from <= data`. Mudar a frequência acrescenta um item e nunca altera o passado.
  - tarefa: `date` = data programada atual.
  - arquivar grava `arch`. A atividade deixa de existir a partir dessa data e o histórico fica.
- **occ** (ocorrências): mapa `"atividadeId|AAAA-MM-DD" → {st, note}`. A chave impede duplicação.
- **events** (adiamentos): `{id, act, from, to, reason, at, rebuilt?}` com `to > from`. Liga a ocorrência original às reprogramações. `rebuilt` marca eventos reconstruídos na migração.
- **goals**: `scope('week'|'month'), id, title, period` e, para o mês, `target, actual, unit, inv, sec, arch?, targetHist[]`. `actual` é o valor da medição mais recente por data. `targetHist` guarda `{at, prev, value, reason}` (justificativa obrigatória nas alterações novas). `base` = `{value, at}`: referência inicial explícita das metas de redução (opcional, definida uma vez).
- **meas** (medições, só acrescentam): `{id, goal, at, prev, value, unit, note, ts, legacy?}`. No máximo uma por meta por data (as exceções antigas ficam marcadas `legacy`).
- **log**: texto das últimas 500 alterações. O histórico estruturado está em `events`, `meas` e `targetHist`.
- **cfg**: `th` (limite de consistência, %), `minSample`, `margin` (%), `avail[7]` (minutos por dia da semana, domingo = 0).

## Invariantes (verificados em `Core.validate`)

`Core.validate` confere todas as estruturas: ids no formato `[A-Za-z0-9_-]{1,64}` e únicos; tipos e tamanhos de texto; datas reais; números finitos em faixas aceitas (minutos 0–1440, percentuais 1–100); referências existentes; eventos só de tarefas, com destino posterior, cada origem em estado `postponed`, cadeia contínua (o destino de um é a origem do seguinte), último destino igual à data atual da tarefa, e toda ocorrência `postponed` de tarefa com evento correspondente (exceto registros antigos marcados `legacy`, que a migração cria quando a cadeia antiga é contraditória); `targetHist` em ordem; medições ligadas a metas do mês; `log` com `t` e `m`; configuração completa. Erros são listados com a posição do registro. Nada inválido é descartado: o app recusa o arquivo ou bloqueia a gravação e mantém uma cópia.

## Migração

`Core.migrate` aceita v1, v2 e v3, não altera a entrada e valida o resultado. No app: guarda cópia do dado antigo (`constancia-bak-*`, últimas 3), grava em `constancia-v3` e não apaga a chave antiga. Se o dado salvo não passar na validação, o app não sobrescreve nada e pede importação de backup.

Em todas as migrações e importações, `normalize` marca como `legacy` (sem alterar valores nem apagar) medições repetidas na mesma data e metas com alvo incompatível com o tipo.

Da v1: adiamentos antigos não tinham vínculo e não são trazidos. Da v2: eventos são reconstruídos a partir das ocorrências adiadas, e `cap` vira disponibilidade igual em todos os dias.

## Recuperação de dados originais inválidos

Quando `Store.load` encontra dados inválidos na chave `constancia-v3`, o app bloqueia a gravação, trabalha com um estado vazio só na memória e guarda uma **referência** (`Store.recovery`) ao conteúdo original exato. Antes de qualquer importação que vá substituir esses dados, o app guarda e confere, byte a byte, uma cópia desse conteúdo original (nunca do estado vazio da memória). Se o conteúdo no armazenamento tiver mudado depois da carga (outra aba), a versão alterada também é guardada. Se qualquer cópia falhar, a importação é cancelada e o original fica intacto. A referência só é limpa depois que a importação conclui. Dados em chaves antigas (`constancia-v1`, `constancia-v2`) nunca são alterados.

Os backups (`constancia-bak-*`) são rotativos: ficam os 3 mais recentes, e o recém-gravado nunca é removido. Quem precisa guardar uma cópia permanente deve usar Exportar.

## Limites aceitos (os mesmos em `validate` e nas operações de criação e alteração)

| Campo | Limite |
|---|---|
| Alvo, novo alvo | 0 a 1.000.000.000.000 (maior é melhor: > 0) |
| Valor inicial | > 0 e até 1.000.000.000.000 |
| Valor da medição | ±1.000.000.000.000 |
| Título (atividade/meta) | obrigatório, até 200 caracteres |
| Unidade / Setor | até 20 / 60 caracteres |
| Justificativa / Observação | até 300 caracteres |
| Minutos estimados | 0 a 1440 |
| Data de alteração de alvo | não anterior à última alteração |

As operações (`addAct`, `addMonthGoal`, `recordMeasure`, `changeTarget`, `setBase`, `setStatus`) rejeitam, com mensagem que cita o campo, o que a validação rejeitaria na gravação, e não alteram nada ao rejeitar.

## Pronto para pastas

O bloco `/* CORE:BEGIN */ … /* CORE:END */` pode virar `js/core.js` sem edição (exporta com `module.exports` quando existe). A lógica de persistência está em `Core.makeStore(io)`, com adaptador injetado (no app, o `localStorage`; nos testes, um armazenamento falso). Trocar por IndexedDB muda só o adaptador.

## Importação e backup

O arquivo é validado, o backup dos dados atuais é gravado e conferido por leitura de volta, e só então o novo estado é gravado e conferido. Se qualquer etapa falhar, a importação é cancelada e os dados anteriores ficam. `Store.commit` é o ponto único de gravação da interface: valida, grava, confere por leitura de volta e só então atualiza o snapshot de referência (`good`). Em qualquer falha (validação, armazenamento ou bloqueio) devolve o último estado persistido, e a interface passa a exibir esse estado; uma alteração que falhou nunca é gravada por uma operação posterior. A importação é atômica: uma única gravação já inclui a entrada de histórico, então não existe estado parcial; as mensagens distinguem arquivo inválido, falha de backup, falha de gravação, concluída e concluída com avisos.

Todo salvamento valida o estado antes de gravar. Se for inválido, nada é gravado, o estado anterior fica intacto no armazenamento, a alteração é desfeita na memória e a tela mostra os erros. Salvamentos também são conferidos por leitura de volta. Ao carregar dados inválidos, o app bloqueia a gravação e só diz que guardou uma cópia se o backup foi confirmado.

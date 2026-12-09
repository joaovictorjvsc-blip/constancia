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
- **goals**: `scope('week'|'month'), id, title, period` e, para o mês, `target, actual, unit, inv, sec, arch?, targetHist[]`. `actual` é sempre o valor da última medição. `targetHist` guarda `{at, prev, value, reason}`.
- **meas** (medições, só acrescentam): `{id, goal, at, prev, value, unit, note, ts}`.
- **log**: texto das últimas 500 alterações. O histórico estruturado está em `events`, `meas` e `targetHist`.
- **cfg**: `th` (limite de consistência, %), `minSample`, `margin` (%), `avail[7]` (minutos por dia da semana, domingo = 0).

## Invariantes (verificados em `Core.validate`)

Ids únicos; datas válidas; toda ocorrência, evento e medição aponta para atividade ou meta existente; `avail` tem 7 valores ≥ 0; frequências não vazias.

## Migração

`Core.migrate` aceita v1, v2 e v3, não altera a entrada e valida o resultado. No app: guarda cópia do dado antigo (`constancia-bak-*`, últimas 3), grava em `constancia-v3` e não apaga a chave antiga. Se o dado salvo não passar na validação, o app não sobrescreve nada e pede importação de backup.

Da v1: adiamentos antigos não tinham vínculo e não são trazidos. Da v2: eventos são reconstruídos a partir das ocorrências adiadas, e `cap` vira disponibilidade igual em todos os dias.

## Pronto para pastas

O bloco `/* CORE:BEGIN */ … /* CORE:END */` pode virar `js/core.js` sem edição (exporta com `module.exports` quando existe). `Store` (acesso ao `localStorage`) é a única camada que muda ao trocar por IndexedDB.

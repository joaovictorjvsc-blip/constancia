# Constância

App de hábitos, tarefas, metas e métricas pessoais. Página estática, sem build e sem dependências.

## Arquivos (raiz do repositório)

- `index.html`: o app inteiro. Dentro dele, três camadas separadas:
  1. `Core` (bloco `CORE:BEGIN/END`): modelo, migração, validação, métricas, capacidade e metas. Sem acesso a tela nem a armazenamento.
  2. `Store`: lógica em `Core.makeStore` (carga, gravação conferida, backup, importação) e um pequeno adaptador do `localStorage` na interface.
  3. Interface: funções `render*` e tratadores de clique.
- `test.js`: testes automatizados do `Core`. Rodam com `node test.js`.
- `METRICS.md`: fórmulas e regras de cálculo.
- `DATA_MODEL.md`: estrutura dos dados, invariantes e migração.

## Testes

```
node test.js
```

Lê o `Core` direto do `index.html`. Sai com erro se algum teste reprovar.

## Migração futura para pastas

Mover o bloco `CORE` para `js/core.js` e carregar com `<script src="js/core.js">`. Mover `test.js` para `tests/` e ajustar o caminho de leitura. Mover os `.md` para `docs/`. Nenhuma função muda.

## Dados

- Ficam no navegador do aparelho. Use **Métrica → Exportar** com frequência.
- No iPhone, o Safari e o atalho na tela inicial têm armazenamento separado. Use sempre o mesmo.

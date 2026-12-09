/* Testes do núcleo do Constância. Uso: node test.js
   Lê o bloco CORE de index.html, então não depende de pastas nem de build. */
const fs = require('fs'), assert = require('assert'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const src = html.match(/\/\* CORE:BEGIN[\s\S]*?\/\* CORE:END \*\//)[0];
const mod = { exports: null };
new Function('module', src)(mod);
const C = mod.exports;

let ok = 0, fail = 0;
function t(name, fn) {
  try { fn(); ok++; console.log('✓', name); }
  catch (e) { fail++; console.log('✗', name, '\n    ', String(e.message).split('\n')[0]); }
}
const D = n => C.add('2026-03-02', n);          // D(0) = segunda-feira
const mk = () => C.create();
const hab = (S, title, start, min) => C.addAct(S, { title, kind: 'habit', min: min || 0 }, start);
const task = (S, title, start) => C.addAct(S, { title, kind: 'task' }, start);
const mark = (S, a, d, s, note) => assert(C.setStatus(S, a.id, s, note || '', d), 'setStatus falhou');
const goal = S => { const g = { id: C.uid(), scope: 'month', title: 'g', period: '2026-03', target: 100, actual: null, unit: 'kg', inv: false, sec: '' }; S.goals.push(g); return g; };

t('1. sequência de dias consistentes', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  [0, 1, 2].forEach(i => mark(S, a, D(i), 'done'));
  assert.deepStrictEqual(C.streak(S, D(2)), { planned: 3, calendar: 3 });
  assert.strictEqual(C.streak(S, D(3)).planned, 3, 'hoje pendente não quebra');
  assert.strictEqual(C.streak(S, D(4)).planned, 0, 'dia anterior planejado e não feito quebra');
});

t('2. dias sem planejamento não quebram a sequência (planejados x corridos)', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  assert(C.setDays(S, a.id, [1, 3, 5], D(0)));
  [0, 2, 4].forEach(i => mark(S, a, D(i), 'done'));
  assert.deepStrictEqual(C.streak(S, D(5)), { planned: 3, calendar: 5 });
  assert.strictEqual(C.day(S, D(1)).p, 0);
  assert.strictEqual(C.day(S, D(1)).r, null);
});

t('3. adiamentos repetidos contam uma vez e preservam o vínculo', () => {
  const S = mk(), a = task(S, 't', D(0));
  mark(S, a, D(0), 'postponed', 'r1'); mark(S, a, D(1), 'postponed', 'r2');
  mark(S, a, D(2), 'postponed', 'r3'); mark(S, a, D(3), 'done');
  assert.deepStrictEqual(S.events.map(e => [e.from, e.to, e.reason]),
    [[D(0), D(1), 'r1'], [D(1), D(2), 'r2'], [D(2), D(3), 'r3']]);
  const w = C.win(S, D(3), 4);
  assert.deepStrictEqual([w.rt, w.ra, w.p, w.n, w.po], [1, 1, 1, 1, 3]);
  assert.strictEqual(Object.keys(S.occ).length, 4);
});

t('3b. tarefa atrasada concluída hoje gera evento e mantém a origem', () => {
  const S = mk(), a = task(S, 't', D(0));
  mark(S, a, D(3), 'done');
  assert.deepStrictEqual(S.events.map(e => [e.from, e.to]), [[D(0), D(3)]]);
  assert.strictEqual(S.occ[a.id + '|' + D(0)].st, 'postponed');
  assert.strictEqual(a.date, D(3));
});

t('3c. desfazer adiamento no mesmo dia remove o evento', () => {
  const S = mk(), a = task(S, 't', D(0));
  mark(S, a, D(0), 'postponed'); assert.strictEqual(S.events.length, 1);
  mark(S, a, D(0), 'done');
  assert.strictEqual(S.events.length, 0); assert.strictEqual(a.date, D(0));
  assert.strictEqual(C.status(S, a, D(0)), 'done');
});

t('4. cancelamento não é fracasso', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  mark(S, a, D(0), 'done'); mark(S, a, D(1), 'cancelled', 'viagem');
  const w = C.win(S, D(1), 2);
  assert.deepStrictEqual([w.p, w.n, w.dd], [1, 1, 1]);
  assert.strictEqual(C.rates(S, w).te.v, 100);
  assert.strictEqual(C.day(S, D(1)).p, 0);
});

t('5. descanso planejado não é falha', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  mark(S, a, D(0), 'done'); mark(S, a, D(1), 'rest');
  assert.strictEqual(C.day(S, D(1)).p, 0);
  assert.strictEqual(C.streak(S, D(2)).planned, 1);
});

t('6. execução parcial é distinta de completa', () => {
  const S = mk(), a = hab(S, 'a', D(0)), b = hab(S, 'b', D(0));
  mark(S, a, D(0), 'done'); mark(S, b, D(0), 'partial');
  const x = C.day(S, D(0));
  assert.deepStrictEqual([x.p, x.n, x.pa, x.r], [2, 1, 1, 0.5]);
  assert.strictEqual(C.win(S, D(0), 1).cs, 0);
});

t('7. alteração de frequência preserva o histórico', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  mark(S, a, D(0), 'done'); mark(S, a, D(1), 'done');
  const before = JSON.stringify(C.day(S, D(1)));
  assert(C.setDays(S, a.id, [1], D(2)));
  assert.strictEqual(JSON.stringify(C.day(S, D(1))), before);
  assert.strictEqual(C.day(S, D(2)).p, 0);
  assert.strictEqual(C.day(S, D(7)).p, 1);
  assert.strictEqual(a.freq.length, 2);
  assert.strictEqual(C.setDays(S, a.id, [2], D(0)), false, 'não reescreve o passado');
});

t('8. mudança de meta preserva medições', () => {
  const S = mk(), g = goal(S);
  C.recordMeasure(S, g.id, 50, D(0), '');
  assert.strictEqual(C.progress(g), 50);
  C.changeTarget(S, g.id, 200, 'revisão', D(1));
  assert.strictEqual(C.progress(g), 25);
  assert.strictEqual(g.targetHist[0].prev, 100);
  assert.strictEqual(C.history(S, g.id).length, 1);
  assert.throws(() => C.changeTarget(S, g.id, 0, '', D(1)));
});

t('9. histórico de resultados só acrescenta', () => {
  const S = mk(), g = goal(S);
  [10, 20, 35].forEach((v, i) => C.recordMeasure(S, g.id, v, D(i), 'n' + i));
  const h = C.history(S, g.id);
  assert.deepStrictEqual(h.map(m => m.prev), [null, 10, 20]);
  assert.deepStrictEqual(h.map(m => m.value), [10, 20, 35]);
  assert.strictEqual(g.actual, 35);
  assert.throws(() => C.recordMeasure(S, g.id, 'x', D(0), ''));
  assert.strictEqual(C.history(S, g.id).length, 3);
  const inv = Object.assign(goal(S), { inv: true, target: 70, actual: 80 });
  assert.strictEqual(C.progress(inv), 88);
});

t('10. capacidade por dia da semana', () => {
  const cap = (mins, av) => { const S = mk(); S.cfg.avail[1] = av; mins.forEach((m, i) => hab(S, 'h' + i, D(0), m)); return C.capacity(S, D(0)); };
  assert.strictEqual(cap([60, 36], 120).level, 'margem');        // 80%
  assert.strictEqual(cap([97], 120).level, 'exigente');          // 81%
  assert.strictEqual(cap([120], 120).level, 'exigente');         // 100%
  assert.strictEqual(cap([121], 120).level, 'sobrecarga');       // 101%
  assert.strictEqual(cap([30], 0).ic, Infinity);
  assert.strictEqual(cap([0], 0).level, 'livre');
  const S = mk(); S.cfg.avail[1] = 120; S.cfg.avail[2] = 480;
  assert.strictEqual(C.capacity(S, D(0)).avail, 120);
  assert.strictEqual(C.capacity(S, D(1)).avail, 480);
});

t('11. consolidação semanal', () => {
  const S = mk(); S.cfg.avail = [0, 120, 120, 120, 120, 120, 0];
  hab(S, 'h', D(0), 100);
  const w = C.weekCapacity(S, D(0));
  assert.deepStrictEqual([w.planned, w.avail, w.ic, w.level, w.overDays], [700, 600, 117, 'sobrecarga', 2]);
});

t('12a. migração da versão 1', () => {
  const v1 = { tasks: [
    { id: 'a', title: 'H', kind: 'habit', pri: 1, start: D(0), date: D(0), done: { [D(0)]: 1, [D(1)]: 1 }, doneOn: null },
    { id: 'b', title: 'T', kind: 'once', pri: 0, start: D(0), date: D(0), done: {}, doneOn: D(2) }],
    moves: [D(1)],
    goals: [{ id: 'g1', title: 's', scope: 'week', period: D(0), done: true }, { id: 'g2', title: 'm', scope: 'month', period: '2026-03', done: true }] };
  const copy = JSON.stringify(v1), r = C.migrate(v1);
  assert(r.ok, JSON.stringify(r.errors));
  const S = r.state;
  assert.strictEqual(JSON.stringify(v1), copy, 'entrada não pode ser alterada');
  assert.strictEqual(S.v, 3); assert.strictEqual(S.acts.length, 2);
  assert.strictEqual(S.occ['a|' + D(1)].st, 'done');
  assert.strictEqual(S.occ['b|' + D(2)].st, 'done');
  assert.strictEqual(S.acts[1].date, D(2));
  assert.strictEqual(S.meas.length, 1);
});

t('12b. migração da versão 2 reconstrói eventos e medições', () => {
  const v2 = { v: 2, acts: [{ id: 't', title: 'x', kind: 'task', pri: 0, sec: '', min: 15, start: D(0), date: D(2), arch: null }],
    occ: { ['t|' + D(0)]: { st: 'postponed', note: 'a' }, ['t|' + D(1)]: { st: 'postponed', note: 'b' } },
    goals: [{ id: 'g', scope: 'month', title: 'm', period: '2026-03', target: 10, actual: 4, unit: 'x', inv: false, sec: '' }],
    log: [], cfg: { th: 70, cap: 300 } };
  const r = C.migrate(v2); assert(r.ok, JSON.stringify(r.errors));
  assert.deepStrictEqual(r.state.events.map(e => [e.from, e.to, e.rebuilt]), [[D(0), D(1), true], [D(1), D(2), true]]);
  assert.strictEqual(r.state.meas[0].value, 4);
  assert.deepStrictEqual(r.state.cfg.avail, [300, 300, 300, 300, 300, 300, 300]);
  const bad = JSON.parse(JSON.stringify(v2)); bad.occ['t|' + D(3)] = { st: 'postponed', note: '' };
  const r2 = C.migrate(bad); assert(r2.ok); assert.strictEqual(r2.warnings.length, 1);
});

function sample() {
  const S = mk(), h = hab(S, 'h', D(0), 30), t = task(S, 't', D(0)), g = goal(S);
  mark(S, h, D(0), 'done'); mark(S, h, D(1), 'partial');
  mark(S, t, D(0), 'postponed', 'x'); mark(S, t, D(1), 'done');
  C.recordMeasure(S, g.id, 42, D(1), 'ok');
  return S;
}

t('13. exportação, importação e validação', () => {
  const S = sample(), j = C.toJSON(S), r = C.fromJSON(j);
  assert(r.ok); assert.deepStrictEqual(r.state, S);
  const bad = fn => { const c = JSON.parse(j); fn(c); assert.strictEqual(C.fromJSON(JSON.stringify(c)).ok, false); };
  bad(c => delete c.acts[0].id);
  bad(c => c.acts[0].start = '2026-13-40');
  bad(c => c.events[0].act = 'zzz');
  bad(c => c.cfg.avail = [1]);
  bad(c => c.occ['zzz|' + D(0)] = { st: 'done' });
  bad(c => c.meas[0].goal = 'zzz');
  assert.strictEqual(C.fromJSON('{lixo').ok, false);
  assert.strictEqual(C.fromJSON('{"v":9}').ok, false);
});

t('14. persistência após recarregar (serializar e restaurar)', () => {
  const S = sample(), R = C.fromJSON(C.toJSON(S)).state;
  assert.deepStrictEqual(C.win(R, D(5), 6), C.win(S, D(5), 6));
  assert.deepStrictEqual(C.streak(R, D(2)), C.streak(S, D(2)));
  assert.deepStrictEqual(C.weekCapacity(R, D(0)), C.weekCapacity(S, D(0)));
});

t('15. amostra pequena e comparação entre períodos', () => {
  const S = mk(), a = hab(S, 'a', D(0)), b = hab(S, 'b', D(0));
  for (let i = 0; i < 7; i++) { mark(S, a, D(i), 'done'); mark(S, b, D(i), 'done'); }
  for (let i = 7; i < 14; i++) { mark(S, a, D(i), 'done'); if (i < 10) mark(S, b, D(i), 'done'); }
  const c = C.compare(S, D(13), 7);
  assert.deepStrictEqual([c.rc.te.v, c.rp.te.v, c.delta, c.rc.te.low], [71, 100, -29, false]);
  const P = mk(), h = hab(P, 'h', D(0));
  for (let i = 0; i < 14; i++) mark(P, h, D(i), 'done');
  const d = C.compare(P, D(13), 7);
  assert.strictEqual(d.rc.te.low, true); assert.strictEqual(d.delta, null);
});

t('16. sem duplicação artificial de ocorrências', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  mark(S, a, D(0), 'done'); mark(S, a, D(0), 'done'); mark(S, a, D(0), 'partial');
  assert.strictEqual(Object.keys(S.occ).length, 1);
  assert.strictEqual(C.day(S, D(0)).p, 1);
  mark(S, a, D(0), 'pending'); assert.strictEqual(Object.keys(S.occ).length, 0);
});

t('17. arquivar preserva o histórico passado', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  mark(S, a, D(0), 'done'); C.archive(S, a.id, D(2));
  assert.strictEqual(C.day(S, D(0)).n, 1);
  assert.strictEqual(C.day(S, D(2)).p, 0);
  assert(C.validate(S).ok);
});

console.log(`\n${ok} aprovados, ${fail} reprovados`);
process.exit(fail ? 1 : 0);

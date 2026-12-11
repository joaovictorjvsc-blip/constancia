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


/* ---------------- Entrega 1.1 ---------------- */
const memIO = o => { o = o || {}; const m = {}; return { m, get: k => (k in m ? m[k] : null),
  put: (k, v) => { if (o.failPut && o.failPut(k)) return false; m[k] = v; return true },
  remove: k => { delete m[k]; }, keys: () => Object.keys(m) }; };

t('18. validação rejeita estruturas malformadas (e aceita a válida)', () => {
  const j = C.toJSON(sample());
  assert(C.fromJSON(j).ok, 'JSON válido deve ser aceito');
  const bad = (nome, fn) => { const c = JSON.parse(j); fn(c); const r = C.fromJSON(JSON.stringify(c)); assert.strictEqual(r.ok, false, nome); assert(r.errors.length, 'deve informar o problema: ' + nome); };
  bad('id repetido', c => c.acts.push(Object.assign({}, c.acts[0])));
  bad('id com aspas', c => { c.acts[0].id = 'x" onclick="1'; });
  bad('título vazio', c => { c.acts[0].title = ' '; });
  bad('prioridade', c => { c.acts[0].pri = 7; });
  bad('minutos negativos', c => { c.acts[0].min = -5; });
  bad('minutos como texto', c => { c.acts[0].min = '30'; });
  bad('frequência vazia', c => { c.acts[0].freq[0].days = []; });
  bad('dia da semana 9', c => { c.acts[0].freq[0].days = [9]; });
  bad('evento invertido', c => { c.events[0].to = c.events[0].from; });
  bad('evento repetido', c => c.events.push(Object.assign({}, c.events[0], { id: 'novo' })));
  bad('evento em hábito', c => { c.events[0].act = c.acts[0].id; });
  bad('mês inválido', c => { c.goals[0].period = '2026-13'; });
  bad('alvo como texto', c => { c.goals[0].target = '100'; });
  bad('targetHist malformado', c => { c.goals[0].targetHist = [{ at: 'x', prev: 1, value: 2 }]; });
  bad('medição com valor texto', c => { c.meas[0].value = 'x'; });
  bad('log malformado', c => c.log.push({ m: 5 }));
  bad('limite fora da faixa', c => { c.cfg.th = 500; });
  bad('margem zero', c => { c.cfg.margin = 0; });
  bad('disponibilidade absurda', c => { c.cfg.avail[0] = 99999; });
  bad('estado de ocorrência inválido', c => { c.occ[Object.keys(c.occ)[0]].st = 'xx'; });
});

t('19. segurança: esc neutraliza HTML e ids maliciosos são rejeitados', () => {
  const s = C.esc('"><img src=x onerror=alert(1)>\'`');
  assert(!/[<>"'`]/.test(s)); assert(s.includes('&lt;img'));
  const c = JSON.parse(C.toJSON(sample())); c.goals[0].id = '"><script>';
  assert.strictEqual(C.fromJSON(JSON.stringify(c)).ok, false);
});

t('20. importação é interrompida se o backup falha', () => {
  const S = sample(), io = memIO({ failPut: k => k.startsWith('constancia-bak-') }), st = C.makeStore(io);
  assert(st.save(S)); const antes = io.m['constancia-v3'];
  const r = st.importText(C.toJSON(C.create()), S);
  assert.strictEqual(r.ok, false); assert.strictEqual(io.m['constancia-v3'], antes);
});

t('21. importação: sucesso cria backup; falha de gravação mantém o estado e não confirma', () => {
  const S = sample(), io = memIO(), st = C.makeStore(io); st.save(S);
  const antes = io.m['constancia-v3'], r = st.importText(C.toJSON(C.create()), S);
  assert(r.ok); assert(Object.keys(io.m).some(k => k.includes('antes-importar')));
  assert.notStrictEqual(io.m['constancia-v3'], antes);
  const f = { on: false }, io2 = memIO({ failPut: k => f.on && k === 'constancia-v3' }), st2 = C.makeStore(io2);
  st2.save(S); const b2 = io2.m['constancia-v3']; f.on = true;
  assert.strictEqual(st2.importText(C.toJSON(C.create()), S).ok, false);
  assert.strictEqual(io2.m['constancia-v3'], b2);
  assert.strictEqual(st2.save(S), false, 'falha de gravação não pode retornar sucesso');
});

t('22. carga: dado inválido não é sobrescrito; migração preserva a chave antiga e exige backup', () => {
  let io = memIO(), st = C.makeStore(io); io.m['constancia-v3'] = '{"v":3,"acts":"x"}';
  st.load(); assert(st.locked); assert.strictEqual(io.m['constancia-v3'], '{"v":3,"acts":"x"}');
  assert.strictEqual(st.save(C.create()), false); assert(Object.keys(io.m).some(k => k.includes('invalido')));
  const v2 = JSON.stringify({ v: 2, acts: [], occ: {}, goals: [], log: [], cfg: { th: 70, cap: 480 } });
  io = memIO(); st = C.makeStore(io); io.m['constancia-v2'] = v2;
  const r = st.load(); assert.strictEqual(r.S.v, 3); assert(io.m['constancia-v2'] && io.m['constancia-v3']);
  assert(Object.keys(io.m).some(k => k.includes('antes-migrar')));
  io = memIO({ failPut: k => k.startsWith('constancia-bak-') }); st = C.makeStore(io); io.m['constancia-v2'] = v2;
  st.load(); assert(st.locked); assert(!io.m['constancia-v3']);
});

t('23. ausência de amostra é null; zero é 0%; integral é 100%; parcial não é integral', () => {
  const S = mk(); assert.strictEqual(C.rates(S, C.win(S, D(6), 7)).te.v, null);
  const a = hab(S, 'h', D(0)); assert.strictEqual(C.rates(S, C.win(S, D(1), 2)).te.v, 0);
  mark(S, a, D(0), 'done'); mark(S, a, D(1), 'partial');
  assert.strictEqual(C.rates(S, C.win(S, D(1), 2)).te.v, 50);
  mark(S, a, D(1), 'done'); assert.strictEqual(C.rates(S, C.win(S, D(1), 2)).te.v, 100);
});

t('24. primeiro adiamento: origem e destino atribuídos às datas corretas', () => {
  const S = mk(), a = task(S, 't', D(0)); mark(S, a, D(0), 'postponed', 'x');
  const w = C.win(S, D(1), 2); assert.deepStrictEqual([w.rt, w.ra, w.p, w.po], [1, 1, 1, 1]);
  assert.strictEqual(C.day(S, D(0)).p, 0); assert.strictEqual(C.day(S, D(1)).p, 1);
  const i = C.postponeInfo(S, a); assert.deepStrictEqual([i.count, i.successive, i.final.date, i.final.status], [1, false, D(1), 'pending']);
});

t('25. adiamentos sucessivos, cancelamento posterior e histórico preservado', () => {
  const S = mk(), a = task(S, 't', D(0));
  mark(S, a, D(0), 'postponed'); mark(S, a, D(1), 'postponed'); mark(S, a, D(2), 'cancelled', 'desistiu');
  const i = C.postponeInfo(S, a); assert.deepStrictEqual([i.count, i.successive, i.final.status], [2, true, 'cancelled']);
  const w = C.win(S, D(2), 3); assert.deepStrictEqual([w.rt, w.ra, w.p], [1, 1, 0]);
  mark(S, a, D(2), 'done'); assert.strictEqual(S.events.length, 2);
  assert.strictEqual(C.postponeInfo(S, a).final.status, 'done');
  assert.strictEqual(C.postponeSummary(S, D(0)).length, 1);
});

t('26. capacidade: fronteiras sem arredondar e disponibilidade dinâmica', () => {
  const S = mk(); S.cfg.avail[1] = 300; hab(S, 'h', D(0), 241);
  let c = C.capacity(S, D(0)); assert.strictEqual(c.level, 'exigente'); assert.strictEqual(c.ic, 80);   // 80,33%
  S.cfg.avail[1] = 1000; c = C.capacity(S, D(0)); assert.strictEqual(c.level, 'margem');
  const P = mk(); P.cfg.avail[1] = 1000; hab(P, 'h', D(0), 1001);
  assert.strictEqual(C.capacity(P, D(0)).level, 'sobrecarga');                                         // 100,1%
  hab(P, 'sem duração', D(0), 0); assert.strictEqual(C.capacity(P, D(0)).unsized, 1);
});

t('27. meta de redução até zero usa a referência inicial explícita', () => {
  const S = mk(), g = Object.assign(goal(S), { inv: true, target: 0, base: { value: 500, at: D(0) } }), p = () => C.progress(g);
  assert.strictEqual(p(), null);
  C.recordMeasure(S, g.id, 500, D(0), ''); assert.strictEqual(p(), 0);
  C.recordMeasure(S, g.id, 200, D(1), ''); assert.strictEqual(p(), 60);
  C.recordMeasure(S, g.id, 700, D(2), ''); assert.strictEqual(p(), 0, 'piora não gera progresso negativo');
  C.recordMeasure(S, g.id, 0, D(3), ''); assert.strictEqual(p(), 100);
  const h = goal(S); assert.throws(() => C.changeTarget(S, h.id, 0, 'x', D(0)));
  assert.strictEqual(C.progress(Object.assign({}, h, { target: 0, actual: 5 })), null);
  assert(C.validate(S).ok);
});

t('28. medição fora de ordem mantém a cronologia e rejeita duplicata', () => {
  const S = mk(), g = goal(S);
  C.recordMeasure(S, g.id, 50, D(5), ''); C.recordMeasure(S, g.id, 30, D(2), ''); C.recordMeasure(S, g.id, 40, D(3), '');
  assert.deepStrictEqual(C.history(S, g.id).map(m => [m.at, m.value, m.prev]), [[D(2), 30, null], [D(3), 40, 30], [D(5), 50, 40]]);
  assert.strictEqual(g.actual, 50);
  assert.throws(() => C.recordMeasure(S, g.id, 40, D(3), ''), /já existe/i);
  assert(C.validate(S).ok);
});

t('29. sequência com mudança de frequência e cancelamento', () => {
  const S = mk(), a = hab(S, 'h', D(0));
  mark(S, a, D(0), 'done'); mark(S, a, D(1), 'done');
  assert(C.setDays(S, a.id, [1, 3, 5], D(2)));
  mark(S, a, D(2), 'done'); mark(S, a, D(4), 'cancelled');
  assert.deepStrictEqual(C.streak(S, D(5)), { planned: 3, calendar: 3 });
});

t('30. alteração de alvo não apaga medições nem alvos anteriores', () => {
  const S = mk(), g = goal(S); C.recordMeasure(S, g.id, 10, D(0), '');
  C.changeTarget(S, g.id, 150, 'r1', D(1)); C.changeTarget(S, g.id, 80, 'r2', D(2));
  assert.deepStrictEqual(g.targetHist.map(x => [x.prev, x.value, x.reason]), [[100, 150, 'r1'], [150, 80, 'r2']]);
  assert.strictEqual(C.history(S, g.id).length, 1); assert(C.validate(S).ok);
});


/* ---------------- Entrega 1.1.1 ---------------- */
t('31. [1] Store.save valida antes de gravar e preserva o estado anterior', () => {
  const io = memIO(), st = C.makeStore(io), S = sample();
  assert(st.save(S)); const antes = io.m['constancia-v3'];
  S.acts[0].pri = 9;
  assert.strictEqual(st.save(S), false);
  assert.strictEqual(st.error.code, 'invalid'); assert(st.error.errors.join().includes('prioridade'));
  assert.strictEqual(io.m['constancia-v3'], antes, 'estado anterior intacto');
  S.acts[0].pri = 1; assert(st.save(S)); assert.strictEqual(st.error, null);
  const f = { on: true }, io2 = memIO({ failPut: k => f.on && k === 'constancia-v3' }), st2 = C.makeStore(io2);
  assert.strictEqual(st2.save(S), false); assert.strictEqual(st2.error.code, 'write');
});

t('32. [2] Store.load: falha de backup é diferente de falha de validação', () => {
  const mkio = falha => { const io = memIO({ failPut: k => falha && k.startsWith('constancia-bak-') }); io.m['constancia-v3'] = '{"v":3,"acts":"x"}'; return io; };
  let io = mkio(false), st = C.makeStore(io), r = st.load();
  assert.deepStrictEqual([r.code, r.backup, st.locked], ['invalid', true, true]); assert(/cópia foi guardada/.test(r.msg));
  io = mkio(true); st = C.makeStore(io); r = st.load();
  assert.deepStrictEqual([r.code, r.backup, st.locked], ['invalid', false, true]);
  assert(!/cópia foi guardada/.test(r.msg)); assert(/NÃO foi possível guardar/.test(r.msg));
  assert.strictEqual(io.m['constancia-v3'], '{"v":3,"acts":"x"}'); assert.strictEqual(st.save(C.create()), false);
  const io3 = memIO({ failPut: k => k.startsWith('constancia-bak-') }); io3.m['constancia-v2'] = JSON.stringify({ v: 2, acts: [], occ: {}, goals: [], log: [], cfg: { th: 70, cap: 480 } });
  const st3 = C.makeStore(io3); assert.strictEqual(st3.load().code, 'backup-failed'); assert(st3.locked); assert(!io3.m['constancia-v3']);
});

t('33. [3] integridade de eventos de adiamento', () => {
  const build = () => { const S = mk(), a = task(S, 't', D(0)); mark(S, a, D(0), 'postponed'); mark(S, a, D(1), 'postponed'); mark(S, a, D(2), 'postponed'); return S; };
  assert(C.validate(build()).ok);
  const bad = (nome, fn, texto) => { const S = build(); fn(S); const v = C.validate(S); assert.strictEqual(v.ok, false, nome); if (texto) assert(v.errors.join(' | ').includes(texto), nome + ': ' + v.errors.join(' | ')); };
  const id = () => build().acts[0].id;
  bad('origem não está postponed', S => { S.occ[S.acts[0].id + '|' + D(0)].st = 'done'; }, 'origem');
  bad('origem sem ocorrência', S => { delete S.occ[S.acts[0].id + '|' + D(1)]; }, 'origem');
  bad('cadeia descontínua', S => { S.events[0].to = D(2); }, 'descontínua');
  bad('data final ≠ data atual', S => { S.acts[0].date = D(9); }, 'data atual');
  bad('ocorrência adiada sem evento', S => { S.events = S.events.filter(e => e.from !== D(2)); S.acts[0].date = D(2); }, 'sem evento');
  const L = mk(), a = task(L, 'legado', D(0)); L.occ[a.id + '|' + D(0)] = { st: 'postponed', note: '', legacy: true };
  assert(C.validate(L).ok, 'registro antigo marcado como legacy é aceito');
  const v2 = { v: 2, acts: [{ id: 't', title: 'x', kind: 'task', pri: 0, sec: '', min: 15, start: D(0), date: D(2), arch: null }],
    occ: { ['t|' + D(0)]: { st: 'postponed', note: '' }, ['t|' + D(3)]: { st: 'postponed', note: '' } }, goals: [], log: [], cfg: { th: 70, cap: 300 } };
  const r = C.migrate(v2); assert(r.ok && r.warnings.length === 1 && r.state.events.length === 0, 'cadeia contraditória antiga não vira evento');
});

t('34. [4] alteração de alvo: justificativa, data, histórico preservado', () => {
  const S = mk(), g = goal(S); C.recordMeasure(S, g.id, 40, D(0), '');
  assert.throws(() => C.changeTarget(S, g.id, 150, '  ', D(1)), /justificativa/i);
  assert.throws(() => C.changeTarget(S, g.id, 100, 'igual', D(1)), /já tem esse valor/);
  assert.throws(() => C.changeTarget(S, g.id, 150, 'x', 'ontem'), /Data/);
  C.changeTarget(S, g.id, 150, ' mais ambição ', D(1)); C.changeTarget(S, g.id, 80, 'realismo', D(4));
  assert.deepStrictEqual(g.targetHist.map(x => [x.at, x.prev, x.value, x.reason]), [[D(1), 100, 150, 'mais ambição'], [D(4), 150, 80, 'realismo']]);
  assert.strictEqual(g.target, 80); assert.strictEqual(C.history(S, g.id).length, 1); assert.strictEqual(C.progress(g), 50);
  assert(C.validate(S).ok);
});

t('35. [5] medições: mesmo valor em datas diferentes; uma medição por meta por data', () => {
  const S = mk(), g = goal(S);
  C.recordMeasure(S, g.id, 10, D(1), ''); C.recordMeasure(S, g.id, 10, D(2), '');
  assert.strictEqual(C.history(S, g.id).length, 2); assert.strictEqual(g.actual, 10);
  assert.throws(() => C.recordMeasure(S, g.id, 10, D(2), ''), /já existe/i);
  assert.throws(() => C.recordMeasure(S, g.id, 15, D(2), 'correção'), /já existe/i, 'valor diferente na mesma data também é rejeitado');
  assert.strictEqual(C.history(S, g.id).length, 2, 'nada foi substituído'); assert.strictEqual(g.actual, 10);
  C.recordMeasure(S, g.id, 5, D(0), 'antiga'); assert.strictEqual(g.actual, 10, 'inserção antiga não muda o valor atual');
  assert.deepStrictEqual(C.history(S, g.id).map(m => [m.at, m.value, m.prev]), [[D(0), 5, null], [D(1), 10, 5], [D(2), 10, 10]]);
  C.recordMeasure(S, g.id, 12, D(3), ''); assert.strictEqual(g.actual, 12);
  assert(C.validate(S).ok);
});

t('36. [6] referência inicial: explícita, preservada e independente das medições', () => {
  assert.throws(() => C.addMonthGoal(mk(), { title: 'Dívida', target: 0, inv: true, unit: 'R$' }, D(0)), /valor inicial/i);
  const S = mk(), g = C.addMonthGoal(S, { title: 'Dívida', target: 0, inv: true, unit: 'R$', base: 1000 }, D(0));
  assert.deepStrictEqual(g.base, { value: 1000, at: D(0) });
  C.recordMeasure(S, g.id, 600, D(1), ''); assert.strictEqual(C.progress(g), 40);
  C.changeTarget(S, g.id, 100, 'meta intermediária', D(2));
  assert.strictEqual(C.progress(g), Math.round(100 / 600 * 100), 'alvo positivo usa alvo ÷ realizado');
  C.changeTarget(S, g.id, 0, 'voltei a zerar', D(3));
  assert.deepStrictEqual(g.base, { value: 1000, at: D(0) }, 'base preservada'); assert.strictEqual(C.progress(g), 40);
  assert.throws(() => C.setBase(S, g.id, 900, D(3)), /já foi definido/);
  // histórico anterior à alteração do alvo, sem base: a 1ª medição NÃO vira referência automaticamente
  const L = mk(), h = Object.assign(goal(L), { inv: true, target: 50 });
  C.recordMeasure(L, h.id, 200, D(0), ''); C.recordMeasure(L, h.id, 120, D(1), '');
  assert.throws(() => C.changeTarget(L, h.id, 0, 'quitar', D(2)), /valor inicial/i);
  C.setBase(L, h.id, 200, D(2)); C.changeTarget(L, h.id, 0, 'quitar', D(2));
  assert.strictEqual(C.progress(h), 40); assert.strictEqual(C.history(L, h.id).length, 2);
  const sem = Object.assign(goal(mk()), { inv: true, target: 0, actual: 5 }); assert.strictEqual(C.progress(sem), null, 'sem base, sem progresso inventado');
  assert(C.validate(S).ok && C.validate(L).ok);
});

t('37. invariantes: operações do núcleo nunca geram estado inválido (fuzz com 40 sementes)', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let x = seed * 2654435761 % 4294967296; const rnd = n => { x = (x * 1664525 + 1013904223) % 4294967296; return Math.floor(x / 4294967296 * n); };
    const S = mk(); let today = D(0);
    for (let step = 0; step < 120; step++) {
      const op = rnd(10);
      if (op === 0) today = C.add(today, rnd(3));
      else if (op === 1 && S.acts.length < 8) C.addAct(S, { title: 'a' + step, kind: rnd(2) ? 'task' : 'habit', min: rnd(60), pri: rnd(3) }, today);
      else if (op === 2 && S.acts.length) { const a = S.acts[rnd(S.acts.length)]; if (a.kind === 'habit') C.setDays(S, a.id, [rnd(7), rnd(7), rnd(7)], today); }
      else if (op === 3 && S.acts.length && rnd(6) === 0) C.archive(S, S.acts[rnd(S.acts.length)].id, today);
      else if (op === 4) { if (!S.goals.length || rnd(3) === 0) try { C.addMonthGoal(S, { title: 'g', target: rnd(2) ? 100 : 0, inv: !!rnd(2), base: 50 }, today); } catch (e) {} else { const g = S.goals[rnd(S.goals.length)]; try { C.recordMeasure(S, g.id, rnd(200), C.add(today, -rnd(5)), ''); } catch (e) {} } }
      else if (op === 5 && S.goals.length) { try { C.changeTarget(S, S.goals[rnd(S.goals.length)].id, rnd(150), 'r', today); } catch (e) {} }
      else if (S.acts.length) {
        const a = S.acts[rnd(S.acts.length)], late = a.kind === 'task' && a.date < today && !S.occ[a.id + '|' + a.date];
        if (a.arch && today >= a.arch) continue;
        if (C.eligible(S, a, today) || late) C.setStatus(S, a.id, ['done', 'partial', 'postponed', 'cancelled', 'rest', 'pending'][rnd(6)], 'n', today);
      }
      const v = C.validate(S); assert(v.ok, `semente ${seed}, passo ${step}: ${v.errors.join(' | ')}`);
    }
    assert(C.fromJSON(C.toJSON(S)).ok);
  }
});


/* ---------------- Correção residual da Entrega 1.1.1 ---------------- */
t('38. [1] commit restaura o último estado persistido em qualquer falha', () => {
  const f = { on: false }, io = memIO({ failPut: k => f.on && k === 'constancia-v3' }), st = C.makeStore(io);
  let S = C.create(); assert(st.commit(S).ok);
  C.addAct(S, { title: 'A', kind: 'habit' }, D(0)); let r = st.commit(S); assert(r.ok); S = r.state;
  const persistido = io.m['constancia-v3'];
  C.addAct(S, { title: 'B (não gravada)', kind: 'habit' }, D(0)); f.on = true; r = st.commit(S);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'write'); S = r.state;
  assert.deepStrictEqual(S.acts.map(a => a.title), ['A'], 'a interface volta ao último estado gravado');
  assert.strictEqual(io.m['constancia-v3'], persistido, 'dados anteriores preservados');
  f.on = false; C.addAct(S, { title: 'C', kind: 'habit' }, D(0)); r = st.commit(S); assert(r.ok); S = r.state;
  assert.deepStrictEqual(JSON.parse(io.m['constancia-v3']).acts.map(a => a.title), ['A', 'C'], 'operação posterior não grava a alteração que falhou');
  const antes = io.m['constancia-v3']; S.acts[0].pri = 9; r = st.commit(S);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'invalid'); S = r.state;
  assert.strictEqual(S.acts[0].pri, 0); assert.strictEqual(io.m['constancia-v3'], antes);
  assert.strictEqual(JSON.parse(st.good).acts.length, 2, 'snapshot só muda após gravação confirmada');
});

t('38b. [1] gravação que "parece" ok mas não confere, e estado bloqueado, também restauram', () => {
  const m = {}, io = { get: k => (k in m ? m[k] : null), put: (k, v) => { if (k !== 'constancia-v3' || !m.__mentir) m[k] = v; return true; }, remove: k => { delete m[k]; }, keys: () => Object.keys(m) };
  const st = C.makeStore(io); let S = C.create(); C.addAct(S, { title: 'A', kind: 'habit' }, D(0)); assert(st.commit(S).ok);
  const antes = m['constancia-v3']; m.__mentir = true; C.addAct(S, { title: 'B', kind: 'habit' }, D(0));
  const r = st.commit(S); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, 'write');
  assert.strictEqual(m['constancia-v3'], antes); assert.strictEqual(r.state.acts.length, 1);
  const io2 = memIO(); io2.m['constancia-v3'] = '{"v":3,"acts":"x"}'; const st2 = C.makeStore(io2); const L = st2.load();
  C.addAct(L.S, { title: 'X', kind: 'habit' }, D(0)); const r2 = st2.commit(L.S);
  assert.strictEqual(r2.ok, false); assert.strictEqual(r2.error.code, 'locked'); assert.strictEqual(r2.state.acts.length, 0);
  assert.strictEqual(io2.m['constancia-v3'], '{"v":3,"acts":"x"}');
});

t('39. [2] importação: falhas de armazenamento, mensagens distintas e coerência com o log', () => {
  const base = () => { const S = sample(); return S; }, novo = () => { const S = C.create(); C.addAct(S, { title: 'Importada', kind: 'habit' }, D(0)); return C.toJSON(S); };
  // falha ao gravar o estado novo
  let f = { on: false }, io = memIO({ failPut: k => f.on && k === 'constancia-v3' }), st = C.makeStore(io), S = base(); st.commit(S);
  const antes = io.m['constancia-v3']; f.on = true; const r1 = st.importText(novo(), S, 'Dados importados de arquivo');
  assert.strictEqual(r1.ok, false); assert.strictEqual(r1.code, 'write-failed'); assert.strictEqual(io.m['constancia-v3'], antes);
  const bak = Object.keys(io.m).filter(k => k.includes('antes-importar')); assert.strictEqual(bak.length, 1, 'backup preservado');
  assert.deepStrictEqual(JSON.parse(io.m[bak[0]]), JSON.parse(C.toJSON(S)), 'backup contém o estado anterior');
  // falha de backup
  const io2 = memIO({ failPut: k => k.startsWith('constancia-bak-') }), st2 = C.makeStore(io2); st2.commit(S);
  const r2 = st2.importText(novo(), S, 'x'); assert.strictEqual(r2.code, 'backup-failed');
  // arquivo inválido
  const r3 = st.importText('{"v":3,"acts":1}', S, 'x'); assert.strictEqual(r3.code, 'invalid-file');
  assert.strictEqual(new Set([r1.error, r2.error, r3.error]).size, 3, 'mensagens distintas por causa');
  // sucesso: o que foi persistido é exatamente o estado exibido, incluindo o log
  f.on = false; const ok1 = st.importText(novo(), S, 'Dados importados de arquivo'); assert(ok1.ok);
  assert.strictEqual(io.m['constancia-v3'], C.toJSON(ok1.state)); assert.strictEqual(JSON.parse(st.good).acts[0].title, 'Importada');
  assert.strictEqual(ok1.state.log[0].m, 'Dados importados de arquivo');
  assert.strictEqual(ok1.warnings.length, 0);
  // sucesso com avisos (arquivo de versão anterior)
  const antigo = JSON.parse(C.toJSON(sample())), g = antigo.goals[0]; antigo.meas.push(Object.assign({}, antigo.meas[0], { id: 'm2', value: 43 }));
  const ok2 = st.importText(JSON.stringify(antigo), ok1.state, 'Dados importados de arquivo'); assert(ok2.ok); assert(ok2.warnings.length >= 1);
  assert.strictEqual(C.validate(ok2.state).ok, true);
});

t('40. [3] unicidade de medições na validação; dados antigos preservados', () => {
  const S = sample(), g = S.goals[0];
  const dup = JSON.parse(C.toJSON(S)); dup.meas.push(Object.assign({}, dup.meas[0], { id: 'dup', value: 99 }));
  const v = C.validate(dup); assert.strictEqual(v.ok, false); assert(v.errors.join().includes('mesma data'));
  const st = C.makeStore(memIO()); assert.strictEqual(st.commit(dup).ok, false, 'a gravação rejeita duplicata');
  const r = C.fromJSON(JSON.stringify(dup));       // arquivo de versão anterior: aceito, nada apagado
  assert(r.ok && r.warnings.length === 1); assert.strictEqual(r.state.meas.length, 2);
  assert.deepStrictEqual(r.state.meas.map(m => m.value), [42, 99], 'nenhuma medição foi apagada ou alterada');
  assert.strictEqual(r.state.meas[0].legacy, true); assert.strictEqual(r.state.meas[1].legacy, undefined);
  assert.throws(() => C.recordMeasure(r.state, g.id, 1, D(1), ''), /já existe/i, 'a regra vale também depois da normalização');
  assert(C.validate(r.state).ok);
});

t('41. [4] histórico de alvos: cadeia, último valor e ordem', () => {
  const mkS = () => { const S = mk(), g = goal(S); C.changeTarget(S, g.id, 150, 'a', D(1)); C.changeTarget(S, g.id, 80, 'b', D(2)); C.changeTarget(S, g.id, 120, 'c', D(2)); return S; };
  assert(C.validate(mkS()).ok); assert(C.fromJSON(C.toJSON(mkS())).ok);
  const bad = (nome, fn, txt) => { const S = mkS(); fn(S.goals[0], S); const v = C.validate(S); assert.strictEqual(v.ok, false, nome); assert(v.errors.join(' | ').includes(txt), nome + ': ' + v.errors.join(' | ')); };
  bad('2º registro não parte do 1º', g => { g.targetHist[1].prev = 999; }, 'não parte do valor da anterior');
  bad('último ≠ alvo atual', g => { g.target = 77; }, 'difere do alvo atual');
  bad('fora de ordem', g => { g.targetHist[2].at = D(0); }, 'cronológica');
  bad('valor negativo', g => { g.targetHist[0].value = -1; }, 'inválida');
  bad('zero em meta de aumento', g => { g.targetHist[0].prev = 0; }, 'não positivo');
  bad('histórico não é lista', g => { g.targetHist = {}; }, 'histórico de alvo');
  const L = mk(), h = goal(L); L.goals[0].targetHist = [{ at: D(0), prev: 100, value: 100 }]; assert(C.validate(L).ok, 'histórico válido é aceito');
});

t('42. [5] integridade das metas na validação e nos dados importados', () => {
  const inv = (o, extra) => { const S = mk(); S.goals.push(Object.assign({ id: 'g1', scope: 'month', title: 'x', period: '2026-03', target: 10, actual: null, unit: '', inv: false, sec: '' }, o, extra)); return S; };
  const rej = (nome, S) => assert.strictEqual(C.validate(S).ok, false, nome);
  rej('alvo negativo', inv({ target: -5 })); rej('maior é melhor com alvo 0', inv({ target: 0 }));
  rej('base zero', inv({ inv: true, target: 0, base: { value: 0, at: D(0) } })); rej('base negativa', inv({ inv: true, target: 0, base: { value: -3, at: D(0) } }));
  rej('base em meta de aumento', inv({ target: 5, base: { value: 3, at: D(0) } })); rej('alvo texto', inv({ target: '5' }));
  assert(C.validate(inv({ inv: true, target: 0, base: { value: 1000, at: D(0) } })).ok, 'redução até zero com base positiva');
  assert(C.validate(inv({ inv: true, target: 0 })).ok, 'redução sem base continua válida (sem progresso)');
  // arquivos de versões anteriores: aceitos, marcados e sem cálculo de progresso inventado
  const old = JSON.parse(C.toJSON(inv({ target: 0 }))), r = C.fromJSON(JSON.stringify(old));
  assert(r.ok && r.warnings.length === 1 && r.state.goals[0].legacy === true); assert.strictEqual(C.progress(Object.assign(r.state.goals[0], { actual: 5 })), null);
  const neg = C.fromJSON(JSON.stringify(inv({ target: -5 }))); assert(neg.ok && neg.state.goals[0].legacy === true);
  assert.throws(() => C.addMonthGoal(mk(), { title: 'x', target: -1, inv: true, base: 5 }, D(0)));
  assert.throws(() => C.addMonthGoal(mk(), { title: 'x', target: 0, inv: false }, D(0)));
  assert.throws(() => C.setBase(inv({ inv: true, target: 0 }), 'g1', 0, D(0)));
});

function cadeias() {
  const um = () => { const S = mk(), a = task(S, 'um', D(0)); mark(S, a, D(0), 'postponed', 'r1'); return S; };
  const dois = () => { const S = mk(), a = task(S, 'dois', D(0)); mark(S, a, D(0), 'postponed', 'r1'); mark(S, a, D(1), 'postponed', 'r2'); mark(S, a, D(2), 'postponed', 'r3'); return S; };
  const conclui = () => { const S = dois(); mark(S, S.acts[0], D(3), 'done'); return S; };
  const cancela = () => { const S = dois(); mark(S, S.acts[0], D(3), 'cancelled', 'desistiu'); return S; };
  return { um, dois, conclui, cancela };
}

t('43. [6] cadeias de adiamento válidas: um, sucessivos, conclusão e cancelamento', () => {
  const c = cadeias(), esperado = { um: [1, 'pending'], dois: [3, 'pending'], conclui: [3, 'done'], cancela: [3, 'cancelled'] };
  Object.keys(c).forEach(nome => {
    const S = c[nome](), a = S.acts[0], i = C.postponeInfo(S, a);
    assert(C.validate(S).ok, nome); assert.deepStrictEqual([i.count, i.final.status], esperado[nome], nome);
    assert.strictEqual(i.successive, i.count > 1);
    const R = C.fromJSON(C.toJSON(S)); assert(R.ok && JSON.stringify(R.state) === C.toJSON(S), nome + ': ida e volta idêntica');
    const st = C.makeStore(memIO()), imp = st.importText(C.toJSON(S), C.create(), 'import'); assert(imp.ok, nome + ': importação'); assert.strictEqual(imp.state.events.length, S.events.length);
    assert.deepStrictEqual(imp.state.events.map(e => [e.from, e.to, e.reason]), S.events.map(e => [e.from, e.to, e.reason]), 'histórico preservado');
  });
  const S = c.conclui(), w = C.win(S, D(3), 4); assert.deepStrictEqual([w.rt, w.ra, w.p, w.n], [1, 1, 1, 1]);
  const X = c.cancela(), w2 = C.win(X, D(3), 4); assert.deepStrictEqual([w2.rt, w2.ra, w2.p, w2.n], [1, 1, 0, 0]);
  assert.strictEqual(S.events.length, 3, 'conclusão não apaga eventos');
});

t('44. [6] cadeias contraditórias são rejeitadas na importação sem tocar nos dados atuais', () => {
  const c = cadeias(), atual = sample(), io = memIO(), st = C.makeStore(io); st.commit(atual);
  const antes = io.m['constancia-v3'], atualJSON = C.toJSON(atual);
  const casos = {
    'descontínua': S => { S.events[0].to = D(2); },
    'dois eventos da mesma origem': S => { S.events.push(Object.assign({}, S.events[0], { id: 'dup', to: D(2) })); },
    'destino ≤ origem': S => { S.events[1].to = S.events[1].from; },
    'último destino ≠ data da tarefa': S => { S.acts[0].date = D(9); },
    'origem não está adiada': S => { S.occ[S.acts[0].id + '|' + D(1)].st = 'done'; },
    'origem sem ocorrência': S => { delete S.occ[S.acts[0].id + '|' + D(0)]; },
    'adiada sem evento': S => { S.events.shift(); },
    'evento de atividade inexistente': S => { S.events[0].act = 'zzz'; },
    'evento em hábito': S => { S.acts.push({ id: 'hh', title: 'h', kind: 'habit', pri: 0, sec: '', min: 0, start: D(0), arch: null, freq: [{ from: D(0), days: [1] }] }); S.events[0].act = 'hh'; }
  };
  Object.keys(casos).forEach(nome => {
    const S = c.dois(); casos[nome](S);
    assert.strictEqual(C.validate(S).ok, false, nome);
    const r = st.importText(JSON.stringify(S), atual, 'import'); assert.strictEqual(r.ok, false, nome); assert.strictEqual(r.code, 'invalid-file', nome);
    assert.strictEqual(io.m['constancia-v3'], antes, nome + ': dados atuais intactos'); assert.strictEqual(C.toJSON(atual), atualJSON);
  });
  assert(!Object.keys(io.m).some(k => k.includes('antes-importar')), 'arquivo rejeitado não cria backup nem altera nada');
  const L = c.dois(), a = L.acts[0]; Object.keys(L.occ).forEach(k => { L.occ[k].legacy = true; }); L.events = []; L.acts[0].date = D(3);
  assert(C.validate(L).ok, 'registro antigo marcado legacy (cadeia que não pôde ser reconstruída) é aceito e preservado');
});


/* ---------------- Recuperação de dados originais inválidos e limites alinhados ---------------- */
const ORIG = '{"v":3,"acts":"x","marcador":"ORIGINAL-INVALIDO"}';
const recIO = (f, orig) => { const io = memIO({ failPut: k => (f.bak && k.startsWith('constancia-bak-')) || (f.main && k === 'constancia-v3') }); io.m['constancia-v3'] = orig === undefined ? ORIG : orig; return io; };
const baks = io => Object.keys(io.m).filter(k => k.startsWith('constancia-bak-'));
const arquivoNovo = () => { const N = C.create(); C.addAct(N, { title: 'Importada', kind: 'habit' }, D(0)); return C.toJSON(N); };

t('45. [rec-1] dados inválidos com backup inicial bem-sucedido', () => {
  const f = { bak: false, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load();
  assert.deepStrictEqual([r.code, r.backup, st.locked], ['invalid', true, true]);
  assert.strictEqual(st.recovery.raw, ORIG, 'referência dos dados originais guardada');
  assert.strictEqual(baks(io).length, 1); assert.strictEqual(io.m[baks(io)[0]], ORIG, 'backup idêntico ao original');
  assert.strictEqual(io.m['constancia-v3'], ORIG, 'original intacto'); assert.strictEqual(r.S.acts.length, 0);
});

t('46. [rec-2] dados inválidos com backup inicial malsucedido', () => {
  const f = { bak: true, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load();
  assert.deepStrictEqual([r.code, r.backup, st.locked], ['invalid', false, true]);
  assert.strictEqual(baks(io).length, 0); assert.strictEqual(io.m['constancia-v3'], ORIG);
  assert.strictEqual(st.recovery.raw, ORIG, 'a referência existe mesmo sem backup'); assert(/NÃO foi possível guardar/.test(r.msg));
  assert.strictEqual(st.commit(r.S).ok, false, 'gravação segue bloqueada');
});

t('47. [rec-3] tentativa de importação após falha de backup (sem espaço)', () => {
  const f = { bak: true, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load();
  const imp = st.importText(arquivoNovo(), r.S, 'import');
  assert.strictEqual(imp.ok, false); assert.strictEqual(imp.code, 'backup-failed'); assert(/originais/.test(imp.error));
  assert.strictEqual(io.m['constancia-v3'], ORIG, 'dados originais intactos'); assert.strictEqual(baks(io).length, 0);
  assert.strictEqual(st.recovery.raw, ORIG, 'referência mantida'); assert.strictEqual(st.locked, true);
});

t('48. [rec-4] importação após liberar espaço, sem recarregar, faz backup do ORIGINAL e não do estado vazio', () => {
  const f = { bak: true, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load();
  f.bak = false;                                   // espaço liberado; a página não foi recarregada
  const vazio = C.toJSON(r.S), imp = st.importText(arquivoNovo(), r.S, 'import');
  assert(imp.ok, JSON.stringify(imp));
  assert(baks(io).some(k => io.m[k] === ORIG), 'existe backup com o conteúdo original, byte a byte');
  assert(!baks(io).some(k => io.m[k] === vazio), 'nenhum backup guarda o estado vazio da memória');
  assert.notStrictEqual(io.m['constancia-v3'], ORIG); assert.strictEqual(io.m['constancia-v3'], C.toJSON(imp.state));
  assert.strictEqual(st.recovery, null, 'referência limpa só após a conclusão'); assert.strictEqual(st.locked, false);
  assert(st.commit(imp.state).ok, 'gravações normais voltam a funcionar');
});

t('49. [rec-5] falha no segundo backup (na importação)', () => {
  const f = { bak: false, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load();
  assert.strictEqual(baks(io).length, 1); f.bak = true;
  const imp = st.importText(arquivoNovo(), r.S, 'import');
  assert.deepStrictEqual([imp.ok, imp.code], [false, 'backup-failed']);
  assert.strictEqual(io.m['constancia-v3'], ORIG); assert(baks(io).some(k => io.m[k] === ORIG), 'o primeiro backup continua lá');
  assert.strictEqual(st.recovery.raw, ORIG); assert.strictEqual(st.locked, true);
});

t('50. [rec-6] importação concluída: conteúdo original comprovadamente preservado', () => {
  const f = { bak: false, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load();
  const imp = st.importText(arquivoNovo(), r.S, 'Dados importados de arquivo'); assert(imp.ok);
  const prova = baks(io).filter(k => io.m[k] === ORIG);
  assert(prova.length >= 1, 'backup idêntico ao original'); assert.throws(() => JSON.parse(io.m[prova[0]]).acts.map(x => x), 'o backup guarda o dado inválido como estava (não foi "consertado")');
  assert(!Object.values(io.m).some(v => typeof v === 'string' && v.includes('ORIGINAL-INVALIDO') && v !== ORIG), 'sem cópias adulteradas');
  assert.strictEqual(imp.state.log[0].m, 'Dados importados de arquivo');
  const imp2 = st.importText(arquivoNovo(), imp.state, 'outra'); assert(imp2.ok);        // importação normal seguinte
  assert(baks(io).length <= 3 && baks(io).some(k => io.m[k] === ORIG), 'o original segue preservado após nova importação');
  assert(baks(io).some(k => io.m[k] === C.toJSON(imp.state)), 'e a importação normal guarda o estado atual (não vazio)');
});

t('51. [rec-7] falha na gravação final: dados anteriores preservados e recuperação mantida', () => {
  const f = { bak: false, main: false }, io = recIO(f), st = C.makeStore(io), r = st.load(); f.main = true;
  const imp = st.importText(arquivoNovo(), r.S, 'import');
  assert.deepStrictEqual([imp.ok, imp.code], [false, 'write-failed']);
  assert.strictEqual(io.m['constancia-v3'], ORIG, 'dados anteriores intactos'); assert(baks(io).some(k => io.m[k] === ORIG), 'backup do original existe');
  assert.strictEqual(st.recovery.raw, ORIG, 'referência não foi limpa'); assert.strictEqual(st.locked, true);
  f.main = false; assert(st.importText(arquivoNovo(), r.S, 'import').ok, 'nova tentativa funciona');
});

t('52. [rec] integridade do backup: cópia truncada cancela a importação; original alterado por outra aba também é guardado', () => {
  const m = { 'constancia-v3': ORIG }, io = { get: k => (k in m ? m[k] : null), put: (k, v) => { m[k] = (m.__trunc && k.startsWith('constancia-bak-')) ? v.slice(0, 7) : v; return true; }, remove: k => { delete m[k]; }, keys: () => Object.keys(m) };
  const st = C.makeStore(io), r = st.load(); m.__trunc = true;
  const imp = st.importText(arquivoNovo(), r.S, 'x'); assert.deepStrictEqual([imp.ok, imp.code], [false, 'backup-failed']); assert.strictEqual(m['constancia-v3'], ORIG);
  m.__trunc = false; const OUTRO = '{"v":3,"acts":[1],"outra-aba":true}'; m['constancia-v3'] = OUTRO;
  assert(st.importText(arquivoNovo(), r.S, 'x').ok);
  const guardados = Object.keys(m).filter(k => k.startsWith('constancia-bak-')).map(k => m[k]);
  assert(guardados.includes(ORIG) && guardados.includes(OUTRO), 'tanto o original da carga quanto a versão alterada depois foram guardados');
});

t('53. [rec] dados antigos (chaves v1/v2) nunca são tocados pela importação', () => {
  const f = { bak: true, main: false }, io = memIO({ failPut: k => f.bak && k.startsWith('constancia-bak-') }), VELHO = '{"v":2,"acts":"lixo"}';
  io.m['constancia-v2'] = VELHO; const st = C.makeStore(io), r = st.load();
  assert.strictEqual(r.code, 'backup-failed'); assert.strictEqual(io.m['constancia-v2'], VELHO); f.bak = false;
  assert(st.importText(arquivoNovo(), r.S, 'x').ok); assert.strictEqual(io.m['constancia-v2'], VELHO);
});

t('54. [limites] operações rejeitam, com o nome do campo, o que a validação rejeitaria — sem alterar nada', () => {
  const S = mk(), g = C.addMonthGoal(S, { title: 'g', target: 10, unit: 'u' }, D(0)), r2 = C.addMonthGoal(S, { title: 'r', target: 5, inv: true }, D(0));
  const tk = C.addAct(S, { title: 'tarefa', kind: 'task' }, D(0)); C.changeTarget(S, g.id, 11, 'primeira', D(0));
  const casos = [
    ['Alvo', () => C.addMonthGoal(S, { title: 'x', target: 1e12 + 1 }, D(0))], ['Alvo', () => C.addMonthGoal(S, { title: 'x', target: '1e400' }, D(0))],
    ['Alvo', () => C.addMonthGoal(S, { title: 'x', target: -1, inv: true, base: 1 }, D(0))], ['Alvo', () => C.addMonthGoal(S, { title: 'x', target: '  ' }, D(0))],
    ['Valor inicial', () => C.addMonthGoal(S, { title: 'x', target: 0, inv: true, base: 1e12 + 1 }, D(0))], ['Valor inicial', () => C.addMonthGoal(S, { title: 'x', target: 0, inv: true, base: -5 }, D(0))],
    ['Valor inicial', () => C.setBase(S, r2.id, 1e12 + 1, D(0))], ['Valor inicial', () => C.setBase(S, r2.id, 0, D(0))],
    ['Título da meta', () => C.addMonthGoal(S, { title: 'a'.repeat(201), target: 1 }, D(0))], ['Unidade', () => C.addMonthGoal(S, { title: 'x', target: 1, unit: 'u'.repeat(21) }, D(0))],
    ['Valor da medição', () => C.recordMeasure(S, g.id, 1e12 + 1, D(0), '')], ['Valor da medição', () => C.recordMeasure(S, g.id, -1e12 - 1, D(0), '')],
    ['Valor da medição', () => C.recordMeasure(S, g.id, 'abc', D(0), '')], ['Observação', () => C.recordMeasure(S, g.id, 1, D(0), 'n'.repeat(301))],
    ['Novo alvo', () => C.changeTarget(S, g.id, 1e12 + 1, 'r', D(0))], ['Novo alvo', () => C.changeTarget(S, g.id, -1, 'r', D(0))],
    ['Justificativa', () => C.changeTarget(S, g.id, 20, 'j'.repeat(301), D(0))],
    ['Data da alteração', () => C.changeTarget(S, g.id, 30, 'ok', D(-3))],
    ['Minutos estimados', () => C.addAct(S, { title: 'x', kind: 'habit', min: 1441 }, D(0))], ['Minutos estimados', () => C.addAct(S, { title: 'x', kind: 'habit', min: -1 }, D(0))],
    ['Título', () => C.addAct(S, { title: 't'.repeat(201), kind: 'habit' }, D(0))], ['Setor', () => C.addAct(S, { title: 'x', kind: 'habit', sec: 's'.repeat(61) }, D(0))],
    ['Prioridade', () => C.addAct(S, { title: 'x', kind: 'habit', pri: 7 }, D(0))],
    ['Justificativa', () => C.setStatus(S, tk.id, 'partial', 'n'.repeat(301), D(0))]
  ];
  const antes = C.toJSON(S);
  casos.forEach(([campo, fn]) => { assert.throws(fn, e => e.message.includes(campo), 'mensagem deve citar o campo ' + campo); assert.strictEqual(C.toJSON(S), antes, 'nada mudou: ' + campo); });
  const L = mk(), lg = C.addMonthGoal(L, { title: 't'.repeat(200), target: 1e12, unit: 'u'.repeat(20), sec: 's'.repeat(60) }, D(0));
  C.recordMeasure(L, lg.id, 1e12, D(0), 'n'.repeat(300)); C.recordMeasure(L, lg.id, -1e12, D(1), ''); C.changeTarget(L, lg.id, 5, 'j'.repeat(300), D(1));
  const rg = C.addMonthGoal(L, { title: 'r', target: 0, inv: true, base: 1e12 }, D(0)); const a = C.addAct(L, { title: 'a'.repeat(200), kind: 'task', min: 1440, pri: 2, sec: 's'.repeat(60) }, D(0));
  assert(C.setStatus(L, a.id, 'partial', 'n'.repeat(300), D(0))); assert(rg.base.value === 1e12);
  assert(C.validate(L).ok, 'os valores nos limites exatos são aceitos e persistíveis: ' + C.validate(L).errors.join('; '));
});

t('55. [limites] nenhuma operação aceita gera estado que a validação rejeite (fuzz com valores extremos)', () => {
  let aceitas = 0, rejeitadas = 0;
  const pool = [0, 1, -1, 5, 1.5, 100, 1e12, 1e12 + 1, -1e12, -1e12 - 1, 1e13, '', ' ', 'abc', '1e400', '7', NaN, Infinity, null, undefined, true];
  const txt = [0, 1, 20, 21, 60, 61, 200, 201, 300, 301];
  for (let seed = 1; seed <= 40; seed++) {
    let x = seed * 40503 % 4294967296; const rnd = n => { x = (x * 1664525 + 1013904223) % 4294967296; return Math.floor(x / 4294967296 * n); };
    const pick = () => pool[rnd(pool.length)], len = () => 'x'.repeat(txt[rnd(txt.length)]), S = mk();
    for (let step = 0; step < 100; step++) {
      const g = S.goals.length ? S.goals[rnd(S.goals.length)] : null, a = S.acts.length ? S.acts[rnd(S.acts.length)] : null, op = rnd(7);
      try {
        if (op === 0) C.addAct(S, { title: len() || 'a', kind: rnd(2) ? 'task' : 'habit', min: pick(), pri: rnd(5), sec: len() }, D(0));
        else if (op === 1) C.addMonthGoal(S, { title: len() || 'g', target: pick(), inv: !!rnd(2), base: pick(), unit: len(), sec: len() }, D(0));
        else if (op === 2 && g) C.recordMeasure(S, g.id, pick(), C.add(D(0), rnd(6)), len());
        else if (op === 3 && g) C.changeTarget(S, g.id, pick(), len() || 'r', C.add(D(0), rnd(6)));
        else if (op === 4 && g) C.setBase(S, g.id, pick(), D(0));
        else if (op === 5 && a) C.setStatus(S, a.id, ['done', 'partial', 'cancelled'][rnd(3)], len(), D(0));
        else continue;
        aceitas++;
      } catch (e) { rejeitadas++; assert(typeof e.message === 'string' && e.message.length > 3); }
      const v = C.validate(S); assert(v.ok, `semente ${seed}, passo ${step}, op ${op}: ${v.errors.join(' | ')}`);
    }
  }
  assert(aceitas > 300 && rejeitadas > 300, `ambos os caminhos exercitados (aceitas ${aceitas}, rejeitadas ${rejeitadas})`);
});

console.log(`\n${ok} aprovados, ${fail} reprovados`);
process.exit(fail ? 1 : 0);
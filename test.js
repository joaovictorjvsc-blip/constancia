var fs=require('fs'),n=0,f=0;
function ext(p){var s=fs.readFileSync(p,'utf8'),a=s.indexOf('/* CORE:BEGIN'),b=s.indexOf('/* CORE:END */');var m={exports:{}};new Function('module',s.slice(a,b))(m);return m.exports}
var N=ext('index.html'),O=ext('orig.html'),Y=N.Strat;
function T(name,fn){try{fn();console.log('PASS',name);n++}catch(e){console.log('FAIL',name,'-',e.message);f++}}
function eq(a,b,m){if(JSON.stringify(a)!==JSON.stringify(b))throw new Error((m||'')+' esperado '+JSON.stringify(b)+' obtido '+JSON.stringify(a))}
function thr(fn,re){try{fn()}catch(e){if(!re||re.test(e.message))return;throw new Error('msg: '+e.message)}throw new Error('deveria falhar')}
function io(){var m={};return{m:m,get:function(k){return k in m?m[k]:null},put:function(k,v){m[k]=v;return true},remove:function(k){delete m[k]},keys:function(){return Object.keys(m)}}}
var TD='2026-12-11';
function scen(C){var S=C.create(),a=C.addAct(S,{title:'Treinar',kind:'habit',min:30},'2026-12-01'),t=C.addAct(S,{title:'Pagar',kind:'task',min:10},'2026-12-05');
 C.setStatus(S,a.id,'done','','2026-12-05');C.setStatus(S,t.id,'postponed','x','2026-12-05','2026-12-08');C.setStatus(S,a.id,'partial','','2026-12-06');
 var g=C.addMonthGoal(S,{title:'Reserva',target:100,unit:'R$'},'2026-12-02');C.recordMeasure(S,g.id,40,'2026-12-03','');C.changeTarget(S,g.id,200,'revisão','2026-12-04');
 return S}
var A=scen(O),B=scen(N);
function strip(S){var c=JSON.parse(JSON.stringify(S)),oc={};Object.keys(c.occ).forEach(function(k){var p=k.split('|');oc[c.acts.findIndex(function(x){return x.id===p[0]})+'|'+p[1]]=c.occ[k]});c.occ=oc;delete c.strat;c.log.forEach(function(l){delete l.t});['acts','events','meas','goals'].forEach(function(k){c[k].forEach(function(x){delete x.id;delete x.goal;delete x.act;delete x.at;delete x.ts})});return c}
T('regressão: mesmas operações do Entrega 1 geram os mesmos dados (exceto strat)',function(){eq(strip(B),strip(A));eq(Object.keys(B.strat),['objs','qs','links','hist'])});
T('regressão: métricas idênticas (day, win, streak, capacity, progress)',function(){
 eq(N.day(B,'2026-12-06'),O.day(A,'2026-12-06'));eq(N.compare(B,'2026-12-11',7).rc,O.compare(A,'2026-12-11',7).rc);eq(N.streak(B,TD),O.streak(A,TD));eq(N.weekCapacity(B,'2026-12-07'),O.weekCapacity(A,'2026-12-07'));eq(N.progress(B.goals[0]),O.progress(A.goals[0]))});
T('compatibilidade: export v3 da versão anterior (sem strat) migra e valida sem alteração',function(){
 var raw=JSON.parse(JSON.stringify(A));var r=N.fromJSON(JSON.stringify(raw));if(!r.ok)throw new Error(r.errors.join());eq(r.state,raw,'dados idênticos');eq(r.warnings,[])});
T('compatibilidade: v2 e v1 migram com a versão nova',function(){
 var v2={v:2,acts:[{id:'a1',title:'x',kind:'habit',pri:0,sec:'',min:15,start:'2026-12-01',arch:null,freq:[{from:'2026-12-01',days:[0,1,2,3,4,5,6]}]}],occ:{'a1|2026-12-02':{st:'done',note:''}},goals:[],log:[],cfg:{th:70,cap:480}};
 var r=N.migrate(v2);if(!r.ok)throw new Error(r.errors.join());eq(r.state.v,3);eq(r.state.occ['a1|2026-12-02'].st,'done');
 var v1={tasks:[{id:'t1',title:'a',kind:'task',date:'2026-12-01',pri:0}],goals:[]};r=N.migrate(v1);if(!r.ok)throw new Error(r.errors.join())});
var S=B,o,q,o2;
T('objetivo anual quantitativo e qualitativo; trimestrais múltiplos',function(){
 o=Y.addObj(S,{sec:'Metas',title:'Reserva 2027',target:'5000',unit:'R$',base:'0',start:'2027-01-01',end:'2027-12-31'},TD);o2=Y.addObj(S,{sec:'Saúde',title:'Cuidar do corpo',start:'2027-01-01',end:'2027-12-31'},TD);
 q=Y.addQ(S,{obj:o.id,title:'T1',expected:'1500',due:'2027-03-31'},TD);Y.addQ(S,{obj:o.id,title:'T2',expected:'3000',due:'2027-06-30'},TD);eq(N.validate(S).ok,true)});
T('vínculos meta→trimestral, atividade→meta, atividade→objetivo; sem duplicidade',function(){
 var g=S.goals[0],a0=S.acts[0],a1=S.acts[1];Y.link(S,'goal',g.id,'q',q.id,TD);Y.link(S,'act',a0.id,'goal',g.id,TD);Y.link(S,'act',a0.id,'obj',o.id,TD);Y.link(S,'goal',g.id,'q',S.strat.qs[1].id,TD);
 thr(function(){Y.link(S,'act',a0.id,'obj',o.id,TD)},/já existe/);var sm=Y.summary(S,o.id,'2027-01-05');eq(sm.exec.acts,1);eq(sm.prog.goals,1);eq(N.validate(S).ok,true)});
T('situação, suspensão, cancelamento e histórico',function(){
 Y.setSt(S,'obj',o.id,'andamento','',TD);Y.setSt(S,'obj',o.id,'suspenso','sem verba',TD);Y.setSt(S,'obj',o.id,'andamento','retomado',TD);Y.change(S,'obj',o.id,'target','6000','revisão',TD);
 var h=S.strat.hist.filter(function(x){return x.ref===o.id});if(h.length<5)throw new Error('histórico curto '+h.length);eq(N.validate(S).ok,true)});
var persist;
T('persistência: Store grava e recarrega idêntico; estrutura sobrevive',function(){
 var i=io(),st=N.makeStore(i);var r=st.commit(S);if(!r.ok)throw new Error(JSON.stringify(r.error));persist=i;
 var st2=N.makeStore(i),l=st2.load();eq(l.S,S);eq(l.msg,'')});
T('export/import: importText atômico preserva estrutura e histórico',function(){
 var i=io(),st=N.makeStore(i);st.load();var res=st.importText(JSON.stringify(S,null,1),N.create(),'Dados importados');if(!res.ok)throw new Error(res.error);
 eq(res.state.strat,S.strat);eq(res.state.acts,S.acts);eq(res.state.occ,S.occ)});
T('integridade: referência quebrada é rejeitada na gravação e preserva o dado anterior',function(){
 var c=JSON.parse(JSON.stringify(S));c.strat.qs[0].obj='fantasma';var i=io(),st=N.makeStore(i);st.commit(S);var before=i.get('constancia-v3');var r=st.commit(c);
 eq(r.ok,false);eq(i.get('constancia-v3'),before);var c2=JSON.parse(JSON.stringify(S));c2.strat.links[0].tid='nada';eq(N.validate(c2).ok,false)});
T('cancelar/arquivar objetivo preserva trimestrais, vínculos, metas e atividades',function(){
 var cnt=[S.strat.qs.length,S.strat.links.length,S.acts.length,S.goals.length,S.occ&&Object.keys(S.occ).length];Y.setSt(S,'obj',o.id,'cancelado','mudou',TD);Y.archive(S,'obj',o.id,TD);
 eq([S.strat.qs.length,S.strat.links.length,S.acts.length,S.goals.length,Object.keys(S.occ).length],cnt);eq(Y.unlinked(S).goals.length,S.goals.length);eq(N.validate(S).ok,true)});
T('objetivo sem metas/atividades e qualitativo: sem erro e sem resultado zero',function(){var sm=Y.summary(S,o2.id,TD);eq(sm.result,null);eq(sm.prog.goals,0);eq(S.strat.objs[1].actual,null)});
T('resultado só por medição; ausência não vira 0',function(){var o3=Y.addObj(S,{sec:'a',title:'n',target:10,start:'2027-01-01',end:'2027-12-31'},TD);eq(o3.actual,null);Y.setResult(S,o3.id,4,TD,'');eq(o3.actual,4);eq(N.validate(S).ok,true)});
T('validação rejeita estado v3 com strat malformado',function(){var c=JSON.parse(JSON.stringify(S));c.strat={objs:{}};eq(N.validate(c).ok,false)});
var jd;try{jd=require('jsdom')}catch(e){}
console.log(n+' aprovados, '+f+' falharam; jsdom '+(jd?'disponível':'indisponível (UI não executada)'));

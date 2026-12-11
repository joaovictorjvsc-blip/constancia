var fs=require('fs'),n=0,f=0;
function ext(p){var s=fs.readFileSync(p,'utf8'),a=s.indexOf('/* CORE:BEGIN'),b=s.indexOf('/* CORE:END */');var m={exports:{}};new Function('module',s.slice(a,b))(m);return m.exports}
var N=ext('index.html'),P=ext('v21_before.html'),Y=N.Strat;
function T(name,fn){try{fn();console.log('PASS',name);n++}catch(e){console.log('FAIL',name,'-',e.message);f++}}
function eq(a,b,m){if(JSON.stringify(a)!==JSON.stringify(b))throw new Error((m||'')+' esperado '+JSON.stringify(b)+' obtido '+JSON.stringify(a))}
function io(){var m={};return{get:function(k){return k in m?m[k]:null},put:function(k,v){m[k]=v;return true},remove:function(k){delete m[k]},keys:function(){return Object.keys(m)}}}
function day(i){return N.add('2027-01-01',i-1)}
/* Cenário: hábito diário desde 01/01/2027; feito 1–12, parcial 13, descanso 14, pendente 15 */
function build(){var S=N.create(),a=N.addAct(S,{title:'Poupar',kind:'habit',min:10},'2027-01-01'),b=N.addAct(S,{title:'Estudar',kind:'habit',min:10},'2027-01-01'),loose=N.addAct(S,{title:'Solta',kind:'habit',min:5},'2027-01-01');
 for(var i=1;i<=12;i++)N.setStatus(S,a.id,'done','',day(i));N.setStatus(S,a.id,'partial','',day(13));N.setStatus(S,a.id,'rest','',day(14));
 var g=N.addMonthGoal(S,{title:'Reserva',target:100,unit:'R$'},'2027-01-02'),g2=N.addMonthGoal(S,{title:'Sem medir',target:5},'2027-01-02'),gl=N.addMonthGoal(S,{title:'Avulsa',target:5},'2027-01-02');
 N.recordMeasure(S,g.id,100,'2027-01-10','');
 var o=Y.addObj(S,{sec:'Metas',title:'Reserva 2027',target:1000,base:0,unit:'R$',start:'2027-01-01',end:'2027-12-31'},'2027-01-01');
 var oq=Y.addObj(S,{sec:'Saúde',title:'Ser constante',start:'2027-01-01',end:'2027-12-31'},'2027-01-01');
 var oe=Y.addObj(S,{sec:'Balanço',title:'Vazio',target:10,start:'2027-01-01',end:'2027-12-31'},'2027-01-01');
 var q1=Y.addQ(S,{obj:o.id,title:'T1',expected:'x',due:'2027-03-31'},'2027-01-01'),q2=Y.addQ(S,{obj:o.id,title:'T2',expected:'y',due:'2027-06-30'},'2027-01-01');
 Y.link(S,'goal',g.id,'q',q1.id,'2027-01-01');Y.link(S,'goal',g2.id,'q',q1.id,'2027-01-01');Y.link(S,'goal',g.id,'q',q2.id,'2027-01-01');
 Y.link(S,'act',a.id,'goal',g.id,'2027-01-01');Y.link(S,'act',a.id,'obj',o.id,'2027-01-01');Y.link(S,'act',b.id,'goal',g2.id,'2027-01-01');
 return{S:S,a:a,b:b,loose:loose,g:g,g2:g2,gl:gl,o:o,oq:oq,oe:oe,q1:q1,q2:q2}}
var X=build(),TD='2027-01-15',I=Y.indicators(X.S,TD);function oi(id){return I.objs.filter(function(x){return x.id===id})[0]}

function clone(o){return JSON.parse(JSON.stringify(o))}
T('quantitativo: execução 12 de 29 (atividade em 2 caminhos conta 1 vez; parcial não conta; descanso sai) = 41%',function(){
 var e=oi(X.o.id).exec;eq([e.a,e.b,e.partial,e.acts,e.v],[12,29,1,2,41])});
T('sem duplicidade: meta em 2 trimestrais conta 1 vez e confere com contagem independente',function(){
 var T2='2027-04-10',I2=Y.indicators(X.S,T2),e=I2.objs.filter(function(x){return x.id===X.o.id})[0],p=0,d=0,g=e.prog.goals;
 [X.a,X.b].forEach(function(a){for(var i=0;i<100;i++){var dt=N.add('2027-01-01',i);if(dt>T2)break;if(!N.eligible(X.S,a,dt))continue;var s=N.status(X.S,a,dt);if(s==='cancelled'||s==='rest'||s==='postponed')continue;p++;if(s==='done')d++}});
 eq([e.exec.b,e.exec.a],[p,d]);eq([g.goals,g.hit,g.measured,g.unmeasured],[2,1,1,1])});
T('trimestres: janelas disjuntas, q2 futuro sem dados (null, não zero)',function(){
 var o=oi(X.o.id),q1=o.qs[0],q2=o.qs[1];eq([q1.win.start,q1.win.end],['2027-01-01','2027-03-31']);eq(q2.win.start,'2027-04-01');
 eq([q1.exec.a,q1.exec.b,q1.exec.v],[12,29,41]);eq([q2.exec.b,q2.exec.v],[0,null]);eq([q2.prog.hit,q2.prog.measured],[1,1])});
T('progresso do objetivo: marcos e metas, sem somar percentuais',function(){var p=oi(X.o.id).prog;eq([p.qs,p.done,p.rate.v],[2,0,0]);eq(p.goals.rate.v,100)});
T('resultado separado: sem medição ≠ zero; execução sem resultado gera alerta',function(){var o=oi(X.o.id);eq(o.result,{kind:'sem_medicao',v:null,n:0});eq(o.flags,['execucao_sem_resultado'])});
T('resultado medido: 250 de 1000 a partir de 0 = 25%',function(){var S=clone(X.S);Y.setResult(S,X.o.id,250,'2027-01-12','');var o=Y.indicators(S,TD).objs.filter(function(x){return x.id===X.o.id})[0];eq([o.result.v,o.result.n,o.result.last],[25,1,'2027-01-12']);eq(o.flags,[])});
T('resultado de redução (base 100 → alvo 40, atual 70) = 50%',function(){var S=N.create();var o=Y.addObj(S,{sec:'a',title:'r',target:40,base:100,start:'2027-01-01',end:'2027-12-31'},'2027-01-01');Y.setResult(S,o.id,70,'2027-02-01','');eq(Y.indicators(S,TD).objs[0].result.v,50)});
T('qualitativo: sem resultado numérico e sem alertas',function(){var o=oi(X.oq.id);eq(o.result,{kind:'qualitativo',v:null});eq(o.flags,[]);eq(o.exec.v,null)});
T('objetivo sem metas/atividades/trimestrais: sem erro, vínculos ausentes sinalizados',function(){var o=oi(X.oe.id);eq([o.linked,o.exec.b,o.exec.v,o.prog.rate.v],[false,0,null,null]);eq(I.unassoc.objsNoLinks.indexOf(X.oe.id)>=0,true)});
T('registros sem associação estratégica identificados (e não tratados como erro)',function(){eq(I.unassoc.goals,[X.gl.id]);eq(I.unassoc.acts,[X.loose.id]);eq(N.validate(X.S).ok,true)});
T('dados insuficientes: com 3 ocorrências a taxa é null (low), nunca zero ou percentual enganoso',function(){var e=Y.indicators(X.S,'2027-01-03').objs.filter(function(x){return x.id===X.o.id})[0].exec;eq([e.v,e.low,e.b>0],[null,true,true])});
T('cancelado: janela congelada na data, fora da carteira ativa, dados preservados',function(){
 var S=clone(X.S);Y.setSt(S,'obj',X.o.id,'cancelado','mudou','2027-01-10');var r=Y.indicators(S,TD),o=r.objs.filter(function(x){return x.id===X.o.id})[0];
 eq([o.inactive,o.win.end,o.win.frozen,o.exec.a,o.exec.b],[true,'2027-01-10','2027-01-10',10,20]);eq(r.portfolio.byStatus.cancelado,1);eq(r.portfolio.activeObjs,2);eq(S.strat.qs.length,2);eq(N.validate(S).ok,true)});
T('arquivado: inativo e contado à parte',function(){var S=clone(X.S);Y.archive(S,'obj',X.oe.id,'2027-01-05');var r=Y.indicators(S,TD);eq(r.portfolio.byStatus.arquivado,1);eq(r.objs.filter(function(x){return x.id===X.oe.id})[0].inactive,true)});
T('concluído: janela encerrada; alertas de coerência (sem medição / resultado abaixo de 100%)',function(){
 var S=clone(X.S);Y.setSt(S,'obj',X.oe.id,'andamento','','2027-01-05');Y.setSt(S,'obj',X.oe.id,'concluido','feito','2027-01-08');
 var o=Y.indicators(S,TD).objs.filter(function(x){return x.id===X.oe.id})[0];eq([o.win.end,o.flags],['2027-01-08',['concluido_sem_medicao']]);
 Y.setResult(S,X.oe.id,4,'2027-01-08','');o=Y.indicators(S,TD).objs.filter(function(x){return x.id===X.oe.id})[0];eq([o.result.v,o.flags],[40,['concluido_resultado_abaixo','resultado_sem_execucao']])});
T('indicadores são somente leitura: não alteram o estado',function(){var a=JSON.stringify(X.S);Y.indicators(X.S,TD);Y.indicators(X.S,'2028-02-01');eq(JSON.stringify(X.S),a)});
T('persistência e backup: gravar, recarregar, exportar/importar mantêm os mesmos indicadores',function(){
 var i=io(),st=N.makeStore(i);if(!st.commit(X.S).ok)throw new Error('commit');var l=N.makeStore(i).load();eq(Y.indicators(l.S,TD),I);
 var st2=N.makeStore(io());st2.load();var r=st2.importText(JSON.stringify(X.S,null,1),N.create(),'x');if(!r.ok)throw new Error(r.error);eq(Y.indicators(r.state,TD),I)});
T('compatibilidade: backup da Entrega 2.0 e dados sem strat abrem e geram indicadores sem erro',function(){
 var old=clone(X.S);var r=N.fromJSON(JSON.stringify(old));eq(r.ok,true);eq(r.state,old);
 var legacy=N.migrate({v:2,acts:[],occ:{},goals:[],log:[],cfg:{th:70,cap:480}}).state;var z=Y.indicators(legacy,TD);eq([z.objs.length,z.portfolio.activeObjs],[0,0])});
T('regressão 2.0→2.1: resumo, vínculos e validação inalterados; formato de dados idêntico',function(){
 eq(P.Strat.summary(X.S,X.o.id,TD),Y.summary(X.S,X.o.id,TD));eq(P.Strat.unlinked(X.S),Y.unlinked(X.S));eq(P.validate(X.S).ok,true);eq(N.V,P.V);
 var a=P.create(),b=N.create();eq(a,b)});
console.log('\n'+n+' aprovados, '+f+' falharam');process.exit(f?1:0)

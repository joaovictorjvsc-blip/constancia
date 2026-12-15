// Testes da ordem de serviço 15/12/2026: A1 concorrência na importação, A2 validação S.gov, A3 regressão de backups.
// Dados fictícios, armazenamento isolado (io falso). Uso: node auditoria-a1a2a3-test.js
var fs=require('fs'),n=0,f=0;
function ext(p){var s=fs.readFileSync(p,'utf8'),a=s.indexOf('/* CORE:BEGIN'),b=s.indexOf('/* CORE:END */');var m={exports:{}};new Function('module',s.slice(a,b))(m);return m.exports}
var C=ext('index.html');
function T(name,fn){try{fn();console.log('PASS',name);n++}catch(e){console.log('FAIL',name,'-',e.message);f++}}
function eq(a,b,m){if(JSON.stringify(a)!==JSON.stringify(b))throw new Error((m||'')+' esperado '+JSON.stringify(b)+' obtido '+JSON.stringify(a))}
function io(){var m={};return{m:m,get:function(k){return k in m?m[k]:null},put:function(k,v){m[k]=v;return true},remove:function(k){delete m[k]},keys:function(){return Object.keys(m)}}}
function baks(x){return x.keys().filter(function(k){return k.indexOf('constancia-bak-')===0})}
function stateWith(title){var S=C.create();C.addAct(S,{title:title,kind:'task',min:10},'2026-12-01');return S}

/* ---------- A1 ---------- */
T('A1-1 importação sem concorrência substitui e preserva backup anterior',function(){
 var x=io(),st=C.makeStore(x),S=stateWith('original');
 eq(st.commit(S).ok,true);var raw=x.get('constancia-v3');
 var imp=stateWith('importado');
 var r=st.importText(C.toJSON(imp),S,'importado',raw);
 eq(r.ok,true);eq(JSON.parse(x.get('constancia-v3')).acts[0].title,'importado');
 eq(baks(x).length,1);eq(x.get(baks(x)[0]),raw,'backup = estado anterior')});
T('A1-2 concorrência antes da importação interrompe e preserva o mais recente',function(){
 var x=io(),aba1=C.makeStore(x),aba2=C.makeStore(x),S=stateWith('base');
 aba1.commit(S);var rawAntigo=x.get('constancia-v3');
 var S1=aba1.load().S;C.addAct(S1,{title:'novo da aba 1',kind:'task',min:5},'2026-12-02');aba1.commit(S1);
 var rawNovo=x.get('constancia-v3'),nb=baks(x).length;
 var r=aba2.importText(C.toJSON(stateWith('arquivo antigo')),S,'importado',rawAntigo);
 eq(r.ok,false);eq(r.code,'concurrent');
 eq(x.get('constancia-v3'),rawNovo,'dados mais recentes preservados');
 eq(baks(x).length,nb,'nenhum backup criado pela importação interrompida')});
T('A1-3 concorrência após preparar a importação é detectada na gravação',function(){
 var x=io(),aba1=C.makeStore(x),aba2=C.makeStore(x),S=stateWith('base');
 aba1.commit(S);var rawTela=x.get('constancia-v3');
 var arquivo=C.toJSON(stateWith('preparado')); // arquivo selecionado/validado na aba 2
 eq(C.fromJSON(arquivo).ok,true);
 var S1=aba1.load().S;C.addAct(S1,{title:'mudou depois',kind:'task',min:5},'2026-12-02');aba1.commit(S1);
 var r=aba2.importText(arquivo,S,'importado',rawTela); // confirmação final só agora
 eq(r.ok,false);eq(r.code,'concurrent');
 eq(JSON.parse(x.get('constancia-v3')).acts.length,2,'versão da aba 1 intacta')});
T('A1-4 sem referência (expectedRaw nulo) o fluxo normal continua',function(){
 var x=io(),st=C.makeStore(x),S=stateWith('a');st.commit(S);
 var r=st.importText(C.toJSON(stateWith('b')),S,'importado',null);eq(r.ok,true)});

/* ---------- A2 ---------- */
function govState(decisions){var S=C.create();S.gov={decisions:decisions};return S}
var valida={id:'d1',at:'2026-12-15',text:'Decisão válida',why:'motivo',who:'João',review:'2026-12-30',status:'vigente'};
T('A2-1 decisão válida preservada sem alteração',function(){
 var S=govState([JSON.parse(JSON.stringify(valida))]);C.sanitizeGov(S);eq(S.gov.decisions,[valida])});
T('A2-2 texto vazio descartado',function(){
 var S=govState([{id:'x',at:'2026-12-15',text:'',status:'vigente'}]);C.sanitizeGov(S);eq(S.gov.decisions,[])});
T('A2-3 texto só com espaços descartado',function(){
 var S=govState([{id:'x',at:'2026-12-15',text:'   \t ',status:'vigente'}]);C.sanitizeGov(S);eq(S.gov.decisions,[])});
T('A2-4 status inválido normalizado para vigente (único estado existente)',function(){
 var S=govState([{id:'x',at:'2026-12-15',text:'ok',status:'aprovada-pelo-robô'}]);C.sanitizeGov(S);
 eq(S.gov.decisions[0].status,'vigente')});
T('A2-5 data em formato inválido normalizada (at vazio, review nulo)',function(){
 var S=govState([{id:'x',at:'15/12/2026',text:'ok',review:'amanhã',status:'vigente'}]);C.sanitizeGov(S);
 eq(S.gov.decisions[0].at,'');eq(S.gov.decisions[0].review,null)});
T('A2-6 data inexistente no calendário rejeitada/normalizada',function(){
 var S=govState([{id:'x',at:'2026-02-30',text:'ok',review:'2026-13-01',status:'vigente'}]);C.sanitizeGov(S);
 eq(S.gov.decisions[0].at,'');eq(S.gov.decisions[0].review,null)});
T('A2-7 gov com tipo incorreto saneado',function(){
 var S=C.create();S.gov='lixo';C.sanitizeGov(S);eq(S.gov,{decisions:[]});
 var S2=C.create();S2.gov=[1,2];C.sanitizeGov(S2);eq(S2.gov,{decisions:[]})});
T('A2-8 decisions que não é lista saneado',function(){
 var S=C.create();S.gov={decisions:{a:1}};C.sanitizeGov(S);eq(S.gov,{decisions:[]})});
T('A2-9 elemento que não é objeto descartado',function(){
 var S=govState(['texto',42,null,['x']]);C.sanitizeGov(S);eq(S.gov.decisions,[])});
T('A2-10 válido preservado junto de inválidos',function(){
 var S=govState([{id:'x',text:''},JSON.parse(JSON.stringify(valida)),null,{id:'y',text:'  '}]);C.sanitizeGov(S);
 eq(S.gov.decisions,[valida])});
T('A2-11 importação de conjunto misto saneia e mantém o válido',function(){
 var x=io(),st=C.makeStore(x),S=stateWith('base');st.commit(S);var raw=x.get('constancia-v3');
 var imp=stateWith('importado');
 imp.gov={decisions:[{id:'x',at:'2026-02-30',text:'',status:'zzz'},JSON.parse(JSON.stringify(valida)),'lixo',
  {id:'z',at:'2026-12-15',text:'Outra',status:'qualquer',review:'2026-02-30'}]};
 var r=st.importText(C.toJSON(imp),S,'importado',raw);
 eq(r.ok,true);eq(r.state.gov.decisions.length,2);
 eq(r.state.gov.decisions[0],valida);
 eq(r.state.gov.decisions[1].status,'vigente');eq(r.state.gov.decisions[1].review,null);
 eq(C.validate(r.state).ok,true)});
T('A2-12 estado sem gov não ganha gov (formato preservado)',function(){
 var S=C.create();eq(C.sanitizeGov(S),null);eq('gov' in S,false)});

/* ---------- A3 ---------- */
T('A3 três cargas com mesmo conteúdo inválido geram uma cópia e preservam o backup válido',function(){
 var x=io(),st=C.makeStore(x),S=stateWith('válido');
 st.commit(S);var rawValido=x.get('constancia-v3');
 eq(st.backup('manual',rawValido),true);
 var antes=baks(x).length;eq(antes,1);
 x.put('constancia-v3','{"v":3,"acts":"quebrado"}');
 for(var i=0;i<3;i++){var s2=C.makeStore(x),r=s2.load();eq(r.code,'invalid')}
 var depois=baks(x);
 eq(depois.length,2,'uma cópia do inválido + backup válido (sem 3 redundantes)');
 eq(depois.filter(function(k){return x.get(k)===rawValido}).length,1,'backup válido preservado');
 eq(depois.filter(function(k){return x.get(k)==='{"v":3,"acts":"quebrado"}'}).length,1,'uma única cópia do conteúdo idêntico')});
T('A3 limite de até três cópias respeitado e exportação funcionando',function(){
 var x=io(),st=C.makeStore(x);
 for(var i=0;i<6;i++)st.backup('t'+i,'conteudo-'+i+'-'+Date.now()+'-'+i);
 if(baks(x).length>3)throw new Error('mais de 3 backups: '+baks(x).length);
 var S=stateWith('exportável');S.gov={decisions:[JSON.parse(JSON.stringify(valida))]};
 var r=C.fromJSON(C.toJSON(S));eq(r.ok,true);eq(r.state.gov.decisions,[valida])});

console.log('\n'+n+' aprovados, '+f+' reprovados');
process.exit(f?1:0);

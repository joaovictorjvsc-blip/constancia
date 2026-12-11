var mk=require('./strat-core.js'),n=0,f=0;
function T(name,fn){try{fn();console.log('PASS',name);n++}catch(e){console.log('FAIL',name,'-',e.message);f++}}
function eq(a,b,m){if(JSON.stringify(a)!==JSON.stringify(b))throw new Error((m||'')+' esperado '+JSON.stringify(b)+' obtido '+JSON.stringify(a))}
function thr(fn,re){try{fn()}catch(e){if(!re||re.test(e.message))return;throw new Error('mensagem inesperada: '+e.message)}throw new Error('deveria falhar')}
var k=0,add=function(s,d){var p=s.split('-'),x=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]+d));return x.toISOString().slice(0,10)};
var C={uid:function(){return 'id'+(++k)},log:function(){},isDate:function(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)},
 ftext:function(v,l,m,r){var t=String(v==null?'':v).trim();if(r&&!t)throw new Error(l+': campo obrigatório.');if(t.length>m)throw new Error(l+': longo');return t},
 add:add,find:function(S,id){return S.acts.filter(function(a){return a.id===id})[0]},
 eligible:function(S,a,d){return d>=a.start},status:function(S,a,d){var o=S.occ[a.id+'|'+d];return o?o:'pending'},
 progress:function(g){return g.actual==null?null:Math.round(g.actual/g.target*100)}};
var X=mk(C),TD='2026-12-11';
function base(){return{acts:[{id:'a1',start:'2026-12-01'},{id:'a2',start:'2026-12-01'}],occ:{'a1|2026-12-01':'done','a1|2026-12-02':'done'},
 goals:[{id:'g1',scope:'month',target:10,actual:10},{id:'g2',scope:'month',target:10,actual:null},{id:'w1',scope:'week'}],meas:[],log:[]}}
function errs(S){var e=[];X.validate(S,function(m){e.push(m)});return e}
var S=base(),legacy=JSON.stringify(S);
T('compat: estado sem strat é válido e inalterado',function(){eq(errs(S),[]);eq(JSON.stringify(S),legacy)});
var q1,o1,o2;
T('criar objetivo quantitativo e qualitativo',function(){
 o1=X.addObj(S,{sec:'Metas',title:'Juntar reserva',target:'5000',base:'0',unit:'R$',start:'2027-01-01',end:'2027-12-31'},TD);
 o2=X.addObj(S,{sec:'Saúde',title:'Ser mais ativo',start:'2027-01-01',end:'2027-12-31'},TD);
 eq(o1.qual,false);eq(o2.qual,true);eq(o2.target,null);eq(errs(S),[])});
T('rejeita setor vazio, datas invertidas e título vazio',function(){
 thr(function(){X.addObj(S,{sec:'',title:'x',start:'2027-01-01',end:'2027-02-01'},TD)},/Setor/);
 thr(function(){X.addObj(S,{sec:'a',title:'x',start:'2027-03-01',end:'2027-02-01'},TD)},/final/);
 thr(function(){X.addObj(S,{sec:'a',title:' ',start:'2027-01-01',end:'2027-02-01'},TD)},/Título/)});
T('vários trimestrais por objetivo; prazo fora do período rejeitado',function(){
 q1=X.addQ(S,{obj:o1.id,title:'T1',expected:'1000',due:'2027-03-31'},TD);X.addQ(S,{obj:o1.id,title:'T2',expected:'2500',due:'2027-06-30'},TD);
 eq(S.strat.qs.length,2);thr(function(){X.addQ(S,{obj:o1.id,title:'T',expected:'x',due:'2028-01-01'},TD)},/fora/);
 thr(function(){X.addQ(S,{obj:'nao',title:'T',expected:'x',due:'2027-03-01'},TD)},/inexistente/)});
T('situação: justificativa obrigatória e histórico',function(){
 thr(function(){X.setSt(S,'obj',o1.id,'suspenso','',TD)},/justificativa/);
 X.setSt(S,'obj',o1.id,'andamento','',TD);X.setSt(S,'obj',o1.id,'suspenso','sem verba',TD);X.setSt(S,'obj',o1.id,'andamento','retomado',TD);
 X.setSt(S,'q',q1.id,'concluido','meta batida',TD);eq(X.box(S).hist.filter(function(h){return h.field==='st'}).length,4)});
T('alteração de alvo e prazo gera histórico com valor anterior',function(){
 X.change(S,'obj',o1.id,'target','6000','revisão',TD);X.change(S,'q',q1.id,'due','2027-04-15','atraso',TD);
 var h=X.box(S).hist.filter(function(h){return h.field==='target'||h.field==='due'});eq(h.map(function(x){return x.prev}),[5000,'2027-03-31']);
 thr(function(){X.change(S,'obj',o1.id,'target','7000','',TD)},/Justificativa/);thr(function(){X.change(S,'obj',o2.id,'target','1','x',TD)},/qualitativo/)});
T('resultado: ausência não vira zero; medição define o atual',function(){
 eq(o1.actual,null);eq(X.summary(S,o1.id,TD).result,null);X.setResult(S,o1.id,'1200','2027-02-01','');X.setResult(S,o1.id,'900','2027-01-10','');
 eq(o1.actual,1200,'atual = medição mais recente por data');thr(function(){X.setResult(S,o2.id,1,'2027-01-01','')},/quantitativos/)});
T('vínculos válidos, duplicados e tipos proibidos',function(){
 X.link(S,'goal','g1','q',q1.id,TD);X.link(S,'act','a1','goal','g1',TD);X.link(S,'act','a2','obj',o1.id,TD);
 thr(function(){X.link(S,'goal','g1','q',q1.id,TD)},/já existe/);thr(function(){X.link(S,'goal','g1','obj',o1.id,TD)},/não permitido/);
 thr(function(){X.link(S,'act','zz','obj',o1.id,TD)},/inexistente/);thr(function(){X.link(S,'goal','w1','q',q1.id,TD)},/inexistente/);eq(errs(S),[])});
T('sem contagem duplicada: meta em 2 trimestrais conta uma vez; atividade em 2 caminhos conta uma vez',function(){
 var q2=S.strat.qs[1];X.link(S,'goal','g1','q',q2.id,TD);X.link(S,'act','a1','obj',o1.id,TD);var s=X.summary(S,o1.id,'2027-01-03');
 eq(s.prog.goals,1);eq(s.prog.goalsHit,1);eq(s.exec.acts,2)});
T('execução, progresso e resultado são separados; atividade concluída não vira resultado',function(){
 var s=X.summary(S,o1.id,'2026-12-11'),o=S.strat.objs[0];eq(s.exec.planned,0,'período ainda não começou');
 o.start='2026-12-01';s=X.summary(S,o1.id,'2026-12-03');eq(s.exec.done,2);eq(s.exec.planned,6);eq(s.result.actual,1200);o.start='2027-01-01'});
T('objetivo sem vínculos: resumo zerado e sem erro',function(){var s=X.summary(S,o2.id,TD);eq(s.exec.planned,0);eq(s.prog.goals,0);eq(s.result,null)});
T('identifica metas/atividades sem vínculo sem tratá-las como erro',function(){
 var S2=base();X.addObj(S2,{sec:'a',title:'t',start:'2027-01-01',end:'2027-12-31'},TD);var u=X.unlinked(S2);eq(u.goals,['g1','g2']);eq(u.acts,['a1','a2']);eq(errs(S2),[]);
 u=X.unlinked(S);eq(u.goals,['g2'])});
T('cancelar/arquivar objetivo preserva dados e torna vínculos inativos',function(){
 var cnt=JSON.stringify([S.strat.qs.length,S.strat.links.length,S.acts.length,S.goals.length]);
 X.setSt(S,'obj',o1.id,'cancelado','mudou plano',TD);X.archive(S,'obj',o1.id,TD);
 eq(JSON.stringify([S.strat.qs.length,S.strat.links.length,S.acts.length,S.goals.length]),cnt);eq(X.live(S,'q',q1.id),false);
 thr(function(){X.link(S,'goal','g2','q',q1.id,TD)},/arquivado|cancelado/);eq(X.unlinked(S).goals,['g1','g2']);eq(errs(S),[])});
T('desvincular mantém o registro (off) e permite novo vínculo',function(){
 var o3=X.addObj(S,{sec:'a',title:'n',start:'2027-01-01',end:'2027-12-31'},TD),l=X.link(S,'act','a2','obj',o3.id,TD);
 eq(X.unlink(S,l.id,TD),true);eq(S.strat.links.indexOf(l)>=0,true);X.link(S,'act','a2','obj',o3.id,TD);eq(errs(S),[])});
T('integridade: referências inexistentes e vínculo duplicado detectados',function(){
 var c=JSON.parse(JSON.stringify(S));c.strat.qs[0].obj='fantasma';c.strat.links.push(Object.assign({},c.strat.links[0],{id:'dup'}));
 var e=errs(c);eq(e.some(function(m){return /inexistente/.test(m)}),true);eq(e.some(function(m){return /duplicado/.test(m)}),true);
 c=JSON.parse(JSON.stringify(S));c.strat.hist.push({kind:'obj',ref:'x',at:'2027-01-01'});eq(errs(c).length>0,true)});
T('exportação/importação (JSON) preserva tudo e permanece válido',function(){
 var c=JSON.parse(JSON.stringify(S));eq(c,S);eq(errs(c),[]);eq(c.strat.hist.length,S.strat.hist.length)});
console.log('\n'+n+' aprovados, '+f+' falharam');process.exit(f?1:0);

function makeStrat(C){
var ST=['nao_iniciado','andamento','concluido','suspenso','cancelado'];
function box(S){return S.strat||(S.strat={objs:[],qs:[],links:[],hist:[]})}
function get(S,l,id){return box(S)[l].filter(function(x){return x.id===id})[0]}
function H(S,kind,ref,field,prev,value,reason,at){box(S).hist.push({id:C.uid(),kind:kind,ref:ref,field:field,prev:prev,value:value,reason:reason||'',at:at,ts:Date.now()})}
function num(v,l){if(v===''||v===null||v===undefined||!isFinite(+v))throw new Error(l+': informe um número válido.');return +v}
function dt(v,l){if(!C.isDate(v))throw new Error(l+': data inválida.');return v}
function addObj(S,o,today){
 var b=box(S),t=C.ftext(o.title,'Título',200,true),sec=C.ftext(o.sec,'Setor',60,true);
 var s=dt(o.start,'Data inicial'),e=dt(o.end,'Data final');if(e<s)throw new Error('Data final anterior à inicial.');
 var qual=(o.target===undefined||o.target===null||o.target==='');
 var x={id:C.uid(),sec:sec,title:t,desc:C.ftext(o.desc,'Descrição',500,false),ind:C.ftext(o.ind,'Indicador',120,false),qual:qual,
  unit:C.ftext(o.unit,'Unidade',20,false),base:null,target:null,actual:null,start:s,end:e,st:'nao_iniciado',arch:null};
 if(!qual){x.target=num(o.target,'Alvo');if(o.base!==undefined&&o.base!==null&&o.base!=='')x.base=num(o.base,'Valor inicial')}
 b.objs.push(x);H(S,'obj',x.id,'criado',null,t,'',today);C.log(S,'Criou objetivo anual “'+t+'”');return x}
function addQ(S,o,today){
 var ob=get(S,'objs',o.obj);if(!ob)throw new Error('Objetivo anual inexistente.');
 var d=dt(o.due,'Prazo');if(d<ob.start||d>ob.end)throw new Error('Prazo fora do período do objetivo anual.');
 var q={id:C.uid(),obj:ob.id,title:C.ftext(o.title,'Título',200,true),expected:C.ftext(o.expected,'Resultado esperado',300,true),due:d,st:'nao_iniciado',arch:null};
 box(S).qs.push(q);H(S,'q',q.id,'criado',null,q.title,'',today);C.log(S,'Criou objetivo trimestral “'+q.title+'”');return q}
function setSt(S,kind,id,st,reason,today){
 var x=get(S,kind==='obj'?'objs':'qs',id);if(!x)throw new Error('Registro inexistente.');
 if(ST.indexOf(st)<0)throw new Error('Situação inválida.');if(x.st===st)throw new Error('Já está nessa situação.');
 var why=C.ftext(reason,'Justificativa',300,false);
 if(!why&&(st==='suspenso'||st==='cancelado'||(kind==='q'&&st==='concluido')))throw new Error('Informe a justificativa.');
 H(S,kind,id,'st',x.st,st,why,today);x.st=st;C.log(S,'Situação de “'+x.title+'”: '+st);return x}
function change(S,kind,id,field,value,reason,today){
 var x=get(S,kind==='obj'?'objs':'qs',id),ok=kind==='obj'?['target','end']:['due'];
 if(!x||ok.indexOf(field)<0)throw new Error('Campo não alterável.');
 var why=C.ftext(reason,'Justificativa',300,true),v;
 if(field==='target'){if(x.qual)throw new Error('Objetivo qualitativo não tem alvo.');v=num(value,'Alvo')}
 else{v=dt(value,'Data');var ob=kind==='q'?get(S,'objs',x.obj):x;
  if(field==='end'&&v<x.start)throw new Error('Data final anterior à inicial.');
  if(kind==='q'&&(v<ob.start||v>ob.end))throw new Error('Prazo fora do período do objetivo anual.')}
 if(v===x[field])throw new Error('O valor já é esse.');
 H(S,kind,id,field,x[field],v,why,today);x[field]=v;return x}
function results(S,id){return box(S).hist.filter(function(h){return h.kind==='obj'&&h.ref===id&&h.field==='result'}).sort(function(a,b){return a.at<b.at?-1:a.at>b.at?1:a.ts-b.ts})}
function setResult(S,id,value,date,note){
 var x=get(S,'objs',id);if(!x||x.qual)throw new Error('Só objetivos quantitativos têm resultado medido.');
 var v=num(value,'Resultado');dt(date,'Data');var r=results(S,id),prev=r.length?r[r.length-1].value:null;
 H(S,'obj',id,'result',prev,v,C.ftext(note,'Observação',300,false),date);var all=results(S,id);x.actual=all[all.length-1].value;return x}
function archive(S,kind,id,today){var x=get(S,kind==='obj'?'objs':'qs',id);if(!x||x.arch)return false;x.arch=today;H(S,kind,id,'arch',null,today,'',today);return true}
function live(S,kind,id){var x=get(S,kind==='obj'?'objs':'qs',id);if(!x||x.arch||x.st==='cancelado')return false;return kind==='obj'||live(S,'obj',x.obj)}
var PAIRS={'goal|q':1,'act|goal':1,'act|obj':1};
function exists(S,k,id){return k==='goal'?S.goals.some(function(g){return g.id===id&&g.scope==='month'}):k==='act'?!!C.find(S,id):!!get(S,k==='obj'?'objs':'qs',id)}
function link(S,from,fid,to,tid,today){
 if(!PAIRS[from+'|'+to])throw new Error('Vínculo não permitido.');
 if(!exists(S,from,fid)||!exists(S,to,tid))throw new Error('Registro inexistente.');
 if((to==='q'||to==='obj')&&!live(S,to,tid))throw new Error('Não é possível vincular a objetivo arquivado ou cancelado.');
 var b=box(S);if(b.links.some(function(l){return !l.off&&l.from===from&&l.fid===fid&&l.to===to&&l.tid===tid}))throw new Error('Vínculo já existe.');
 var l={id:C.uid(),from:from,fid:fid,to:to,tid:tid,at:today,off:null};b.links.push(l);return l}
function unlink(S,id,today){var l=get(S,'links',id);if(!l||l.off)return false;l.off=today;return true}
function actives(S){return box(S).links.filter(function(l){return !l.off})}
function summary(S,oid,today){
 var o=get(S,'objs',oid),b=box(S),qs=b.qs.filter(function(q){return q.obj===oid&&!q.arch&&q.st!=='cancelado'}),qi={};qs.forEach(function(q){qi[q.id]=1});
 var gs={},as={};actives(S).forEach(function(l){if(l.from==='goal'&&l.to==='q'&&qi[l.tid])gs[l.fid]=1;if(l.from==='act'&&l.to==='obj'&&l.tid===oid)as[l.fid]=1});
 actives(S).forEach(function(l){if(l.from==='act'&&l.to==='goal'&&gs[l.tid])as[l.fid]=1});
 var p=0,n=0,end=today<o.end?today:o.end;
 Object.keys(as).forEach(function(id){var a=C.find(S,id);if(!a)return;
  for(var d=o.start,i=0;d<=end&&i<800;d=C.add(d,1),i++){if(!C.eligible(S,a,d))continue;var s=C.status(S,a,d);if(s==='cancelled'||s==='rest'||s==='postponed')continue;p++;if(s==='done')n++}});
 var gl=Object.keys(gs).map(function(id){return S.goals.filter(function(g){return g.id===id})[0]}).filter(Boolean),hit=gl.filter(function(g){var v=C.progress(g);return v!==null&&v>=100}).length;
 var res=null;if(!o.qual&&o.actual!==null&&o.target)res={actual:o.actual,target:o.target,base:o.base};
 return{exec:{done:n,planned:p,acts:Object.keys(as).length},prog:{goalsHit:hit,goals:gl.length,qsDone:qs.filter(function(q){return q.st==='concluido'}).length,qs:qs.length},result:res}}
function unlinked(S){
 var a=actives(S).filter(function(l){return l.to==='obj'||l.to==='goal'||live(S,'q',l.tid)}),g={},x={};
 a.forEach(function(l){if(l.from==='goal'&&live(S,'q',l.tid))g[l.fid]=1;if(l.from==='act')x[l.fid]=1});
 return{goals:S.goals.filter(function(y){return y.scope==='month'&&!y.arch&&!g[y.id]}).map(function(y){return y.id}),acts:S.acts.filter(function(y){return !y.arch&&!x[y.id]}).map(function(y){return y.id})}}
function validate(S,bad){
 var b=S.strat;if(b===undefined)return;
 if(!b||typeof b!=='object'||['objs','qs','links','hist'].some(function(k){return !Array.isArray(b[k])}))return bad('estrutura estratégica inválida');
 var ids={};function uniq(x,w){if(!x||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(x.id)||ids[x.id])bad(w+': id inválido ou repetido');else ids[x.id]=1}
 var os={},qs={};
 b.objs.forEach(function(o,i){var w='objetivo '+(i+1);uniq(o,w);if(!o)return;os[o.id]=o;
  if(typeof o.title!=='string'||!o.title.trim()||o.title.length>200)bad(w+': título inválido');
  if(typeof o.sec!=='string'||!o.sec||o.sec.length>60)bad(w+': setor inválido');
  if(ST.indexOf(o.st)<0)bad(w+': situação inválida');
  if(!C.isDate(o.start)||!C.isDate(o.end)||o.end<o.start)bad(w+': datas inválidas');
  if(o.arch!==null&&!C.isDate(o.arch))bad(w+': arquivamento inválido');
  if(o.qual===true){if(o.target!==null||o.base!==null||o.actual!==null)bad(w+': objetivo qualitativo com valores numéricos')}
  else if(o.qual!==false||typeof o.target!=='number'||!isFinite(o.target)||(o.base!==null&&(typeof o.base!=='number'||!isFinite(o.base)))||(o.actual!==null&&(typeof o.actual!=='number'||!isFinite(o.actual))))bad(w+': valores numéricos inválidos')});
 b.qs.forEach(function(q,i){var w='trimestral '+(i+1);uniq(q,w);if(!q)return;qs[q.id]=q;
  if(!os[q.obj])bad(w+': objetivo anual inexistente');
  if(typeof q.title!=='string'||!q.title.trim()||ST.indexOf(q.st)<0||!C.isDate(q.due)||(q.arch!==null&&!C.isDate(q.arch)))bad(w+': dados inválidos')});
 var gid={},aid={};S.goals.forEach(function(g){gid[g.id]=g.scope==='month'});S.acts.forEach(function(a){aid[a.id]=1});
 b.links.forEach(function(l,i){var w='vínculo '+(i+1);uniq(l,w);if(!l)return;
  if(!PAIRS[l.from+'|'+l.to])return bad(w+': tipo não permitido');
  if(!(l.from==='goal'?gid[l.fid]:aid[l.fid]))bad(w+': origem inexistente');
  if(!(l.to==='q'?qs[l.tid]:l.to==='obj'?os[l.tid]:gid[l.tid]))bad(w+': destino inexistente');
  if(!C.isDate(l.at)||(l.off!==null&&!C.isDate(l.off)))bad(w+': datas inválidas')});
 var seen={};b.links.forEach(function(l){if(l&&!l.off){var k=[l.from,l.fid,l.to,l.tid].join('|');if(seen[k])bad('vínculo ativo duplicado');seen[k]=1}});
 b.hist.forEach(function(h,i){if(!h||(h.kind!=='obj'&&h.kind!=='q')||!(h.kind==='obj'?os[h.ref]:qs[h.ref])||!C.isDate(h.at))bad('histórico estratégico '+(i+1)+' inválido')})}
return{ST:ST,box:box,addObj:addObj,addQ:addQ,setSt:setSt,change:change,setResult:setResult,results:results,archive:archive,live:live,link:link,unlink:unlink,summary:summary,unlinked:unlinked,validate:validate}}

module.exports = makeStrat;

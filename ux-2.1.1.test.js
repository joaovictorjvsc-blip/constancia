// node tests/ux-2.1.1.test.js [caminho/index.html]  — sem dependências
const fs=require('fs'),crypto=require('crypto');
const f=process.argv[2]||'index.html',h=fs.readFileSync(f,'utf8');let fail=0;
const ok=(c,m)=>{console.log((c?'OK   ':'FALHA ')+m);if(!c)fail++};
const scripts=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
ok(scripts.length===2,'dois blocos de script');
scripts.forEach((s,i)=>{try{new Function(s);ok(true,'sintaxe do bloco '+(i+1))}catch(e){ok(false,'sintaxe do bloco '+(i+1)+': '+e.message)}});
const core=h.slice(h.indexOf('/* CORE:BEGIN'),h.indexOf('/* CORE:END */')+14);
ok(crypto.createHash('sha256').update(core).digest('hex')===process.env.CORE_SHA||!process.env.CORE_SHA,'Core idêntico ao da entrega anterior (SHA-256)'+(process.env.CORE_SHA?'':' [não verificado: defina CORE_SHA]'));
const Core=new Function('module',core+';return Core')({});
ok(Core.V===3,'Core V=3');ok(/constancia-v3/.test(core)&&/constancia-bak-/.test(core)&&/constancia-v2/.test(core)&&/constancia-v1/.test(core),'chaves v3, v1/v2 e prefixo de backups preservados');
const blk=h.slice(h.indexOf('/*DEMO:BEGIN*/'),h.indexOf('/*DEMO:END*/'));
ok(!/localStorage|constancia-v3|constancia-bak/.test(blk),'bloco da demonstração não referencia armazenamento real');
const D=new Function('Core',blk+';return{buildDemo,memIo,needsOnboarding}')(Core);
const real={'constancia-v3':'{"intocado":1}'};const touched=[];
global.localStorage=new Proxy({},{get(){touched.push(1);throw new Error('acesso')},set(){touched.push(1);throw new Error('acesso')}});
for(const T of['2026-12-11','2026-12-01','2027-01-01','2026-03-31']){
 const S=D.buildDemo(Core,T),v=Core.validate(S);ok(v.ok,'demo válida em '+T+(v.ok?'':' '+v.errors.join('; ')));
 const st=Core.makeStore(D.memIo()),r=st.commit(S);ok(r.ok,'commit em memória em '+T);
 const ind=Core.Strat.indicators(S,T);ok(S.acts.length>=7&&S.goals.length>=4&&S.strat.objs.length===2&&S.strat.qs.length===1&&ind.objs.length===2,'cinco abas com dados em '+T)}
ok(touched.length===0&&real['constancia-v3']==='{"intocado":1}','demo e memória não tocam localStorage nem constancia-v3');
ok(D.needsOnboarding(Core.create())&&!D.needsOnboarding(D.buildDemo(Core,'2026-12-11')),'onboarding só para base vazia');
['hoje','semana','mes','obj','met','ind','bak','arm','inicio'].forEach(k=>ok(h.includes("['"+k+"',"),'manual: seção '+k));
['tabH','tabS','tabO','tabE','tabM'].forEach(t=>ok(h.includes('id="'+t+'"'),'aba '+t));
ok(/data-demo/.test(h)&&/data-exit/.test(h)&&/Sair e usar o meu/.test(h),'entrar/sair da demonstração');
console.log(fail?'\n'+fail+' falha(s)':'\nTodos passaram');process.exit(fail?1:0)

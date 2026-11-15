'use strict';
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright-core');
const file = path.join(__dirname,'..','Penitente_R9_17_Progressao_Encerramento (1).html');
let browser, web, base;
before(async () => {
  web=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});fs.createReadStream(file).pipe(res)});
  await new Promise(resolve=>web.listen(0,'127.0.0.1',resolve));
  base=`http://127.0.0.1:${web.address().port}/`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
});
after(async () => {if(browser)await browser.close();if(web)await new Promise(resolve=>web.close(resolve));});
async function newPage(saved) {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  if(saved)await page.addInitScript(save=>localStorage.setItem('penitente-inferno-eterno-v1',JSON.stringify(save)),saved);
  await page.route('https://cdn.socket.io/**',route=>route.abort());
  await page.goto(base);
  return page;
}
test('tela inicial carrega e uma jornada começa sem erros de execução',async()=>{
  const page=await newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.locator('[data-act="new-start"]').click();
  assert.equal(await page.evaluate(()=>scene),'play');
  assert.equal(await page.evaluate(()=>SAVE.prog.started),true);
  await page.waitForTimeout(350);
  assert.deepEqual(errors,[]);
  await page.close();
});
test('teclas e mouse com a mesma ação mantêm o comando até soltar a última entrada',async()=>{
  const page=await newPage();
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.paused=false;Input.clear()});
  await page.keyboard.down('KeyA');await page.keyboard.down('ArrowLeft');await page.keyboard.up('KeyA');
  assert.equal(await page.evaluate(()=>Input.down.left),true);
  await page.keyboard.up('ArrowLeft');assert.equal(await page.evaluate(()=>Input.down.left),false);
  await page.keyboard.down('KeyJ');
  await page.locator('canvas').first().dispatchEvent('pointerdown',{pointerType:'mouse',button:0,offsetX:100,offsetY:100});
  await page.keyboard.up('KeyJ');assert.equal(await page.evaluate(()=>Input.down.attack),true);
  await page.dispatchEvent('body','pointerup',{pointerType:'mouse',button:0});
  assert.equal(await page.evaluate(()=>Input.down.attack),false);
  await page.close();
});
test('salvamento antigo mantém progresso e configurações ao carregar',async()=>{
  const old={v:2,level:7,coins:83,skills:{sp2:1},gear:{sword:'s1'},owned:['s0','s1'],prog:{started:true,area:2,cpx:123,bossDone:{b_guard:true}},settings:{music:.25}};
  const page=await newPage(old);
  const state=await page.evaluate(()=>({level:SAVE.level,coins:SAVE.coins,skill:SAVE.skills.sp2,gear:SAVE.gear.sword,area:SAVE.prog.area,boss:SAVE.prog.bossDone.b_guard,music:SAVE.settings.music}));
  assert.deepEqual(state,{level:7,coins:83,skill:1,gear:'s1',area:2,boss:true,music:.25});
  await page.close();
});
test('pulo, ataque e esquiva respondem em uma área iniciada',async()=>{
  const page=await newPage();
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.card=null;R.P.inv=10;Input.clear()});
  const startY=await page.evaluate(()=>R.P.y);
  await page.keyboard.down('Space');await page.waitForTimeout(100);await page.keyboard.up('Space');
  assert.ok(await page.evaluate(y=>R.P.y<y,startY),'pulo deve elevar o personagem');
  await page.waitForTimeout(800);
  await page.keyboard.down('KeyJ');await page.waitForTimeout(30);
  assert.equal(await page.evaluate(()=>R.P.act&&R.P.act.k),'quick');
  await page.keyboard.up('KeyJ');await page.waitForTimeout(500);
  await page.keyboard.down('ShiftLeft');await page.waitForTimeout(30);
  assert.equal(await page.evaluate(()=>R.P.act&&R.P.act.k),'dodge');
  await page.keyboard.up('ShiftLeft');await page.close();
});
test('controle simulado continua ativo após entrada por toque',async()=>{
  const page=await newPage();
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.paused=false;Input.clear()});
  await page.dispatchEvent('body','pointerdown',{pointerType:'touch',pointerId:15});
  const result=await page.evaluate(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
    const pad={connected:true,buttons,axes:[.9,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
    Pad.resync();Pad.poll();return {connected:Pad.usable(),right:Input.down.right};
  });
  assert.deepEqual(result,{connected:true,right:true});
  await page.close();
});
test('descrições das armaduras correspondem ao bônus de vida aplicado',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    SAVE.gear.armor='a0';const base=calcStats().maxHp;
    return ['a1','a2'].map(id=>{SAVE.gear.armor=id;return {description:gearById(id).d,bonus:calcStats().maxHp-base}});
  });
  assert.deepEqual(result,[{description:'+18 de vida e 6% de redução de dano.',bonus:18},{description:'+36 de vida e 12% de redução de dano.',bonus:36}]);
  await page.close();
});
test('progresso ilegível é preservado antes de um novo salvamento',async()=>{
  const page=await browser.newPage();
  const raw='{progresso interrompido';
  await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-v1',value),raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
  assert.match(await page.locator('[role="alert"]').innerText(),/cópia foi guardada/);
  await page.evaluate(()=>{SAVE.coins=12;saveGame()});
  const result=await page.evaluate(()=>({saved:JSON.parse(localStorage.getItem(SAVE_KEY)).coins,backups:Object.keys(localStorage).filter(k=>k.startsWith(SAVE_KEY+'-recuperacao-')).map(k=>localStorage.getItem(k))}));
  assert.equal(result.saved,12);assert.deepEqual(result.backups,[raw]);await page.close();
});
test('se a cópia de segurança falhar, o progresso original não é sobrescrito',async()=>{
  const page=await browser.newPage();
  const raw='{progresso interrompido';
  await page.addInitScript(value=>{
    localStorage.setItem('penitente-inferno-eterno-v1',value);
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k.includes('-recuperacao-'))throw new Error('sem espaço');return original.call(this,k,v)};
  },raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
  assert.match(await page.locator('[role="alert"]').innerText(),/salvamento automático foi pausado/);
  await page.evaluate(()=>{SAVE.coins=12;saveGame()});
  assert.equal(await page.evaluate(()=>localStorage.getItem(SAVE_KEY)),raw);await page.close();
});
test('save com JSON válido mas estrutura interna inválida é preservado',async()=>{
  const page=await browser.newPage(),raw=JSON.stringify({level:7,prog:{started:true,bossDone:[]},owned:['s0']});
  await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-v1',value),raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
  assert.match(await page.locator('[role="alert"]').innerText(),/cópia foi guardada/);
  await page.evaluate(()=>{SAVE.coins=12;saveGame()});
  const backups=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith(SAVE_KEY+'-recuperacao-')).map(k=>localStorage.getItem(k)));
  assert.deepEqual(backups,[raw]);await page.close();
});
test('índice inválido de área não impede a capa nem sobrescreve a cópia de recuperação',async()=>{
  const page=await browser.newPage(),raw=JSON.stringify({level:7,prog:{started:true,area:'desconhecida'}}),errors=[];
  await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-v1',value),raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
  assert.match(await page.locator('[role="alert"]').innerText(),/cópia foi guardada/);
  assert.equal(await page.locator('[data-act="new-start"]').count(),1);
  assert.ok(await page.evaluate(value=>Object.keys(localStorage).some(k=>k.startsWith(SAVE_KEY+'-recuperacao-')&&localStorage.getItem(k)===value),raw));
  assert.deepEqual(errors,[]);await page.close();
});
test('slot com progresso interno inválido fica protegido contra carregamento e escrita',async()=>{
  const page=await browser.newPage(),raw=JSON.stringify([{data:{prog:{started:true},owned:'equipamento'},level:9}]);
  await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-slots-v1',value),raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
  await page.locator('[data-act="title-slots"]').click();
  assert.match(await page.locator('[role="alert"]').innerText(),/dados foram preservados/);
  assert.equal(await page.locator('[data-act="slot-load"]').count(),0);
  assert.equal(await page.evaluate(()=>slotsWrite(Array(6).fill(null))),false);
  assert.equal(await page.evaluate(()=>localStorage.getItem(SLOTS_KEY)),raw);await page.close();
});
test('slots ilegíveis não são exibidos como vazios nem sobrescritos',async()=>{
  const page=await browser.newPage();const raw='{slots incompletos';
  await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-slots-v1',value),raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
  await page.locator('[data-act="title-slots"]').click();
  assert.match(await page.locator('[role="alert"]').innerText(),/dados foram preservados/);
  assert.equal(await page.evaluate(()=>slotsWrite(Array(6).fill(null))),false);
  assert.equal(await page.evaluate(()=>localStorage.getItem(SLOTS_KEY)),raw);
  await page.close();
});
test('opções baixam dados originais e cópia ilegível sem alterar o armazenamento',async()=>{
  const page=await browser.newPage({acceptDownloads:true});const raw='{save danificado';
  await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-v1',value),raw);
  await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
  await page.locator('[data-act="opts-title"]').click();
  await page.locator('[data-act="opts-go"][data-id="game"]').click();
  const waiting=page.waitForEvent('download');await page.locator('[data-act="export-save"]').click();const download=await waiting;
  assert.equal(download.suggestedFilename(),'penitente-dados.json');
  const stream=await download.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
  const bundle=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const backup=Object.keys(bundle.dados).find(k=>k.startsWith('penitente-inferno-eterno-v1-recuperacao-'));
  assert.equal(bundle.dados[backup],raw);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),backup),raw);
  await page.close();
});
test('restauração da jornada preserva o save anterior e não altera os slots',async()=>{
  const original={v:2,level:5,coins:71,prog:{started:true,area:1}},imported={v:2,level:9,coins:300,prog:{started:true,area:2}};
  const slots='[{"data":{"prog":{"started":true}},"level":3}]',page=await newPage();
  await page.evaluate(({original,slots})=>{localStorage.setItem(SAVE_KEY,JSON.stringify(original));localStorage.setItem(SLOTS_KEY,slots)}, {original,slots});
  await page.locator('[data-act="opts-title"]').click();await page.locator('[data-act="opts-go"][data-id="game"]').click();
  const chooser=page.waitForEvent('filechooser');await page.locator('[data-act="restore-save"]').click();
  await (await chooser).setFiles({name:'penitente-dados.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({jogo:'Penitente: Inferno Eterno',formato:1,dados:{'penitente-inferno-eterno-v1':JSON.stringify(imported)}}))});
  const reload=page.waitForEvent('load');await page.locator('[data-act="restore-save-confirm"]').click();await reload;
  const result=await page.evaluate(()=>({level:SAVE.level,coins:SAVE.coins,stored:localStorage.getItem(SAVE_KEY),slots:localStorage.getItem(SLOTS_KEY),backups:Object.keys(localStorage).filter(k=>k.startsWith(SAVE_KEY+'-recuperacao-')).map(k=>JSON.parse(localStorage.getItem(k)))}));
  assert.equal(result.level,9,JSON.stringify(result));assert.equal(result.coins,300);assert.equal(result.slots,slots);assert.equal(result.backups.length,1);assert.equal(result.backups[0].coins,71);await page.close();
});
test('restauração não substitui jornada quando cópia de segurança falha',async()=>{
  const page=await newPage({v:2,level:5,coins:71,prog:{started:true,area:1}});
  const result=await page.evaluate(()=>{
    const before=localStorage.getItem(SAVE_KEY),old=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k.includes('-recuperacao-'))throw new Error('sem espaço');return old.call(this,k,v)};
    pendingSaveRestore=JSON.stringify({v:2,level:9,prog:{started:true}});restoreSaveData();Storage.prototype.setItem=old;
    return {before,after:localStorage.getItem(SAVE_KEY),pending:pendingSaveRestore};
  });
  assert.equal(result.after,result.before);assert.equal(result.pending,null);await page.close();
});
test('restauração rejeita arquivo incompatível sem tocar nos dados',async()=>{
  const page=await newPage({v:2,level:5,coins:71,prog:{started:true,area:1}}),before=await page.evaluate(()=>localStorage.getItem(SAVE_KEY));
  await page.locator('[data-act="opts-title"]').click();await page.locator('[data-act="opts-go"][data-id="game"]').click();
  const chooser=page.waitForEvent('filechooser');await page.locator('[data-act="restore-save"]').click();
  await (await chooser).setFiles({name:'invalido.json',mimeType:'application/json',buffer:Buffer.from('{"formato":1}')});
  await page.waitForTimeout(100);assert.equal(await page.locator('[data-act="restore-save-confirm"]').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem(SAVE_KEY)),before);await page.close();
});
test('arquivo com jornada danificada permite escolher uma cópia de recuperação legível',async()=>{
  const page=await newPage();const key='penitente-inferno-eterno-v1';
  const recovered={v:2,level:8,coins:143,prog:{started:true,area:2}};
  const older={v:2,level:4,coins:22,prog:{started:true,area:0}};
  const dados={[key]:'{danificado',[key+'-recuperacao-200']:JSON.stringify(recovered),[key+'-recuperacao-100']:JSON.stringify(older)};
  await page.locator('[data-act="opts-title"]').click();await page.locator('[data-act="opts-go"][data-id="game"]').click();
  const chooser=page.waitForEvent('filechooser');await page.locator('[data-act="restore-save"]').click();
  await (await chooser).setFiles({name:'dados.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({jogo:'Penitente: Inferno Eterno',formato:1,dados}))});
  assert.equal(await page.locator('[data-act="restore-save-choice"]').count(),2);
  await page.locator('[data-act="restore-save-choice"]').filter({hasText:'recuperação 200'}).click();
  assert.match(await page.locator('#modalBox').innerText(),/Nível 8/);
  const reload=page.waitForEvent('load');await page.locator('[data-act="restore-save-confirm"]').click();await reload;
  assert.deepEqual(await page.evaluate(()=>({level:SAVE.level,coins:SAVE.coins,area:SAVE.prog.area})),{level:8,coins:143,area:2});
  await page.close();
});
test('pausa abre mapa e permite navegar pelas abas principais do Arsenal',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.card=null;R.P.inv=10;Input.clear()});
  await page.keyboard.press('Escape');await page.locator('[data-act="pause-map"]').click();
  assert.ok(await page.locator('#modalBox svg').count()>0,'mapa deve apresentar desenho');
  await page.locator('#modalBox [data-act="pause-back"]').first().click();
  await page.locator('[data-act="pause-arsenal"]').click();
  for(const tab of ['skills','gear','best','lore']){
    await page.locator(`[data-act="tab"][data-id="${tab}"]`).click();
    assert.equal(await page.evaluate(()=>hubTab),tab);
  }
  assert.deepEqual(errors,[]);await page.close();
});
test('slots com estrutura desconhecida são preservados',async()=>{
  for(const raw of ['[{"save_antigo":true}]','[null,null,null,null,null,null,{"data":{"coins":42}}]']){
    const page=await browser.newPage();
    await page.addInitScript(value=>localStorage.setItem('penitente-inferno-eterno-slots-v1',value),raw);
    await page.route('https://cdn.socket.io/**',route=>route.abort());await page.goto(base);
    await page.locator('[data-act="title-slots"]').click();
    assert.match(await page.locator('[role="alert"]').innerText(),/dados foram preservados/);
    assert.equal(await page.evaluate(()=>slotsWrite(Array(6).fill(null))),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem(SLOTS_KEY)),raw);await page.close();
  }
});
test('dano, morte e retorno ao último ponto',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.P.inv=0;R.P.dinv=0;R.cp.x=210;R.P.x=300;R.P.hp=5});
  assert.equal(await page.evaluate(()=>hurtPlayer(100,R.P.x-20)),true);
  assert.deepEqual(await page.evaluate(()=>({dead:R.P.dead,state:R.state})),{dead:true,state:'dead'});
  await page.evaluate(()=>respawn());
  const state=await page.evaluate(()=>({dead:R.P.dead,state:R.state,hp:R.P.hp,x:R.P.x}));
  assert.equal(state.dead,false);assert.equal(state.state,'play');assert.ok(state.hp>0);assert.equal(state.x,210);
  assert.deepEqual(errors,[]);await page.close();
});
test('compra de melhoria, habilidade e equipamento preserva recursos e progresso',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.evaluate(()=>{SAVE.level=5;SAVE.coins=2000;SAVE.souls=50;startArea(0,{fresh:true});R.state='play';R.dlg=null;R.card=null;R.P.inv=10;Input.clear()});
  await page.keyboard.press('Escape');await page.locator('[data-act="pause-arsenal"]').click();
  await page.locator('[data-act="buy-upg"][data-id="hp"]').click();
  assert.equal(await page.evaluate(()=>SAVE.upg.hp),1);
  await page.locator('[data-act="tab"][data-id="skills"]').click();
  await page.locator('[data-act="sk-sel"][data-id="ch1"]').first().click();
  await page.locator('[data-act="buy-skill"][data-id="ch1"]').click();
  assert.equal(await page.evaluate(()=>SAVE.skills.ch1),1);
  await page.locator('[data-act="tab"][data-id="gear"]').click();
  await page.locator('[data-act="buy-gear"][data-id="s1"]').first().click();
  assert.equal(await page.evaluate(()=>SAVE.gear.sword),'s1');
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>({hp:SAVE.upg.hp,skill:SAVE.skills.ch1,sword:SAVE.gear.sword})),{hp:1,skill:1,sword:'s1'});
  assert.deepEqual(errors,[]);await page.close();
});
test('slot manual recupera o progresso registrado',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.card=null;R.P.inv=10;SAVE.coins=123;SAVE.skills.sp2=1;Input.clear()});
  await page.keyboard.press('Escape');await page.locator('[data-act="pause-save"]').click();
  await page.locator('[data-act="slot-save"][data-id="0"]').click();
  await page.evaluate(()=>{SAVE.coins=1;SAVE.skills.sp2=0;saveGame()});
  await page.locator('[data-act="slot-load"][data-id="0"]').click();
  await page.locator('[data-act="slot-yes"][data-id="0"]').click();
  assert.deepEqual(await page.evaluate(()=>({coins:SAVE.coins,skill:SAVE.skills.sp2,area:SAVE.prog.area})),{coins:123,skill:1,area:0});
  assert.deepEqual(errors,[]);await page.close();
});
test('diálogo cinematográfico pode ser pulado sem deslocar o protagonista',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.P.x=550;R.P.y=GY;
    const before={x:R.P.x,y:R.P.y};
    const started=startDialog('c2_cinzas',null,{encounterIntro:true,back:'play'});
    const during={state:R.state,movie:!!R.dlg?.movie};skipDialog();
    return {started,during,after:{state:R.state,x:R.P.x,y:R.P.y},before};
  });
  assert.equal(result.started,true);assert.deepEqual(result.during,{state:'talk',movie:true});
  assert.deepEqual(result.after,{state:'play',...result.before});assert.deepEqual(errors,[]);await page.close();
});
test('troca de área preserva habilidades e equipamentos',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});SAVE.skills.sp2=1;SAVE.owned.push('s1');SAVE.gear.sword='s1';
    startArea(1,{fresh:true,cpx:1100});
    return {area:R.idx,saveArea:SAVE.prog.area,checkpoint:SAVE.prog.cpx,skill:SAVE.skills.sp2,gear:SAVE.gear.sword};
  });
  assert.deepEqual(result,{area:1,saveArea:1,checkpoint:1100,skill:1,gear:'s1'});assert.deepEqual(errors,[]);await page.close();
});
test('interação com NPC inicia diálogo e devolve controle ao encerrar',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.lock=null;R.P.onGround=true;R.dialogueQuiet=2;
    const npc=R.npcs.find(n=>n.dlg==='cinzeiro_0');R.P.x=npc.x;const target=interactTarget();
    doInteract({k:'npc',o:npc});const state=R.state,dialogue=!!R.dlg;skipDialog();
    return {target:target?.k,state,dialogue,returned:R.state,talked:!!SAVE.prog.talked.cinzeiro_0};
  });
  assert.deepEqual(result,{target:'npc',state:'talk',dialogue:true,returned:'play',talked:true});assert.deepEqual(errors,[]);await page.close();
});
test('arena inicia o chefe original e a luta após a introdução',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.lock=null;R.P.onGround=true;R.dialogueQuiet=2;
    startBoss();const intro={state:R.state,type:R.boss?.type,locked:!!R.lock};startFight();
    return {intro,after:R.state,boss:R.boss?.type};
  });
  assert.deepEqual(result,{intro:{state:'cine',type:'b_guard',locked:true},after:'play',boss:'b_guard'});assert.deepEqual(errors,[]);await page.close();
});
test('Ressonância gasta carga e mantém o progresso do capítulo',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const result=await page.evaluate(()=>{
    SAVE.prog.c2={done:true};c23Start();R.state='play';R.dlg=null;R.paused=false;R.c23.charge=2;R.c23.reveal=0;R.t=10;
    c23Resonate();return {chapter:R.st.chapter,charge:R.c23.charge,reveal:R.c23.reveal,stored:SAVE.prog.c2e2.charge};
  });
  assert.deepEqual(result,{chapter:23,charge:1,reveal:16,stored:1});assert.deepEqual(errors,[]);await page.close();
});
test('golpe atinge inimigo no alcance e não repete dano no mesmo ataque',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.P.x=300;R.P.y=GY;R.P.f=1;R.P.onGround=true;
    const enemy=spawnEnemy('soldier',320,{rise:0,active:true});const before=enemy.hp,hit=new Set();
    const first=strike('quick',1,hit),after=enemy.hp,second=strike('quick',1,hit);
    return {before,after,first,second,last:enemy.hp};
  });
  assert.equal(result.first,1);assert.ok(result.after<result.before);assert.equal(result.second,0);assert.equal(result.last,result.after);assert.deepEqual(errors,[]);await page.close();
});
test('movimento rápido não atravessa paredes e permite passar acima delas',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.P.w=16;R.P.h=38;
    R.solids=[{x:180,y:GY-50,w:4,h:50},{x:140,y:GY-50,w:4,h:50}];
    function move(x,y,vx){Object.assign(R.P,{x,y,vx,vy:0});physics(R.P,1/60);return {x:R.P.x,vx:R.P.vx}}
    return {right:move(100,GY,9000),left:move(220,GY,-9000),above:move(100,GY-90,9000)};
  });
  assert.deepEqual(result.right,{x:132,vx:0});assert.deepEqual(result.left,{x:192,vx:0});assert.equal(result.above.x,250);assert.equal(result.above.vx,9000);await page.close();
});
test('coyote time e pulo antecipado funcionam sem liberar pulo duplo',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.P.act=null;R.P.hurtT=0;R.P.rooted=0;
    const P=R.P;Input.clear();Object.assign(P,{x:400,y:GY-5,vy:10,vx:0,onGround:false,coyote:.08,jumps:0});Input.set('jump',true,'test');updPlayer(1/60);const coyote=P.vy<0;
    Input.clear();Object.assign(P,{x:400,y:GY-1,vy:100,vx:0,onGround:false,coyote:0,jumps:1,act:null});Input.set('jump',true,'test');updPlayer(1/60);const landed=P.onGround;updPlayer(1/60);const buffered=P.vy<0&&!P.onGround;
    return {coyote,landed,buffered,secondJumpUnlocked:!!SAVE.skills.sp2};
  });
  assert.deepEqual(result,{coyote:true,landed:true,buffered:true,secondJumpUnlocked:false});await page.close();
});
test('avanço do arpão termina ao bater na parede e continua em caminho livre',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.P.act=null;R.P.rooted=0;R.P.hurtT=0;R.P.w=16;R.P.h=38;
    R.solids=[{x:110,y:GY-50,w:4,h:50}];
    Object.assign(R.P,{x:100,y:GY,vx:0,vy:0,onGround:true,dash:{dir:1,tx:180,t:.3}});updPlayer(1/60);
    const wall={x:R.P.x,dash:R.P.dash,vx:R.P.vx};
    R.solids=[];Object.assign(R.P,{x:100,y:GY,vx:0,vy:0,onGround:true,dash:{dir:1,tx:180,t:.3}});updPlayer(1/60);
    return {wall,free:{x:R.P.x,dash:!!R.P.dash}};
  });
  assert.deepEqual(result.wall,{x:102,dash:null,vx:0});assert.ok(result.free.x>100);assert.equal(result.free.dash,true);await page.close();
});
test('queda lateral não prende o personagem em cima de plataforma já ultrapassada',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.solids=[];R.st.plats=[[100,80,40]];R.st.vp=[];
    const top=GY-80;
    function move(x,y,vx,vy){Object.assign(R.P,{x,y,vx,vy,onGround:false});physics(R.P,1/60);return {x:R.P.x,y:R.P.y,ground:R.P.onGround}}
    return {top,side:move(95,top-1,420,450),land:move(110,top-2,0,180)};
  });
  assert.equal(result.side.ground,false);assert.ok(result.side.y>result.top);assert.equal(result.land.y,result.top);assert.equal(result.land.ground,true);await page.close();
});
test('soltar pulo reduz a subida mesmo durante golpe rápido no ar',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.P.rooted=0;R.P.hurtT=0;
    function run(held){Input.clear();Object.assign(R.P,{x:500,y:GY-50,vy:-250,vx:0,onGround:false,act:{k:'quick',t:0,dur:1,n:1,set:new Set()}});Input.set('jump',held,'test');updPlayer(1/60);return R.P.vy}
    return {released:run(false),held:run(true)};
  });
  assert.ok(result.released>result.held);assert.ok(result.released<0);await page.close();
});
test('pulo antecipado próximo ao chão preserva o pulo duplo desbloqueado',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    SAVE.skills.sp2=1;startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.P.hurtT=0;R.P.rooted=0;R.st.plats=[];R.st.pits=[];
    const P=R.P;
    function setup(y,vy){Input.clear();Object.assign(P,{x:400,y,vy,vx:0,onGround:false,coyote:0,jumps:1,act:null});Input.set('jump',true,'test')}
    setup(GY-8,120);let near;for(let i=0;i<8;i++){Input.t+=1/60;updPlayer(1/60);if(P.vy<0){near={jumps:P.jumps,vy:P.vy};break}}
    setup(GY-80,120);Input.t+=1/60;updPlayer(1/60);const midair={jumps:P.jumps,vy:P.vy};
    R.st.pits=[[380,80]];setup(GY-8,120);Input.t+=1/60;updPlayer(1/60);const pit={jumps:P.jumps,vy:P.vy};
    return {near,midair,pit};
  });
  assert.equal(result.near.jumps,1);assert.ok(result.near.vy<0);
  assert.equal(result.midair.jumps,2);assert.ok(result.midair.vy<0);
  assert.equal(result.pit.jumps,2);assert.ok(result.pit.vy<0);await page.close();
});
test('toques simultâneos de pulo e golpe permanecem independentes',async()=>{
  const page=await newPage();
  await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.paused=false;Input.clear()});
  await page.locator('#touch [data-a="jump"]').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:21});
  await page.locator('#touch [data-a="attack"]').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:22});
  assert.deepEqual(await page.evaluate(()=>({jump:Input.down.jump,attack:Input.down.attack})),{jump:true,attack:true});
  await page.locator('#touch [data-a="jump"]').dispatchEvent('pointerup',{pointerType:'touch',pointerId:21});
  assert.deepEqual(await page.evaluate(()=>({jump:Input.down.jump,attack:Input.down.attack})),{jump:false,attack:true});
  await page.locator('#touch [data-a="attack"]').dispatchEvent('pointerup',{pointerType:'touch',pointerId:22});
  assert.equal(await page.evaluate(()=>Input.down.attack),false);await page.close();
});
test('dois dedos no mesmo botão continuam ativos até ambos serem soltos',async()=>{
  const page=await newPage();await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.paused=false;Input.clear()});
  const button=page.locator('#touch [data-a="attack"]');
  await button.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:31});await button.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:32});
  await button.dispatchEvent('pointerup',{pointerType:'touch',pointerId:31});assert.equal(await page.evaluate(()=>Input.down.attack),true);
  await button.dispatchEvent('pointerup',{pointerType:'touch',pointerId:32});assert.equal(await page.evaluate(()=>Input.down.attack),false);await page.close();
});
test('ao soltar um dedo do direcional, o outro mantém sua direção',async()=>{
  const page=await newPage();await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.paused=false;Input.clear()});
  const left=page.locator('#touch [data-a="left"]'),right=page.locator('#touch [data-a="right"]');
  await left.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:41});await right.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:42});
  await right.dispatchEvent('pointerup',{pointerType:'touch',pointerId:42});assert.deepEqual(await page.evaluate(()=>({left:!!Input.down.left,right:!!Input.down.right})),{left:true,right:false});
  await page.evaluate(()=>Input.clear());await left.dispatchEvent('pointerup',{pointerType:'touch',pointerId:41});
  assert.deepEqual(await page.evaluate(()=>({left:!!Input.down.left,right:!!Input.down.right})),{left:false,right:false});await page.close();
});
test('pausa cancela os dedos anteriores e não interrompe um novo toque',async()=>{
  const page=await newPage();await page.evaluate(()=>{startArea(0,{fresh:true});R.state='play';R.dlg=null;R.paused=false;Input.clear()});
  const attack=page.locator('#touch [data-a="attack"]');
  await attack.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:61});await page.evaluate(()=>Input.clear());
  assert.equal(await page.evaluate(()=>!!Input.down.attack),false);
  assert.equal(await attack.evaluate(el=>el.classList.contains('on')),false);
  await attack.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:62});await attack.dispatchEvent('pointerup',{pointerType:'touch',pointerId:61});
  assert.equal(await page.evaluate(()=>Input.down.attack),true);
  await attack.dispatchEvent('pointerup',{pointerType:'touch',pointerId:62});assert.equal(await page.evaluate(()=>Input.down.attack),false);
  assert.equal(await page.evaluate(()=>Object.keys(Input.sources.attack||{}).filter(k=>k.startsWith('touch:')).length),0);
  await page.close();
});
test('botão compartilhado preserva pulo iniciado e não duplica comando em diálogo',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.paused=false;Input.clear();
    const buttons=Array.from({length:17},()=>({pressed:false,value:0}));const pad={connected:true,buttons,axes:[0,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});Pad.resync();
    buttons[0].pressed=true;Pad.poll();const jumping=!!Input.down.jump;Input.take('jump');
    R.near={k:'npc'};Pad.poll();const nearJump=!!Input.down.jump;
    buttons[0].pressed=false;Pad.poll();Input.press={};buttons[0].pressed=true;Pad.poll();const interaction=Input.take('interact'),nearPress=!!Input.down.jump;
    buttons[0].pressed=false;Pad.poll();Input.clear();R.near=null;R.state='talk';buttons[0].pressed=true;Pad.poll();
    const dialogue={interact:Input.take('interact'),jump:!!Input.down.jump,bufferedJump:Input.peek('jump')};
    return {jumping,nearJump,interaction,nearPress,dialogue};
  });
  assert.deepEqual(result,{jumping:true,nearJump:true,interaction:true,nearPress:false,dialogue:{interact:true,jump:false,bufferedJump:false}});await page.close();
});
test('atalhos de teclado e pulo remapeado do gamepad funcionam junto a um NPC',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.paused=false;Input.clear();
    const buttons=Array.from({length:17},()=>({pressed:false,value:0}));const pad={connected:true,buttons,axes:[0,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});Pad.resync();R.near={k:'npc'};
    Input.set('jump',true,'key:Space');buttons[0].pressed=true;Pad.poll();const keyboard=!!Input.down.jump;
    buttons[0].pressed=false;Pad.poll();Input.clear();SAVE.settings.padMap={...PAD_DEFAULT,jump:2};Pad.resync();
    buttons[2].pressed=true;Pad.poll();const remapped=!!Input.down.jump;
    return {keyboard,remapped};
  });
  assert.deepEqual(result,{keyboard:true,remapped:true});await page.close();
});
test('câmera respeita limites do cenário e enquadra arenas menores que a tela',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.st.length=1000;R.P.f=1;
    function cam(lock,x){R.lock=lock;R.cam=0;R.P.x=x;updCam(1);return R.cam}
    return {short:cam({min:650,max:750},700),edge:cam({min:-30,max:300},80),right:cam({min:900,max:1300},950),normal:cam({min:200,max:900},850),world:cam(null,1000)};
  });
  assert.deepEqual(result,{short:460,edge:0,right:520,normal:420,world:520});await page.close();
});
test('entrada em arena movimenta câmera suavemente sem sair do cenário',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.st.length=1000;R.P.x=400;R.P.f=1;R.cam=0;R.lock={min:200,max:900};
    updCam(1/60);return R.cam;
  });
  assert.ok(result>0&&result<200);await page.close();
});
test('áreas principais e desvios iniciais carregam e renderizam',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(let i=0;i<6;i++){
    const area=await page.evaluate(i=>{startArea(i,{fresh:true,cpx:80});return {id:R.st.id,expected:STAGES[i].id,player:Number.isFinite(R.P.x)}},i);
    assert.equal(area.id,area.expected);assert.equal(area.player,true);await page.waitForTimeout(80);
  }
  for(let i=0;i<3;i++){
    const area=await page.evaluate(i=>{startArea(SECRET_DEFS[i].parent,{fresh:true,secret:i});return {id:R.st.id,expected:SECRETS[i].id,player:Number.isFinite(R.P.x)}},i);
    assert.equal(area.id,area.expected);assert.equal(area.player,true);await page.waitForTimeout(80);
  }
  assert.deepEqual(errors,[]);await page.close();
});
test('áreas posteriores da campanha carregam preservando os requisitos de progresso',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const chapters=[];
  for(let i=0;i<4;i++){
    chapters.push(await page.evaluate(i=>{
      if(i===0)c2Start();
      if(i===1){SAVE.prog.c2.done=true;c23Start()}
      if(i===2){SAVE.prog.c2e2.done=true;c24Start()}
      if(i===3){SAVE.prog.c2e3.done=true;c25Start()}
      return R.st.chapter;
    },i));
    await page.waitForTimeout(150);
  }
  assert.deepEqual(chapters,[2,23,24,25]);assert.deepEqual(errors,[]);await page.close();
});
test('navegação por gamepad alcança os visuais entre equipamento e memórias',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;openArsenal('gear');
    const buttons=Array.from({length:17},()=>({pressed:false,value:0}));const pad={connected:true,buttons,axes:[0,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});Pad.resync();
    buttons[5].pressed=true;Pad.poll();const first=hubTab;
    buttons[5].pressed=false;Pad.poll();buttons[5].pressed=true;Pad.poll();const second=hubTab;
    return {first,second};
  });
  assert.deepEqual(result,{first:'skins',second:'lore'});await page.close();
});
test('ataques automáticos não viram para inimigo fora da altura do golpe',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();
    Object.assign(R.P,{x:300,y:GY,f:1,onGround:true,act:null});
    const high=spawnEnemy('soldier',290,{rise:0,active:true});high.y=GY-120;
    const near=spawnEnemy('soldier',330,{rise:0,active:true});near.y=GY;
    function facing(fn){R.P.f=-1;R.P.act=null;fn();return R.P.f}
    return {quick:facing(startQuick),heavy:facing(startHeavy),chain:facing(startChain)};
  });
  assert.deepEqual(result,{quick:1,heavy:1,chain:1});await page.close();
});
test('direção manual e alvo aéreo do golpe continuam funcionando',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();
    Object.assign(R.P,{x:300,y:GY,f:-1,onGround:true,act:null});
    const enemy=spawnEnemy('soldier',330,{rise:0,active:true});enemy.y=GY;
    Input.set('left',true,'test');startQuick();const manual=R.P.f;Input.clear();
    R.P.y=GY-110;enemy.y=GY-110;R.P.f=-1;R.P.act=null;startQuick();const airborne=R.P.f;
    return {manual,airborne};
  });
  assert.deepEqual(result,{manual:-1,airborne:1});await page.close();
});
test('arpão não mira automaticamente em inimigos que não pode puxar',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:-1,onGround:true});
    const asleep=spawnEnemy('soldier',290,{rise:0,active:false});asleep.roaming=true;
    const hidden=spawnEnemy('assassin',285,{rise:0,active:true});hidden.st='hide';
    const faded=spawnEnemy('soldier',280,{rise:0,active:true});faded.fade=.2;
    const reachable=spawnEnemy('soldier',330,{rise:0,active:true});
    const before=reachable.hp;startChain();resolveChain(R.P.act);return {facing:R.P.f,hit:reachable.hp<before};
  });
  assert.deepEqual(result,{facing:1,hit:true});await page.close();
});
test('direção automática escolhe inimigo visível em vez de alvo atrás de parede',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();
    Object.assign(R.P,{x:300,y:GY,f:-1,onGround:true});R.solids=[{x:286,y:GY-60,w:4,h:60}];
    const hidden=spawnEnemy('soldier',280,{rise:0,active:true});const visible=spawnEnemy('soldier',330,{rise:0,active:true});
    function facing(fn){R.P.f=-1;R.P.act=null;fn();return R.P.f}
    const blocked={quick:facing(startQuick),heavy:facing(startHeavy),chain:facing(startChain)};
    R.solids[0].dead=true;const open=facing(startQuick);
    return {blocked,open};
  });
  assert.deepEqual(result,{blocked:{quick:1,heavy:1,chain:1},open:-1});await page.close();
});
test('paredes bloqueiam golpes e arpão, mas podem ser quebradas',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();
    Object.assign(R.P,{x:300,y:GY,f:1,onGround:true,act:null});
    const wall={x:315,y:GY-60,w:4,h:60,hp:2,secret:true},enemy=spawnEnemy('soldier',338,{rise:0,active:true});
    R.solids=[wall];const hp=enemy.hp;
    const hits=strike('quick',1,new Set()),wallHp=wall.hp;
    const action={spider:false};resolveChain(action);
    const blocked={hits,wallHp,hp:enemy.hp,tip:action.tip};
    wall.dead=true;enemy.invuln=0;const open=strike('quick',1,new Set());
    return {hp,blocked,open,remaining:enemy.hp};
  });
  assert.equal(result.blocked.hits,0);assert.equal(result.blocked.wallHp,1);assert.equal(result.blocked.hp,result.hp);
  assert.equal(result.open,1);assert.ok(result.remaining<result.hp);await page.close();
});
test('obstáculo baixo não bloqueia a parte do golpe acima dele',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:1,onGround:true});
    R.solids=[{x:315,y:GY-8,w:4,h:8}];const enemy=spawnEnemy('soldier',338,{rise:0,active:true});const hp=enemy.hp;
    return {hits:strike('quick',1,new Set()),before:hp,after:enemy.hp};
  });
  assert.equal(result.hits,1);assert.ok(result.after<result.before);await page.close();
});
test('obstáculo bloqueia golpes para a esquerda e libera depois de removido',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:-1,onGround:true});
    const wall={x:282,y:GY-60,w:4,h:60};R.solids=[wall];const enemy=spawnEnemy('soldier',262,{rise:0,active:true}),hp=enemy.hp;
    const blocked=strike('quick',1,new Set());wall.dead=true;const open=strike('quick',1,new Set());
    return {blocked,open,before:hp,after:enemy.hp};
  });
  assert.equal(result.blocked,0);assert.equal(result.open,1);assert.ok(result.after<result.before);await page.close();
});
test('arpão triplo atinge alvos livres sem puxar inimigos atrás de parede',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    SAVE.skills.ch3=1;startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:1,onGround:true});
    R.solids=[{x:350,y:GY-60,w:4,h:60}];const first=spawnEnemy('soldier',330,{rise:0,active:true}),second=spawnEnemy('soldier',375,{rise:0,active:true});
    const hp1=first.hp,hp2=second.hp;resolveChain({spider:false});return {first:first.hp<hp1,second:second.hp===hp2};
  });
  assert.deepEqual(result,{first:true,second:true});await page.close();
});
test('golpe em inimigo invulnerável não gera falso impacto nem consome o alvo',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:1,onGround:true,vx:80});
    const enemy=spawnEnemy('soldier',330,{rise:0,active:true});enemy.invuln=1;R.hitstop=0;const hp=enemy.hp,set=new Set();
    const hits=strike('quick',1,set);return {hits,stop:R.hitstop,hp:enemy.hp,originalHp:hp,marked:set.has(enemy),vx:R.P.vx};
  });
  assert.equal(result.hits,0);assert.equal(result.stop,0);assert.equal(result.hp,result.originalHp);assert.equal(result.marked,false);assert.equal(result.vx,80);await page.close();
});
test('convidado envia tentativa ao anfitrião mesmo com invulnerabilidade no snapshot',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:1,onGround:true});
    const enemy=spawnEnemy('soldier',330,{rise:0,active:true});enemy.invuln=1;enemy.netId=123;
    MP.mode='coop';MP.role='guest';MP.room='TEST';MP.socket={};MP.connected=true;NET.active=true;NET.member=true;NET.actions=[];
    const hits=strike('quick',1,new Set());const queued=NET.actions.map(a=>a.kind);
    MP.socket=null;MP.connected=false;NET.active=false;return {hits,queued};
  });
  assert.deepEqual(result,{hits:1,queued:['combat-hit']});await page.close();
});
test('Passo de Brasa só concede ataque pelas costas quando atravessa o alvo',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();R.st.pits=[];
    const enemy=spawnEnemy('soldier',340,{rise:0,active:true});enemy.invuln=10;
    function run(wall,lock){R.solids=wall?[{x:320,y:GY-60,w:4,h:60}]:[];R.lock=lock;Object.assign(R.P,{x:300,y:GY,f:1,onGround:true,vy:0,backstab:0,act:null});doTele();return {x:R.P.x,f:R.P.f,backstab:R.P.backstab}}
    return {wall:run(true,null),edge:run(false,{min:200,max:350}),open:run(false,null)};
  });
  assert.equal(result.wall.f,1);assert.equal(result.wall.backstab,0);assert.ok(result.wall.x<340);
  assert.equal(result.edge.f,1);assert.equal(result.edge.backstab,0);assert.ok(result.edge.x<=340);
  assert.equal(result.open.f,-1);assert.ok(result.open.backstab>0);assert.ok(result.open.x>340);await page.close();
});
test('Passo de Brasa não atravessa o limite da arena ao tentar evitar poço',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];R.solids=[];R.lock={min:200,max:350};R.st.pits=[[325,50]];
    Object.assign(R.P,{x:300,y:GY,f:1,onGround:true,vy:0,backstab:0,act:null});doTele();
    return {x:R.P.x,inPit:pitAt(R.P.x)};
  });
  assert.ok(result.x<=340);assert.equal(result.inPit,false);await page.close();
});
test('Passo de Brasa mantém direção correta à esquerda e atravessa poço seguro',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();R.st.pits=[];
    const enemy=spawnEnemy('soldier',260,{rise:0,active:true});enemy.invuln=10;
    function run(wall){R.solids=wall?[{x:278,y:GY-60,w:4,h:60}]:[];Object.assign(R.P,{x:300,y:GY,f:-1,onGround:true,vy:0,backstab:0,act:null});doTele();return {x:R.P.x,f:R.P.f,backstab:R.P.backstab}}
    const blocked=run(true),open=run(false);
    R.E=[];R.solids=[];R.st.pits=[[320,40]];Object.assign(R.P,{x:300,y:GY,f:1,onGround:true,vy:0,backstab:0,act:null});doTele();
    return {blocked,open,pit:{x:R.P.x,inside:pitAt(R.P.x)}};
  });
  assert.equal(result.blocked.f,-1);assert.equal(result.blocked.backstab,0);assert.ok(result.blocked.x>260);
  assert.equal(result.open.f,1);assert.ok(result.open.backstab>0);assert.ok(result.open.x<260);
  assert.ok(result.pit.x>360);assert.equal(result.pit.inside,false);await page.close();
});
test('arpão não puxa inimigo invulnerável no jogo local',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];Input.clear();Object.assign(R.P,{x:300,y:GY,f:1,onGround:true});
    const e=spawnEnemy('soldier',330,{rise:0,active:true});e.invuln=1;const hp=e.hp;
    resolveChain({spider:false});return {hp:e.hp,originalHp:hp,pull:e.pull,stun:e.stun};
  });
  assert.equal(result.hp,result.originalHp);assert.equal(result.pull,null);assert.equal(result.stun,0);await page.close();
});
test('anfitrião respeita habilidades do convidado ao puxar inimigo grande',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];
    MP.mode='coop';MP.role='host';MP.remote={x:250};
    const e=spawnEnemy('brute',350,{rise:0,active:true});e.netId=123;
    const hit=opts=>mpApplyRemoteHit({enemyId:123,base:5,fromX:250,options:{src:'chain',kx:0,stun:.5,...opts}});
    hit({chainPullBig:false,chainLaunch:false});const without=e.pull;
    hit({chainPullBig:true,chainLaunch:true});const withSkill={pull:!!e.pull,tx:e.pull?.tx,vy:e.vy,airT:e.airT};
    e.pull=null;e.invuln=1;const hp=e.hp;hit({chainPullBig:true,chainLaunch:true});const immune={pull:e.pull,hp:e.hp,originalHp:hp};
    return {without,withSkill,immune};
  });
  assert.equal(result.without,null);assert.equal(result.withSkill.pull,true);assert.ok(result.withSkill.tx<350);assert.equal(result.withSkill.vy,-190);assert.equal(result.withSkill.airT,1.1);
  assert.equal(result.immune.pull,null);assert.equal(result.immune.hp,result.immune.originalHp);await page.close();
});
test('anfitrião não aplica puxão remoto em alvos ocultos, em ascensão ou invulneráveis',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.PR=[];MP.mode='coop';MP.role='host';MP.remote={x:250};
    function run(kind,changes){const e=spawnEnemy(kind,350,{rise:0,active:true});e.netId=100+R.E.length;Object.assign(e,changes);mpApplyRemoteHit({enemyId:e.netId,base:5,fromX:250,options:{src:'chain',chainPullBig:true}});return !!e.pull}
    return {hidden:run('assassin',{st:'hide'}),rising:run('soldier',{rise:1}),immune:run('soldier',{invuln:1})};
  });
  assert.deepEqual(result,{hidden:false,rising:false,immune:false});await page.close();
});
test('espinhos e correntes não atingem personagem acima da altura visível',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];Input.clear();
    function run(kind,y,low=false){Object.assign(R.P,{x:300,y,inv:0,dinv:0,hp:100,dead:false});R.PR=[{k:kind,own:'e',x:300,r:26,t:-.001,d:.3,low,life:2,dmg:10}];updProj(.016);return R.P.hp}
    return {spikeHigh:run('bspike',GY-100),chainHigh:run('gchain',GY-140),spikeGround:run('bspike',GY),chainGround:run('gchain',GY)};
  });
  assert.equal(result.spikeHigh,100);assert.equal(result.chainHigh,100);assert.ok(result.spikeGround<100);assert.ok(result.chainGround<100);await page.close();
});
test('espinho só atinge no ar quando sua animação alcança o personagem',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];Input.clear();Object.assign(R.P,{x:300,y:GY-50,inv:0,dinv:0,hp:100,dead:false});
    R.PR=[{k:'bspike',own:'e',x:300,r:26,t:-.001,d:.3,life:2,dmg:10}];
    updProj(.016);const early=R.P.hp;for(let i=0;i<5;i++)updProj(.016);return {early,late:R.P.hp};
  });
  assert.equal(result.early,100);assert.ok(result.late<100);await page.close();
});
test('acerto local de espinho não é enviado como acerto do parceiro',async()=>{
  const page=await newPage();
  const copy=await page.evaluate(()=>mpSafeCopy({k:'bspike',_localHit:true,t:.1}));
  assert.equal(copy.k,'bspike');assert.equal(Object.hasOwn(copy,'_localHit'),false);await page.close();
});
test('espinho não causa dano durante aviso e não repete o mesmo impacto',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];Input.clear();Object.assign(R.P,{x:300,y:GY,inv:0,dinv:0,hp:100,dead:false});
    R.PR=[{k:'bspike',own:'e',x:300,r:26,t:-.2,d:.3,life:2,dmg:10}];
    updProj(.016);const warning=R.P.hp;for(let i=0;i<13;i++)updProj(.016);const hit=R.P.hp;
    R.P.inv=0;updProj(.016);return {warning,hit,after:R.P.hp};
  });
  assert.equal(result.warning,100);assert.ok(result.hit<100);assert.equal(result.after,result.hit);await page.close();
});
test('corrente não acerta fora da área da animação',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];Input.clear();Object.assign(R.P,{x:320,y:GY,inv:0,dinv:0,hp:100,dead:false});
    R.PR=[{k:'gchain',own:'e',x:300,r:26,t:-.001,d:.3,life:2,dmg:10}];updProj(.016);return R.P.hp;
  });
  assert.equal(result,100);await page.close();
});
test('projétil diagonal não desaparece por uma parede fora da trajetória',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];Object.assign(R.P,{x:800,y:GY,inv:0,dinv:0});
    function fly(wall){R.solids=[wall];R.PR=[{k:'arrow',own:'e',foeGroup:'teste',x:280,y:GY-100,vx:2400,vy:4800,life:2,r:3,dmg:10}];updProj(1/60);return R.PR.length}
    return {miss:fly({x:290,y:GY-30,w:10,h:10}),hit:fly({x:295,y:GY-74,w:5,h:8})};
  });
  assert.deepEqual(result,{miss:1,hit:0});await page.close();
});
test('trajetórias retas dos projéteis respeitam paredes sem bloquear movimento paralelo',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    const wall={x:300,y:100,w:10,h:40};
    return {horizontal:projectileWallCross(280,120,330,120,wall,3),vertical:projectileWallCross(305,80,305,160,wall,3),parallel:projectileWallCross(280,80,330,80,wall,3),stationary:projectileWallCross(280,80,280,80,wall,3)};
  });
  assert.deepEqual(result,{horizontal:true,vertical:true,parallel:false,stationary:false});await page.close();
});
test('orbe guiada verifica parede depois de ajustar sua direção',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];Object.assign(R.P,{x:280,y:220,inv:0,dinv:0});
    R.solids=[{x:300,y:95,w:5,h:10}];R.PR=[{k:'orb',own:'e',foeGroup:'teste',x:280,y:100,vx:2400,vy:0,hom:100,life:2,r:3,dmg:10}];
    updProj(1/60);return R.PR.map(p=>({x:p.x,y:p.y}));
  });
  assert.equal(result.length,1);assert.ok(result[0].y>100);assert.ok(Math.abs(result[0].x-280)<1);await page.close();
});
test('qualidade visual e luz do cenário podem ser ajustadas e salvas',async()=>{
  const page=await newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.locator('[data-act="opts-title"]').click();await page.locator('[data-act="opts-go"][data-id="game"]').click();
  await page.locator('[data-act="graphics"][data-id="low"]').click();
  await page.locator('#o-brightness').fill('1.25');
  assert.deepEqual(await page.evaluate(()=>({mode:SAVE.settings.graphics,brightness:SAVE.settings.brightness,level:graphicsLevel()})),{mode:'low',brightness:1.25,level:0});
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>({mode:SAVE.settings.graphics,brightness:SAVE.settings.brightness})),{mode:'low',brightness:1.25});
  assert.deepEqual(errors,[]);await page.close();
});
test('controle de luz preserva cor da região e clareia sombras sem mudar a escuridão original por padrão',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    const original=[10,4,6,.6];SAVE.settings.brightness=1;const normal=ambientForDisplay(original,0);
    SAVE.settings.brightness=1.3;const lighter=ambientForDisplay(original,0);
    SAVE.settings.brightness=.8;const darker=ambientForDisplay(original,0);
    return {original,normal,lighter,darker};
  });
  assert.deepEqual(result.normal,result.original);assert.deepEqual(result.lighter.slice(0,3),result.original.slice(0,3));
  assert.ok(result.lighter[3]<result.normal[3]);assert.ok(result.darker[3]>result.normal[3]);await page.close();
});
test('qualidade baixa reduz brilho decorativo sem alterar a máscara das luzes',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const c=canvas.getContext('2d');
    const lights=[{x:50,y:50,r:20,i:.5,col:'255,120,40'}];
    function sample(level){c.clearRect(0,0,W,H);c.fillStyle='#000';c.fillRect(0,0,W,H);lightPass(c,lights,[0,0,0,0],level);return [...c.getImageData(50,50,1,1).data]}
    return {low:sample(0),high:sample(2)};
  });
  assert.ok(result.high[0]>result.low[0]);assert.equal(result.low[3],result.high[3]);await page.close();
});
test('controle pode escolher níveis de luz e restaurar a aparência original',async()=>{
  const page=await newPage();
  await page.locator('[data-act="opts-title"]').click();await page.locator('[data-act="opts-go"][data-id="game"]').click();
  const result=await page.evaluate(()=>{
    document.querySelector('[data-act="brightness-preset"][data-id="1.3"]').focus();Pad.activateFocused();
    const brighter=SAVE.settings.brightness;
    document.querySelector('[data-act="brightness-preset"][data-id="1"]').focus();Pad.activateFocused();
    return {brighter,restored:SAVE.settings.brightness};
  });
  assert.deepEqual(result,{brighter:1.3,restored:1});await page.close();
});
test('impactos da lâmina seguem o golpe e não aparecem em inimigos invulneráveis',async()=>{
  const page=await newPage();
  const result=await page.evaluate(()=>{
    startArea(0,{fresh:true});R.state='play';R.dlg=null;R.E=[];R.P.x=300;R.S.crit=0;
    const enemy=spawnEnemy('soldier',330,{rise:0,active:true});
    function attack(src,invuln){R.PT=[];R.RG=[];enemy.invuln=invuln;hitEnemy(enemy,1,{src,fromX:300,quiet:true});return {sparks:R.PT.filter(p=>p.drag===1.5).map(p=>p.vx),rings:R.RG.length}}
    return {normal:attack('sword',0),heavy:attack('heavy',0),immune:attack('sword',1)};
  });
  assert.equal(result.normal.sparks.length,3);assert.ok(result.normal.sparks.every(v=>v>0));
  assert.equal(result.heavy.sparks.length,6);assert.ok(result.heavy.sparks.every(v=>v>0));assert.equal(result.heavy.rings,1);
  assert.deepEqual(result.immune,{sparks:[],rings:0});await page.close();
});

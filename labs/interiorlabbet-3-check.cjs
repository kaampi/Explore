// Run with Node and Playwright installed. BROWSER_CHANNEL=chrome selects system Chrome.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
 try{
 const errors=[];
 const page=async mobile=>{
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1380,height:940},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(4500);p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
  await p.goto(pathToFileURL(path.resolve(__dirname,'interiorlabbet-3.html')).href);
  return p;
 };
 const p=await page(false);
 const click=s=>p.click(s),act=s=>click('[data-act="'+s+'"]'),mode=s=>click('[data-mode="'+s+'"]'),tool=s=>click('[data-tool="'+s+'"]');
 const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('kaampi.interior.3.'+document.querySelector('#project').value)));
 const floor=async()=>{const s=await read();return s.floors[s.level]};
 const map=async()=>(await floor()).map;
 const rooms=async()=>(await map()).nodes.slice(1);
 const hint=()=>p.innerText('#hint');
 const pos=(x,y)=>p.evaluate(([x,y])=>{const a=new DOMPoint(x,y).matrixTransform(document.querySelector('#room').getScreenCTM());return [a.x,a.y]},[x,y]);
 const tap=async(x,y)=>{await p.mouse.click(...await pos(x,y));await p.evaluate(()=>0)};
 const drag=async(x,y,X,Y)=>{await p.mouse.move(...await pos(x,y));await p.mouse.down();await p.mouse.move(...await pos(X,Y),{steps:5});await p.mouse.up();await p.evaluate(()=>0)};
 const set=async(id,value)=>{await p.fill('#'+id,String(value));await p.locator('#'+id).blur()};
 const inn=await read();
 assert.equal(Object.values(inn.floors).reduce((s,f)=>s+f.map.nodes.length-1,0),10);
 const option=async (id,v)=>p.selectOption('#'+id,v);
 const entry=async()=> (await map()).nodes[0].interior.openings.find(a=>a.kind==='door'&&a.position.y>89);
 const leaves=async n=>assert.equal(await p.locator('#walls [data-open="'+(await entry()).id+'"] .door-leaf').count(),n);
 await tap(507,900);await leaves(2);
 assert.equal(await p.inputValue('#doorWidth'),'160');
 await set('doorWidth',139);await leaves(1);
 await set('doorWidth',140);await leaves(2);
 await option('doorType','panel');await option('leaves','single');await leaves(1);
 await option('access','open');assert.equal((await entry()).doorType,'panel');
 await option('leaves','double');await leaves(2);
 await set('doorWidth',301);assert.ok(await p.isVisible('#hint.error'));
 assert.equal((await entry()).widthMeters,1.4);
 for(let i=0;i<6;i++)await click('#undo');
 assert.deepEqual(await read(),inn);
 await tap(760,423);await set('doorWidth',300);
 assert.ok(await p.isVisible('#hint.error'));assert.deepEqual(await read(),inn);
 await mode('furnish');
 for(const id of ['roundTable','nightstand','woodChair','stool','keg','wine','crate','stein','tray']){
   assert.equal(await p.locator('[data-place="'+id+'"] svg').count(),1);
 }
 const getItem=async id=>(await floor()).items.find(o=>o.id===id);
 const wine=await getItem('wine');await drag(220,225,222,235);
 assert.ok(Math.abs((await getItem('wine')).y-wine.y-10)<2,await hint());
 await click('#undo');assert.deepEqual(await read(),inn);
 await tap(495,742);assert.ok(await p.isVisible('#breadth'));
 await option('pattern','diamond');await set('length',194);await set('breadth',152);
 await p.locator('#tint').evaluate(el=>{el.value='#556677';el.dispatchEvent(new Event('change',{bubbles:true}))});
 const rug=async()=>(await floor()).items.find(o=>o.id==='rug'&&o.turn===1);
 assert.equal((await rug()).tint,'#556677');assert.equal((await rug()).pattern,'diamond');
 assert.equal((await rug()).length,194);assert.equal((await rug()).breadth,152);
 await drag(426,738,407,738);
 const mat=await rug();assert.ok(Math.abs(mat.breadth-171)<2,JSON.stringify(mat));
 assert.equal(mat.x+mat.breadth/2,578);
 await p.reload();assert.deepEqual(await rug(),mat);
 await act('reset');const restored=await read();
 await p.evaluate(s=>localStorage.setItem('kaampi.interior.3.inn',JSON.stringify(s)),inn);await p.reload();
 assert.equal(restored.floors[0].items.length,inn.floors[0].items.length);
 console.log('OK: double doors, widths, leaf overrides, materials, barware and rug handles');
 await tool('wall');await tap(0,250);await tap(330,250);await tap(330,0);
 assert.equal((await rooms()).length,5);assert.ok(await p.isVisible('#hint.error'),await hint());await p.keyboard.press('Escape');
 await tool('wall');await tap(0,520);await tap(215,520);await tap(215,490);await tap(330,490);await tap(330,560);
 assert.equal((await rooms()).length,6,await hint());
 await click('#undo');assert.deepEqual(await read(),inn);
 await tool('erase');await tap(832,200);assert.equal((await rooms()).length,4,await hint());
 assert.match(await p.inputValue('#description'),/timjan[\s\S]*Äpplen/);
 await click('#undo');assert.deepEqual(await read(),inn);
 await mode('furnish');await tap(426,250);await drag(506,252,558,252);
 const table=(await floor()).items.find(o=>o.id==='table');
 assert.ok(Math.abs(table.length-212)<=2,JSON.stringify(table));await click('#undo');
 await mode('build');await tap(760,423);await p.selectOption('#access','locked');
 assert.ok((await map()).routes.some(a=>a.access==='locked'&&a.id===inn.floors[0].map.routes[0].id));
 await click('#undo');await mode('play');
 const step=async text=>p.getByRole('button',{name:text}).first().click();
 await step('Kök');await step('Öppna · Skafferi');await step('Kök');await step('Skänksalen');
 await step('Upp via trappan');assert.equal(await p.textContent('#panel h2'),'Övre hall');
 await step('Ned via trappan');await act('search');await step('Ned via stegen');
 assert.equal(await p.textContent('#panel h2'),'Rum sju');await act('stop');
 assert.deepEqual(await read(),inn);
 console.log('OK: inn, wall clearance, bent wall, lengths, play, stairs, hatch');
 await p.selectOption('#project','own');
 const redAt=(x,y)=>p.evaluate(([x,y])=>{
   const c=document.querySelector('#shade'),ctx=c.getContext('2d');
   return ctx.getImageData(Math.floor(x*c.width/1000),Math.floor(y*c.height/750),1,1).data[0];
 },[x,y]);
 for(const [x,y] of [[250,0],[0,250],[750,750],[1000,500]]){
   await tool('window');await tap(x,y);
 }
 await mode('lights');
 assert.equal(await p.inputValue('#sunFrom'),'nw');
 const beams=async(fromNW)=>{
   for(const k of [115,170]){
     // Two different window walls. Sample the same pane offset at two depths.
     for(const [x,y] of [[k+275,k],[k,k+275]]){
       const lit=await redAt(x,y),back=await redAt(1000-x,750-y);
       assert.ok((fromNW?lit-back:back-lit)>35,JSON.stringify({x,y,lit,back,fromNW}));
     }
   }
 };
 await beams(true);
 assert.ok(await redAt(390,140)<await redAt(415,140)-35,'The central mullion must shade the floor');
 await p.selectOption('#sunFrom','se');await beams(false);
 await p.reload();assert.equal((await read()).sunFrom,'se');await beams(false);
 await p.selectOption('#period','night');
 assert.equal(await redAt(585,610),await redAt(585,470));
 await act('new');await click('#create');
 await mode('lights');await p.selectOption('#sunFrom','nw');await mode('build');await p.selectOption('#period','day');
 console.log('OK: parallel beams, shaded walls, mullion, saved orientation, night');
 await tool('wall');await drag(500,0,500,750);
 assert.equal((await rooms()).length,2,await hint());
 await set('name','Verkstad');await p.selectOption('#mat','stone');
 assert.equal((await rooms())[1].name,'Verkstad');
 await tool('window');await tap(500,120);assert.ok(await p.isVisible('#hint.error'));
 await tap(230,0);assert.equal((await map()).nodes[0].interior.openings[0].kind,'window');
 await tool('door');await tap(500,350);await drag(500,350,500,410);
 assert.equal((await map()).routes.length,1);
 assert.ok(Math.abs((await map()).nodes[0].interior.openings[1].position.y-53.73)<.4);
 await p.selectOption('#period','dusk');
 await mode('lights');await act('pin');await tap(436,410);
 const intensity=()=>p.evaluate(()=>{
   const c=document.querySelector('#shade'),ctx=c.getContext('2d');return ctx.getImageData(Math.floor(c.width*.55),Math.floor(c.height*410/750),1,1).data[0];
 });
 const opened=await intensity();await mode('build');await tap(500,410);
 const side=await redAt(535,507);
 await set('doorWidth',180);assert.ok(await redAt(535,507)>side+5,'Light should spread through the wider door');
 await p.selectOption('#access','closed');const closed=await intensity();
 console.log('Door light',opened,closed);assert.ok(opened>closed+6);
 await p.reload();assert.equal((await map()).routes[0].access,'closed');
 await tool('erase');await tap(500,220);assert.equal((await rooms()).length,1,await hint());assert.equal((await map()).routes.length,0);
 await click('#undo');await click('#redo');assert.equal((await rooms()).length,1);
 await tool('wall');await tap(600,0);await tap(600,260);await tap(820,260);await tap(820,750);
 assert.equal((await rooms()).length,2,await hint());
 await tool('corner');await drag(600,260,650,290);
 assert.ok((await rooms()).every(r=>r.roomPolygon.some(p=>Math.abs(p.x-62)<.01)),await hint());
 console.log('OK: partition, name, floors, openings, ray test, recovery, merge, corners');
 await act('new');await p.selectOption('#shape','draw');await click('#create');
 for(const [x,y] of [[0,0],[1000,0],[1000,400],[650,400],[650,750],[0,750]])await tap(x,y);
 await act('complete');
 assert.equal((await map()).nodes[0].interior.outline.length,6);
 await tool('window');await tap(795,400);
 await mode('lights');await p.selectOption('#period','day');await p.selectOption('#sunFrom','sw');
 assert.ok(await redAt(905,305)<220,'The opposite wing should cast a shadow');
 await p.selectOption('#sunFrom','s');
 assert.ok(await redAt(820,250)>245,'Unobstructed sun should reach the same room');
 await mode('build');
 await tool('wall');await drag(320,0,320,750);assert.equal((await rooms()).length,2,await hint());
 await mode('furnish');await click('[data-place=bookcase]');await tap(152,140);await act('fill');
 assert.equal((await floor()).items[0].length,303);
 await mode('build');await click('#newLevel');await click('#create');assert.equal((await read()).level,1);
 await mode('furnish');await act('stair');await tap(475,225);assert.equal((await read()).links.length,1,await hint());
 await drag(475,225,860,610);assert.ok(Math.abs((await read()).links[0].x-475)<2);
 await p.selectOption('#project','inn');assert.deepEqual(await read(),inn);
 const m=await page(true);await m.tap('[data-act=plus]');await m.tap('[data-act=plus]');
 assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#stage').scrollHeight>document.querySelector('#stage').clientHeight));
 await m.tap('[data-act=fit]');await m.tap('[data-mode=furnish]');await m.tap('[data-object="3"]');assert.equal(await m.inputValue('#length'),'160');
 assert.deepEqual(errors,[]);console.log('OK: custom L, shelf, linked landings, projects, mobile, offline');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

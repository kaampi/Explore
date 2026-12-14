/** node labs/mobellabbet-check.mjs with Playwright and Chromium */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const file=new URL('./mobellabbet.html',import.meta.url);
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
try{
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
  await page.goto(file.href);
  const select=id=>page.click('[data-type="'+id+'"]');
  const current=()=>page.locator('#preview metadata').evaluate(el=>JSON.parse(el.textContent));
  const artwork=()=>page.locator('#preview svg>g').evaluate(el=>el.outerHTML);
  const ids=await page.locator('#shelf button').evaluateAll(els=>els.map(e=>e.dataset.type));
  assert.equal(new Set(ids).size,10);
  const positions=()=>page.locator('[data-object]').evaluateAll(els=>els.map(el=>el.getAttribute('transform')));
  const start=await positions();
  const storageKey='kaampi.mobellabb.1';
  const roomState=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storageKey);
  const original=await roomState();
  assert.deepEqual((await current()).furnitureSizeMeters,{width:3.6,depth:.9});
  for(const [i,width,depth] of [[0,2.4,.65],[1,3,.8],[2,3.6,.9]]){
    await page.selectOption('#size',String(i));
    const meta=await current();
    assert.deepEqual(meta.furnitureSizeMeters,{width,depth});
    assert.equal(await page.textContent('#measure'),depth*100+' × '+width*100+' cm');
    await page.reload();
    assert.deepEqual(await current(),meta);
    assert.deepEqual(await positions(),start);
  }
  const old=structuredClone(original);
  old.items[4].y=old.items[5].y=352;
  [[126,51],[150,252],[66,174],[66,253],[209,419]].forEach(([x,y],i)=>Object.assign(old.items[i+7],{x,y}));
  delete old.items[8].size;
  const loadRoom=async data=>{
    await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[storageKey,data]);
    await page.reload();
  };
  await loadRoom(old);
  assert.deepEqual(await roomState(),original);
  old.items[8].x+=5;
  old.items[8].finish=2;
  await loadRoom(old);
  old.items[8].size=0;
  assert.deepEqual(await roomState(),old);
  await page.selectOption('#size','2');
  assert.deepEqual((await current()).furnitureSizeMeters,{width:3.6,depth:.9});
  await page.click('#undo');
  assert.deepEqual(await roomState(),old);
  await page.click('#reset');
  for(const id of ids){
    await select(id);
    const meta=await current();
    assert.equal(meta.asset,id);
    const art=await artwork();
    await page.click('#toggle');assert.notEqual(await artwork(),art);
    await page.click('#undo');assert.equal(await artwork(),art);
    await page.click('#variant');assert.notEqual(await artwork(),art);
    await page.selectOption('#wear','2');
    assert(await page.isDisabled('#toggle'));
    await page.selectOption('#wear','1');
    assert(await page.isEnabled('#toggle'));
    await page.click('#rotate');
    assert.equal((await current()).rotation,(meta.rotation+90)%360);
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
    const svg=await readFile(await download.path(),'utf8');
    const info=await page.evaluate(text=>{
      const xml=new DOMParser().parseFromString(text,'image/svg+xml');
      if(xml.querySelector('parsererror')||xml.querySelector('image,script,foreignObject'))return null;
      const root=xml.documentElement;
      return {meta:JSON.parse(root.querySelector('metadata').textContent),same:root.querySelector('g').isEqualNode(document.querySelector('#preview svg>g'))};
    },svg);
    assert.deepEqual(info.meta,await current());assert(info.same);
    await page.click('#reset');
  }
  await select('chest');
  await page.check('#toggle');
  await page.click('#night');
  const saved=await current();
  await page.reload();assert.deepEqual(await current(),saved);
  assert.equal(await page.getAttribute('#night','aria-pressed'),'true');
  await page.click('#duplicate');
  assert.equal((await positions()).length,start.length+1);
  await page.click('#remove');assert.equal((await positions()).length,start.length);
  await page.click('#undo');assert.equal((await positions()).length,start.length+1);
  await page.click('#reset');
  const box=await page.locator('#room').boundingBox();
  const point=(x,y)=>[box.x+x*box.width/760,box.y+y*box.height/500];
  await page.mouse.move(...point(647,313));await page.mouse.down();
  await page.mouse.move(...point(638,411),{steps:8});await page.mouse.up();
  assert.equal((await current()).asset,'chest');
  assert.notDeepEqual(await positions(),start);
  await page.click('#undo');assert.deepEqual(await positions(),start);
  await page.keyboard.press('ArrowDown');assert.notDeepEqual(await positions(),start);
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:800});
    await select('bed');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
    assert(await page.evaluate(()=>document.querySelector('#preview').getBoundingClientRect().bottom<=document.querySelector('#instances').getBoundingClientRect().top));
  }
  // Prove the catalogue can place a type that isn't present in the starter room.
  const extra=await browser.newPage();
  extra.setDefaultTimeout(4500);
  extra.on('pageerror',e=>errors.push(e.message));
  const source=await readFile(file,'utf8');
  const bench="register({id:'bench',type:'chair',name:'Bänk',w:100,h:32,action:'Beslag',draw:g=>plank(g,-49,-15,98,30,3)+(g.on?rivet(0,0):'')});";
  await extra.setContent(source.replace('const $=id=>',bench+'const $=id=>'));
  await extra.click('[data-type=bench]');
  assert.equal(await extra.textContent('#name'),'Bänk');
  assert.equal(await extra.textContent('#measure'),'100 × 32 cm');
  await extra.click('#rotate');
  assert.equal(await extra.textContent('#measure'),'32 × 100 cm');
  assert.equal(await extra.locator('[data-object]').count(),start.length+1);
  assert.deepEqual(errors,[]);
  console.log('10 assets, SVG round trips, controls, offline reload, drag, keyboard and layout passed.');
}finally{await browser.close()}

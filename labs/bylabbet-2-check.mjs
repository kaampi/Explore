/** node labs/bylabbet-2-check.mjs (Playwright, Chromium). Set BROWSER_CHANNEL for installed Chrome. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const url=new URL('./bylabbet-2.html',import.meta.url).href;
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
try{
  const page=await browser.newPage({viewport:{width:1366,height:858}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
  page.setDefaultTimeout(5000);
  await page.goto(url);
  const step=i=>page.click('[data-step="'+i+'"]');
  const story=()=>page.textContent('#story');
  const inn=await page.inputValue('#homes');
  assert.equal(await page.textContent('#name'),'Nyponrosen');
  // Compare rendered pixels with a small allowance for canvas rounding.
  const snap=()=>page.locator('#atlas').evaluate(canvas=>{
    const c=document.createElement('canvas');
    c.width=240;c.height=154;
    const ctx=c.getContext('2d');
    ctx.drawImage(canvas,0,0,c.width,c.height);
    return Array.from(ctx.getImageData(0,0,c.width,c.height).data);
  });
  const delta=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
  // Default inn on plan 17. These patches exclude the house, street and minimap.
  function patch(pixels,x,y,w,h){
    const values=[];
    for(let i=y;i<y+h;i++)values.push(...pixels.slice((i*240+x)*4,(i*240+x+w)*4));
    return values;
  }
  const tree=p=>patch(p,90,32,12,12);
  const fence=p=>patch(p,86,56,5,39);
  const neighbour=p=>patch(p,3,44,25,48);
  const first=await snap();
  await step(2);
  const aged=await snap();
  assert(await page.isHidden('#inspect'));
  assert(await page.isDisabled('#roof'));
  await step(1);
  const burnt=await snap();
  assert(delta(burnt,first)>1,'Fire should change the building');
  assert(delta(tree(burnt),tree(first))>12,'Tree should show fire damage');
  assert(delta(fence(burnt),fence(first))>10,'Fence should break');
  assert(delta(tree(burnt),tree(aged))>12,'Greenery should return');
  for(const image of [burnt,aged]){
    assert(delta(neighbour(first),neighbour(image))<.1,'Next garden must not change');
  }
  await step(0);
  assert(delta(await snap(),first)<.1,'The original view should be restored');
  await step(1);
  const clickAt=async(x,y)=>{
    const box=await page.locator('#atlas').boundingBox();
    await page.mouse.click(box.x+x*box.width,box.y+y*box.height);
  };
  await clickAt(.522,.649);
  assert.match(await story(),/mässingsnyckel/);
  await step(2);
  assert(await page.isVisible('#inspect'));
  await page.click('#inspect');
  assert.match(await story(),/gästboken/);
  await page.reload();
  assert.match(await story(),/gästboken/);
  await step(3);
  assert.match(await story(),/Samma rum/);
  await page.selectOption('#roof','Halm');
  await step(0);
  assert.equal(await page.inputValue('#roof'),'Tegel');
  await step(3);
  assert.equal(await page.inputValue('#roof'),'Halm');
  const day=await snap();
  assert(delta(fence(day),fence(first))<6,'Rebuilding should repair the fence');
  assert(delta(neighbour(first),neighbour(day))<.1,'Rebuilding must leave the neighbour alone');
  await page.click('[data-light="1"]');
  assert(delta(await snap(),day)>10,'Evening light should affect the map');
  await page.click('#next');
  await step(2);
  assert(await page.isHidden('#inspect'));
  await page.click('#prev');
  assert.equal(await page.inputValue('#roof'),'Halm');
  await page.selectOption('#homes','1');
  await step(1);
  assert(await page.isHidden('#inspect'));
  await page.selectOption('#homes',inn);
  assert.match(await story(),/Samma rum/);
  await page.check('#plots');
  for(const [stage,count] of [14,30,50].entries()){
    await page.click('[data-stage="'+stage+'"]');
    assert.equal(await page.locator('#homes option').count(),count);
    assert.equal(await page.inputValue('#homes'),inn);
    assert.equal(await page.inputValue('#roof'),'Halm');
  }
  await page.selectOption('#homes','1');
  assert.equal(await page.getAttribute('[data-step="1"]','aria-pressed'),'true');
  await page.click('#zoom');
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
    assert(await page.locator('#atlas').isVisible());
  }
  const offline=await browser.newPage();
  offline.setDefaultTimeout(5000);
  offline.on('pageerror',err=>errors.push(err.message));
  await offline.addInitScript(()=>Object.defineProperty(window,'localStorage',{get:()=>{throw new Error('unavailable')}}));
  await offline.goto(url);
  await offline.click('[data-step="1"]');
  await offline.click('#inspect');
  await offline.click('#next');
  await offline.click('#prev');
  assert.match(await offline.textContent('#story'),/mässingsnyckel/);
  assert.deepEqual(errors,[]);
  console.log('Story, time of day, lots, roofs, persistence, offline fallback, viewports passed.');
}finally{
  await browser.close();
}

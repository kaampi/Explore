/** Run with node labs/bylabbet-check.mjs. No browser or dependencies required. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('./bylabbet.html', import.meta.url),'utf8');
const src=html.split('<script>')[1].split('</script>')[0];
const {plan,overlaps,contains,corners,strips,dist,local,W,H}=runInNewContext(
  src.slice(src.indexOf('function randomSource'),src.indexOf('function paint('))+
  '({plan,overlaps,contains,corners,strips,dist,local,W,H})', {Math}
);
assert.deepEqual(plan(17),plan(17));
assert.notDeepEqual(plan(17),plan(18));
for(const seed of [...Array.from({length:100},(_,i)=>i+1),1777,9999]){
  const m=plan(seed);
  const wet=strips(m.river,64);
  const edges=m.roads.flatMap(r=>strips(r.line,r.w));
  const barriers=[...wet,...edges,...m.squares];
  for(const [stage,target] of [14,30,50].entries()){
    const current=m.lots.filter(b=>b.stage<=stage);
    assert.equal(current.length,target,'Count at '+seed+'/'+stage);
    assert(current.some(b=>b.role==='Värdshus'&&b.street==='Brunnstorget'));
    assert.equal(current.some(b=>b.street==='Brotorget'),stage===2);
    const routes=m.roads.filter(s=>s.stage<=stage);
    const reached=new Set([routes[0]]);
    for(let i=0;i<routes.length;i++)for(const road of routes)
      if([...reached].some(s=>s.line.some(p=>road.line.some(q=>dist(p,q)<.001))))reached.add(road);
    assert.equal(reached.size,routes.length,'Street connection');
  }
  for(const [i,b] of m.lots.entries()){
    const why='House '+b.id+' seed '+seed;
    assert(corners(b).every(([x,y])=>x>=0&&x<=W&&y>=0&&y<=H),why);
    assert(corners(b.house).every(p=>contains(b,p)),why);
    assert(!barriers.some(q=>overlaps(b,q)),why);
    assert(!m.lots.slice(0,i).some(q=>overlaps(b,q)),why);
    const route=m.roads.find(s=>s.name===b.street&&s.stage<=b.stage);
    const front=route?strips(route.line,route.w):m.squares.filter(s=>s.name===b.street&&s.stage<=b.stage);
    assert(front.some(o=>contains(o,b.anchor,.001)),why);
    const [side,forward]=local(b.house,b.anchor);
    assert(Math.abs(side)<.001&&forward>b.house.h/2,why);
    for(let step=1;step<10;step++){
      const point=b.door.map((v,k)=>v+(b.anchor[k]-v)*step/10);
      assert(!m.lots.some(q=>q!==b&&contains(q,point)),why);
      assert(!wet.some(q=>contains(q,point)),why);
    }
  }
}
console.log('102 layouts passed at all three stages.');

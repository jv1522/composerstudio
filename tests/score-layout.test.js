import test from 'node:test';
import assert from 'node:assert/strict';
import {stackSystems,flowPrintSystems,fitScoreSize,scoreViewportHeight} from '../dist/score-layout.js';

test('staff spacing follows measured content, including dots and return directions',()=>{
  const bounds=[{y:180,height:110},{y:800,height:190},{y:1600,height:135}];
  const layout=stackSystems(bounds);
  assert.deepEqual(layout.systems.map(row=>row.top),[128,258,468]);
  assert.equal(layout.height,639);
  layout.systems.forEach((row,index)=>assert.equal(bounds[index].y+row.translateY,row.top));
  for(let index=1;index<layout.systems.length;index++){
    const previous=layout.systems[index-1],current=layout.systems[index];
    assert.equal(current.top-previous.top-previous.height,20);
  }
});

test('staff placement accepts ledger lines above zero and rejects invalid measurements',()=>{
  assert.equal(stackSystems([{y:-35,height:210}],{top:90}).systems[0].translateY,125);
  assert.deepEqual(stackSystems([]),{systems:[],height:164});
  for(const box of [{y:NaN,height:100},{y:10,height:-1},{y:0,height:Infinity}])assert.throws(()=>stackSystems([box]),/measure a staff/);
});

test('print flows tightly cropped whole staves without page-sized wrappers or section gaps',()=>{
  const bounds=Array.from({length:16},(_,index)=>({y:200+index*400,height:index%3===0?210:125}));
  const systems=flowPrintSystems(bounds);
  assert.equal(systems.length,bounds.length);
  assert.deepEqual(systems.map(system=>system.index),bounds.map((_,index)=>index));
  systems.forEach((system,index)=>{
    assert.equal(bounds[index].y+system.translateY,4);
    assert.equal(system.height,bounds[index].height+8);
    assert.equal(bounds[index].y+bounds[index].height+system.translateY,system.height-4);
  });
  assert.equal(flowPrintSystems([{y:10000,height:75}])[0].height,83);
  assert.equal(flowPrintSystems([{y:-35,height:210}])[0].translateY,39);
  assert.deepEqual(flowPrintSystems([]),[]);
  for(const box of [{y:NaN,height:100},{y:10,height:-1},{y:0,height:Infinity}])assert.throws(()=>flowPrintSystems([box]),/measure a staff/);
});

test('short scores fit the available view while long scores keep readable width',()=>{
  const short=fitScoreSize(1000,650,800,500);
  assert.equal(short.height,500);
  assert.equal(short.scrollY,false);
  assert.equal(short.scrollX,false);
  const wide=fitScoreSize(1000,2400,1400,800);
  assert.equal(wide.width,1400);
  assert.equal(wide.scrollY,true);
  const wideShort=fitScoreSize(1000,650,1400,600);
  assert.equal(wideShort.height,600);
  assert.equal(wideShort.scrollY,false);
  const long=fitScoreSize(1000,2400,800,600);
  assert.equal(long.width,800);
  assert.equal(long.scrollY,true);
  assert.equal(long.scrollX,false);
  assert.equal(fitScoreSize(1000,200,1400,800).scale,1.4);
});

test('narrow previews scroll horizontally instead of shrinking notation excessively',()=>{
  const narrow=fitScoreSize(1800,1600,375,500);
  assert.equal(narrow.scale,.56);
  assert.equal(narrow.scrollX,true);
  assert.equal(narrow.scrollY,true);
  for(const width of [0,-1,NaN,Infinity])assert.equal(fitScoreSize(width,600,800,500).scale,0);
});

test('the score viewport fills the screen without the old tall-screen height cap',()=>{
  assert.equal(scoreViewportHeight(900,200,28),660);
  assert.equal(scoreViewportHeight(1600,200,28),1360);
  assert.equal(scoreViewportHeight(800,1200,28),320);
  assert.equal(scoreViewportHeight(900,-50,28),844);
});

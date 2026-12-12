import test from 'node:test';
import assert from 'node:assert/strict';
import {compileScore} from '../dist/core.js';
import {mergeTokens,splitOptions,splitTokens,tokensOf} from '../dist/note-editing.js';
const base={title:'t',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara'};
test('dragging across repeated notes joins them and rejects different notes',()=>{
  const input='sa sa sa sa | sa ri';
  const {events}=compileScore({...base,input});
  assert.deepEqual(mergeTokens(tokensOf(input),events,0,4),['sa:5','ri']);
  assert.equal(mergeTokens(tokensOf(input),events,4,5),null);
});
test('a long note offers splits that keep its total length',()=>{
  const options=splitOptions(16);
  assert.ok(options.some(parts=>parts.join()==='8,8')&&options.every(parts=>parts.reduce((a,b)=>a+b)===16));
  assert.ok(splitOptions(4).some(parts=>parts.join()==='2,2')&&splitOptions(4).some(parts=>parts.length===8&&parts.every(part=>part===.5)));
  assert.deepEqual(splitOptions(6).length>0,true);
  assert.deepEqual(splitTokens(['sa:4','ri'],0,[8,8]),['sa:2','sa:2','ri']);
});
import {displayTokens,shiftTokenOctave} from '../dist/core.js';
test('octave dots replace (+n) in the text box and still compile',()=>{
  const shown=displayTokens('sa(+1) ri#(-2):2 ga');
  assert.notEqual(shown,'sa(+1) ri#(-2):2 ga');
  const events=compileScore({...base,input:shown}).events;
  assert.deepEqual(events.map(e=>[e.swara,e.octaveShift,!!e.accidental]),[['sa',1,false],['ri',-2,true],['ga',0,false]]);
  assert.equal(displayTokens(shiftTokenOctave('sa',1)),shiftTokenOctave('sa(+1)',0));
  assert.equal(shiftTokenOctave(shiftTokenOctave('sa',1),-1),'sa');
  assert.equal(shiftTokenOctave('rest',1),null);
});

import {setHairpin,setSlur} from '../dist/note-editing.js';
test('thirty-second notes compile and a hairpin marks a loudness ramp',()=>{
  const score=compileScore({...base,input:'sa:0.125 ri:0.125 ga:0.75 ma:3'});
  assert.equal(score.events[0].units,.5);assert.equal(score.measures[0][0].duration.type,'32nd');
  const swell=compileScore({...base,input:'sa< ri ga ma!'});
  assert.deepEqual(swell.hairpins,[{type:'cresc',from:0,to:3}]);
  assert.ok(swell.events[3].vol>swell.events[0].vol);
  assert.deepEqual(setHairpin(['sa:2','ri','|','ga'],0,2,'dim'),['sa:2>','ri','|','ga!']);
  assert.deepEqual(setHairpin(['sa:2>','ri','|','ga!'],0,2,null),['sa:2','ri','|','ga']);
  assert.deepEqual(splitTokens(['sa:1<'],0,[.5,.5]),['sa:0.125<','sa:0.125']);
});
test('slur marks parse, flag legato notes and survive edits',()=>{
  const score=compileScore({...base,input:'sa{ ri(+1) ga}'});
  assert.deepEqual(score.slurs,[{from:0,to:2}]);
  assert.deepEqual(score.events.map(e=>!!e.legato),[true,true,false]);
  assert.deepEqual(setSlur(['sa','ri','|','ga'],0,2,true),['sa{','ri','|','ga}']);
  assert.deepEqual(setSlur(['sa{','ri','|','ga}'],0,2,false),['sa','ri','|','ga']);
  assert.deepEqual(setHairpin(['sa{','ri}'],0,1,'cresc'),['sa<{','ri}!']);
  assert.deepEqual(splitTokens(['sa:1{}'],0,[.5,.5]),['sa:0.125{','sa:0.125}']);
});

test('formatted text with notes tied across bars still compiles',async()=>{
  const {compileScore}=await import('../dist/core.js');
  const {formatLines}=await import('../dist/note-text.js');
  const {emptyArrangement}=await import('../dist/arrangement.js');
  const base={title:'t',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',barsPerLine:'2',inputNotation:'swara',composerName:'',arrangement:emptyArrangement()};
  const input='sa:6 ni:2 sa dha:2 pa ma ga:2 ma dha:6 dha ni';
  const score=compileScore({...base,input});
  for(const width of [0,30,200]){
    const text=formatLines(input,score,width);
    assert.ok(text.includes('|'));
    const again=compileScore({...base,input:text});
    assert.equal(again.totalUnits,score.totalUnits);
    assert.equal(again.events.length,score.events.length);
  }
});

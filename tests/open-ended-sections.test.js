import test from 'node:test';
import assert from 'node:assert/strict';
import {compileScore,toMusicXML,toMIDI} from '../dist/core.js';
import {scoreNotation} from '../dist/arrangement.js';
import {CompositionLibrary} from '../dist/composition-library.js';
const base={title:'Open ending',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',barsPerLine:2,input:'sa:4 ri:4 ga:4 ma:4 pa:4'};
const plan=endBar=>({enabled:true,sections:[{id:'section-tail',name:'Remaining music',startBar:3,endBar,plays:1}],order:['section-tail']});
const compile=(arrangement,extra={})=>compileScore({...base,...extra,arrangement});

test('missing or blank Last bar includes every subsequent bar and note',()=>{
  for(const endBar of [undefined,null,'','   ']){
    const arrangement=plan(endBar),before=JSON.stringify(arrangement),score=compile(arrangement),notation=scoreNotation(score);
    assert.equal(score.arrangement.sections[0].endBar,5);
    assert.equal(score.arrangement.sections[0].openEnded,true);
    assert.deepEqual(score.performance.events.map(note=>note.pitch.midi),[66,67,69]);
    assert.deepEqual(notation.measures.map(measure=>measure.sourceIndex),[2,3,4]);
    assert.equal(JSON.stringify(arrangement),before,'compilation does not change the saved plan');
  }
});
test('an open ending grows when new notes are appended, even after recompilation and JSON round trip',()=>{
  const first=compile(plan(''));
  const restored=JSON.parse(JSON.stringify(first.arrangement));
  const extended=compile(restored,{input:base.input+' dha:4 ni:4 sa(+1):4'});
  assert.equal(extended.arrangement.sections[0].endBar,8);
  assert.deepEqual(extended.performance.events.map(note=>note.pitch.midi),[66,67,69,71,73,74]);
  assert.equal(scoreNotation(extended).measures.length,6);
});
test('open-ended repeats and exports keep the complete tail, including a padded final bar',()=>{
  const arrangement=plan(null);arrangement.sections[0].plays=2;
  const score=compile(arrangement,{input:'sa:4 ri:4 ga:4 ma:1'});
  assert.equal(score.performance.measures.length,4);
  assert.deepEqual(score.performance.events.filter(note=>!note.rest).map(note=>note.pitch.midi),[66,67,66,67]);
  assert.equal(score.performance.totalUnits,64);
  assert.equal((toMusicXML(score).match(/<measure number=/g)||[]).length,4);
  const midi=toMIDI(score);assert.ok(midi.some((byte,index)=>byte===144&&midi[index+1]===67));
});
test('named composition saves retain the open ending for later additions',()=>{
  const values=new Map(),library=new CompositionLibrary({getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)});
  const saved=library.save({...base,arrangement:compile(plan(null)).arrangement});
  const reopened=library.read().compositions.find(item=>item.id===saved.id).score;
  const score=compileScore({...reopened,input:reopened.input+' dha:4'});
  assert.equal(score.arrangement.sections[0].endBar,6);
  assert.equal(score.performance.events.at(-1).pitch.midi,71);
});
test('an explicit Last bar stays fixed and invalid or overlapping ranges still fail clearly',()=>{
  const fixed=compile(plan(4));assert.equal(fixed.performance.measures.length,2);assert.equal(fixed.arrangement.sections[0].openEnded,undefined);
  const closed={...compile(plan('')).arrangement,sections:[{...compile(plan('')).arrangement.sections[0],endBar:3,openEnded:false}]};
  assert.equal(compile(closed).performance.measures.length,1);
  for(const endBar of [0,-1,2,1.5,99,'wrong'])assert.throws(()=>compile(plan(endBar)),/bar/);
  const overlap=plan('');overlap.sections.push({id:'section-overlap',name:'Another section',startBar:4,endBar:5,plays:1});
  assert.throws(()=>compile(overlap),/overlap/);
});

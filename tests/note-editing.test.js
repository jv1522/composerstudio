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
  assert.deepEqual(splitOptions(4),[]);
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

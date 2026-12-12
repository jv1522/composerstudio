import test from 'node:test';
import assert from 'node:assert/strict';
import {compileScore,toMusicXML,toMIDI} from '../dist/core.js';
import {emptyArrangement,sectionsFromLines,playOrderText} from '../dist/arrangement.js';
const base={title:'Section study',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'240',labels:'swara',barsPerLine:1,input:'sa:4 ri:4 ga:4'};
const compile=config=>compileScore({...base,...config});
const section=(id,name,bar,plays=1)=>({id,name,startBar:bar,endBar:bar,plays});
const plan={enabled:true,sections:[section('section-p','Pallavi',1,2),section('section-a','Anupallavi',2),section('section-c','Charanam 1',3)],order:['section-p','section-a','section-p','section-c','section-p']};
test('each staff line can become a named section without altering the written notes',()=>{
  const score=compile({input:'sa:4 ri:4 ga:4 ma:4 pa:4',barsPerLine:2});
  const arrangement=sectionsFromLines(score.measures,2);
  assert.deepEqual(arrangement.sections.map(s=>[s.name,s.startBar,s.endBar]),[['Pallavi',1,2],['Anupallavi',3,4],['Charanam 1',5,5]]);
  assert.deepEqual(compile({...base,arrangement:sectionsFromLines(compile().measures,1)}).events,compile().events);
});
test('repeat counts and future returns produce a finite exact performance',()=>{
  const score=compile({arrangement:plan});
  assert.deepEqual(score.performance.events.map(e=>e.pitch.midi),[62,62,64,62,62,66,62,62]);
  assert.deepEqual(score.performance.events.map(e=>e.start),[0,16,32,48,64,80,96,112]);
  assert.equal(score.performance.totalUnits,128);assert.equal(score.performance.measures.length,8);
  assert.equal(score.measures.length,3);
  assert.equal(playOrderText(score.arrangement),'Pallavi ×2 · Anupallavi · Pallavi ×2 · Charanam 1 · Pallavi ×2');
});
test('adjacent visits retrigger held notes while ties within a visit stay continuous',()=>{
  const source=compile({input:'sa:8 ga:4'});
  const arrangement={enabled:true,sections:[{id:'section-hold',name:'Held line',startBar:1,endBar:2,plays:2}],order:['section-hold']};
  const full=compile({input:'sa:8 ga:4',arrangement});
  assert.deepEqual(full.performance.events.map(e=>e.units),[32,32]);
  assert.ok(full.performance.measures[0].notes[0].tieOut);assert.ok(full.performance.measures[1].notes[0].tieIn);
  const clipped=compile({input:'sa:8 ga:4',arrangement:{...arrangement,sections:[{...arrangement.sections[0],startBar:2,endBar:2}]}});
  assert.deepEqual(clipped.performance.events.map(e=>e.units),[16,16]);
  assert.equal(clipped.performance.measures[0].notes[0].tieIn,false);
  assert.equal(clipped.performance.measures[0].notes[0].tieOut,false);
  assert.equal(clipped.performance.measures[0].notes[0].first,true);
  assert.ok(source.measures[1][0].tieIn,'the original notation is not mutated');
});
test('rests and incomplete final bars keep their exact length on every visit',()=>{
  const arrangement={enabled:true,sections:[section('section-r','Rest study',1,2)],order:['section-r']};
  const score=compile({input:'sa:1 rest:1',arrangement});
  assert.equal(score.padding,8);assert.equal(score.performance.totalUnits,32);
  assert.deepEqual(score.performance.events.map(e=>[e.rest,e.units]),[[false,4],[true,4],[true,8],[false,4],[true,4],[true,8]]);
});
test('disabling sections restores the complete original sequence',()=>{
  const score=compile({arrangement:{...plan,enabled:false}});
  assert.deepEqual(score.performance.events.map(e=>e.pitch.midi),[62,64,66]);
  assert.equal(score.performance.totalUnits,48);assert.deepEqual(compile().arrangement,emptyArrangement());
  assert.doesNotThrow(()=>compile({arrangement:{enabled:false,sections:[section('section-p','',9)],order:['section-p']}}));
});
test('invalid references, overlaps, ranges and repeats fail clearly',()=>{
  for(const bad of [
    {...plan,order:['section-missing']},
    {...plan,order:[]},
    {...plan,sections:[section('section-p','Pallavi',1,0)]},
    {...plan,sections:[section('section-p','Pallavi',4)]},
    {...plan,sections:[section('section-p','Pallavi',1),section('section-a','Anupallavi',1)]},
    {...plan,sections:[section('section-p','',1)]}
  ])assert.throws(()=>compile({arrangement:bad}));
});
test('MusicXML unfolds every visit, preserving labels, pitches and bar lengths',()=>{
  const xml=toMusicXML(compile({arrangement:plan}));
  assert.equal((xml.match(/<measure number=/g)||[]).length,8);
  assert.equal((xml.match(/<rehearsal>A<\/rehearsal>/g)||[]).length,6);
  assert.match(xml,/<rehearsal>C<\/rehearsal>/);
  assert.doesNotMatch(xml,/Pallavi|Anupallavi|Charanam|visit|pass [0-9]/i);
  assert.deepEqual([...xml.matchAll(/<step>([A-G])<\/step>/g)].map(m=>m[1]),['D','D','E','D','D','F','D','D']);
  assert.equal((xml.match(/<duration>32<\/duration>/g)||[]).length,8);
});
function midiNoteOns(bytes){
  let offset=22,tick=0;const notes=[];
  const vlq=()=>{let value=0,b;do{b=bytes[offset++];value=(value<<7)|(b&127);}while(b&128);return value;};
  while(offset<bytes.length){tick+=vlq();const status=bytes[offset++];if(status===255){offset++;const length=vlq();offset+=length;}else if((status&240)===192||(status&240)===208)offset++;else{const pitch=bytes[offset++],velocity=bytes[offset++];if((status&240)===144&&velocity>0)notes.push([pitch,tick]);}}
  return notes;
}
test('MIDI follows the same repeat and return sequence as live playback',()=>{
  assert.deepEqual(midiNoteOns(toMIDI(compile({arrangement:plan}))),[[62,0],[62,1920],[64,3840],[62,5760],[62,7680],[66,9600],[62,11520],[62,13440]]);
});

import {formatLines} from '../dist/note-text.js';
import {sectionsFromParagraphs} from '../dist/arrangement.js';
import {tokensOf,joinTokens,setSlur} from '../dist/note-editing.js';
test('a blank line starts a section; single newlines do not',()=>{
  const text='sa ri ga ma\npa dha ni sa\n\nsa ni dha pa\nma ga ri sa';
  const score=compile({...base,input:text});
  const {sections}=sectionsFromParagraphs(text,score);
  assert.deepEqual(sections.map(s=>[s.startBar,s.endBar]),[[1,2],[3,4]]);
  assert.equal(sectionsFromParagraphs('sa ri ga ma\npa dha ni sa',compile({...base,input:'sa ri ga ma pa dha ni sa'})).sections.length,1);
  assert.equal(formatLines(text,score,0).split('\n\n').length,2);
  assert.equal(joinTokens(tokensOf(text)),'sa ri ga ma pa dha ni sa\n\nsa ni dha pa ma ga ri sa');
});
test('marking notes in a multi-section score keeps the blank line and compiles',()=>{
  const text='sa ri ga ma\n\nni sa dha pa';
  const out=joinTokens(setSlur(tokensOf(text),4,5,true));
  assert.equal(out,'sa ri ga ma\n\nni{ sa} dha pa');
  compile({...base,input:out});
});

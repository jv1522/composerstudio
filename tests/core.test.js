import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {SWARAS,KEYS,pitchFor,compileScore,toMusicXML,toMIDI,vexDuration,layoutRows,noteLabel,dottedLabelText} from '../dist/core.js';
const base={title:'Test',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',input:'sa ri ga ma pa dha ni sa(+1)'};
const compile=overrides=>compileScore({...base,...overrides});
test('sheet labels use octave shifts while preserving the input pitches',()=>{
  const score=compile({input:'sa sa(+1) sa(+2) ri(-1) ga(-2) ni rest'});
  assert.deepEqual(score.events.map(event=>event.octaveShift),[0,1,2,-1,-2,0,0]);
  assert.deepEqual(score.events.slice(0,6).map(event=>noteLabel(event)),[
    {text:'sa',octaveShift:0},{text:'sa',octaveShift:1},{text:'sa',octaveShift:2},
    {text:'ri',octaveShift:-1},{text:'ga',octaveShift:-2},{text:'ni',octaveShift:0}
  ]);
  assert.deepEqual(noteLabel(score.events[2],'western'),{text:'D',octaveShift:2});
  assert.deepEqual(noteLabel(score.events[5],'western'),{text:'C♯',octaveShift:0});
  assert.equal(noteLabel(score.events[6]),null);assert.equal(noteLabel(score.events[0],'none'),null);
  assert.deepEqual(score.events.slice(0,6).map(event=>event.pitch.midi),[62,74,86,52,42,73]);
});
test('MusicXML labels contain upper/lower dots rather than octave suffixes',()=>{
  const score=compile({input:'sa(+1) sa(+2) ri(-1) ga(-2)'});
  assert.deepEqual(score.events.map(event=>dottedLabelText(event)),['sa\u0307','sa\u0308','ri\u0323','ga\u0324']);
  const xml=toMusicXML(score);assert.match(xml,/<text>sa\u0307<\/text>/);assert.match(xml,/<text>ga\u0324<\/text>/);assert.doesNotMatch(xml,/\(\+1\)|\(-2\)/);
  assert.doesNotMatch(toMusicXML({...score,labels:'none'}),/<lyric>/);
});
test('bar layout honors the selected count and retains a short final line',()=>{
  const score=compile({input:'sa:4 ri:4 ga:4 ma:4 pa:4',barsPerLine:'4'});
  const rows=layoutRows(score.measures,score.barsPerLine);
  assert.deepEqual(rows.map(row=>row.length),[4,1]);
  assert.deepEqual(rows.flat().map(bar=>bar.index),[0,1,2,3,4]);
  assert.deepEqual(rows.flat().map(bar=>bar.notes),score.measures);
  assert.equal(compile().barsPerLine,2);
});
test('dense bars keep the selected layout and every supported count is accepted',()=>{
  const score=compile({duration:'0.25',input:Array(80).fill('sa').join(' ')});
  assert.deepEqual(layoutRows(score.measures,4).map(row=>row.length),[4,1]);
  for(let count=1;count<=8;count++)assert.equal(compile({barsPerLine:String(count)}).barsPerLine,count);
  for(const count of [0,9,2.5,'bad'])assert.throws(()=>compile({barsPerLine:count}));
});
test('MusicXML carries chosen system and page breaks without changing the music',()=>{
  const input=Array(17).fill('sa:4').join(' '),score=compile({input,barsPerLine:4});
  const xml=toMusicXML(score);
  assert.match(xml,/<measure number="5"><print new-system="yes"\/>/);
  assert.match(xml,/<measure number="17"><print new-page="yes"\/>/);
  assert.equal((xml.match(/new-system="yes"/g)||[]).length,3);
  assert.deepEqual(score.events,compile({input,barsPerLine:1}).events);
});
test('D scale uses the supplied pitches and ascending octave placement',()=>{
  const score=compile();assert.deepEqual(score.events.map(e=>e.pitch.name+e.pitch.octave),['D4','E4','F#4','G4','A4','B4','C#5','D5']);assert.deepEqual(score.events.map(e=>e.pitch.midi),[62,64,66,67,69,71,73,74]);
});
test('positive and negative octave shifts move exactly twelve semitones',()=>{
  const score=compile({input:'sa(+2) ri(-1) ni(+3)'});assert.deepEqual(score.events.map(e=>e.pitch.midi),[86,52,109]);assert.equal(score.events[0].pitch.octave,6);
});
test('all tonic scales transpose the fixed interval pattern',()=>{
  for(const key of Object.keys(KEYS)){
    const pitches=SWARAS.map(s=>pitchFor(s,0,key,4));assert.deepEqual(pitches.map(p=>p.midi-pitches[0].midi),[0,2,4,5,7,9,11]);
  }
  assert.equal(pitchFor('ma',0,'F#',4).name,'B');assert.deepEqual(pitchFor('ni',0,'F#',4),{name:'E#',octave:5,midi:77,step:'E',alter:1,vexKey:'e#/5'});
  assert.equal(pitchFor('ri',0,'B',4).octave,5);
});
test('case-insensitive short aliases and optional bars parse',()=>{
  const score=compile({input:'S R G M | P D N S(+1) ||'});assert.equal(score.events.length,8);assert.equal(score.measures.length,2);
});
test('length overrides, fractions, dotted notes, and rests are exact',()=>{
  const score=compile({input:'sa:1.5 ri:1/2 rest:2'});assert.equal(score.padding,0);assert.deepEqual(score.events.map(e=>e.units),[6,2,8]);assert.equal(score.measures[0][0].duration.dot,true);assert.equal(score.measures[0][2].rest,true);
});
test('time signature denominator changes bar capacity, not duration syntax',()=>{
  const score=compile({meter:'6/8',duration:'0.5',input:'sa ri ga ma pa dha'});assert.equal(score.barUnits,12);assert.equal(score.measures.length,1);assert.equal(score.padding,0);
});
test('long notes tie over bar lines and final bars are padded with rests',()=>{
  const score=compile({meter:'3/4',input:'sa:4 ri'});assert.equal(score.measures.length,2);assert.equal(score.padding,4);assert.ok(score.measures[0][0].tieOut);assert.ok(score.measures[1][0].tieIn);assert.equal(score.measures[1].at(-1).padding,true);assert.equal(score.events.length,2);
  for(const bar of score.measures)assert.equal(bar.reduce((sum,n)=>sum+n.units,0),12);
});
test('every generated bar has the correct duration across supported meters',()=>{
  for(const meter of ['2/2','4/4','3/4','6/8','7/8','5/16']){
    const score=compile({meter,input:'sa:0.25 ri:0.75 ga:1.5 ma:3 pa:5 dha:0.5 ni:2'});
    for(const bar of score.measures)assert.equal(bar.reduce((sum,n)=>sum+n.units,0),score.barUnits);
  }
});
test('invalid swaras, octaves, rhythms and bar lines have useful errors',()=>{
  for(const input of ['ga1','hello','sa(+20)','sa:0','sa:1/0','sa:0.3','sa ri | ga ma','|'])assert.throws(()=>compile({input}));
  assert.throws(()=>compile({meter:'4/3'}));assert.throws(()=>compile({tempo:'0'}));assert.throws(()=>compile({input:''}));
});
test('MusicXML preserves pitches, duration, key, swaras and ties',()=>{
  const xml=toMusicXML(compile({title:'A < B & C',input:'ga:5 rest:1'}));assert.match(xml,/<work-title>A &lt; B &amp; C<\/work-title>/);assert.match(xml,/<step>F<\/step><alter>1<\/alter><octave>4<\/octave>/);assert.match(xml,/<fifths>2<\/fifths>/);assert.match(xml,/<tie type="start"\/>/);assert.match(xml,/<tie type="stop"\/>/);assert.match(xml,/<text>ga<\/text>/);assert.match(xml,/<rest\/>/);
});
test('MIDI contains exact pitch and note length with a valid header and track length',()=>{
  const midi=toMIDI(compile({input:'sa:2 rest:1 sa(+1)'}));assert.equal(new TextDecoder().decode(midi.slice(0,4)),'MThd');assert.equal(new DataView(midi.buffer).getUint32(18),midi.length-22);assert.ok(midi.some((b,i)=>b===144&&midi[i+1]===62));assert.ok(midi.some((b,i)=>b===144&&midi[i+1]===74));assert.deepEqual([...midi.slice(-3)],[255,47,0]);
});
test('engraving voices fill each bar, including dotted notes and dotted rests',()=>{
  const context={module:{exports:{}},exports:{},console};vm.runInNewContext(readFileSync(new URL('../dist/vendor/vexflow.js',import.meta.url),'utf8'),context);const VF=context.module.exports.Flow;
  for(const meter of ['4/4','3/4','6/8','5/16']){
    const score=compile({meter,input:'sa(+2):4 ri(-1):0.5 rest:0.5 ga:1.5'});
    for(const measure of score.measures){
      const notes=measure.map(part=>new VF.StaveNote({keys:[part.rest?'b/4':part.pitch.vexKey],duration:vexDuration(part)}));
      const voice=new VF.Voice({num_beats:score.numerator,beat_value:score.denominator}).addTickables(notes);
      assert.ok(voice.isComplete(),`${meter} voice must be complete`);
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {KEYS,compileScore,convertInputNotation,transposeScore,pitchFor,noteLabel,toMusicXML,toMIDI} from '../dist/core.js';

const base={title:'Transposition study',composerName:'Test composer',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',barsPerLine:4,labels:'swara',input:'sa:1.5 ri:1/2 rest:1 ga |\nma:4 pa(+1):2 dha(-1):1.5 ni:1/2'};
const withoutPitch=({pitch,...event})=>event;

test('every key transposes every input system with identical degrees, timing, and octave marks',()=>{
  for(const source of Object.keys(KEYS))for(const inputNotation of ['swara','solfege','western']){
    const config={...base,key:source,inputNotation,input:convertInputNotation(base.input,'swara',inputNotation,source)};
    const snapshot=structuredClone(config),original=compileScore(config);
    for(const target of Object.keys(KEYS)){
      const score=transposeScore(config,target),shift=pitchFor('sa',0,target).midi-pitchFor('sa',0,source).midi;
      assert.deepEqual(score.events.map(withoutPitch),original.events.map(withoutPitch));
      assert.deepEqual(score.measures.map(bar=>bar.map(withoutPitch)),original.measures.map(bar=>bar.map(withoutPitch)));
      for(const [index,note]of score.events.entries()){
        const before=original.events[index];
        if(!note.rest)assert.equal(note.pitch.midi,before.pitch.midi+shift);
        for(const labels of ['swara','solfege'])assert.deepEqual(noteLabel(note,labels),noteLabel(before,labels));
      }
      if(inputNotation!=='western')assert.equal(score.input,config.input);
      assert.equal(score.key,target);assert.equal(score.composerName,base.composerName);
      assert.equal(score.tempo,original.tempo);assert.equal(score.padding,original.padding);
    }
    assert.deepEqual(config,snapshot,'transposition must not change the source composition');
  }
});

test('transposition preserves held notes, open-ended sections, repeats, and performance order',()=>{
  const config={...base,input:'sa:8 ri:4 rest:2 ga(-1):2',arrangement:{enabled:true,sections:[
    {id:'section-a',name:'Pallavi',startBar:1,endBar:2,plays:2},
    {id:'section-b',name:'Anupallavi',startBar:3,endBar:null,plays:1}
  ],order:['section-a','section-b','section-a']}};
  const before=compileScore(config),after=transposeScore(config,'G');
  assert.deepEqual(after.arrangement,before.arrangement);
  assert.deepEqual(after.performance.events.map(withoutPitch),before.performance.events.map(withoutPitch));
  assert.equal(after.performance.totalUnits,before.performance.totalUnits);
  assert.deepEqual(after.performance.events.map(note=>note.pitch?.midi??null),before.performance.events.map(note=>note.rest?null:note.pitch.midi+5));
  assert.ok(after.measures[0][0].tieOut);assert.ok(after.measures[1][0].tieIn);
});

function midiPitches(bytes){
  let offset=22;const notes=[];
  const vlq=()=>{let value=0,byte;do{byte=bytes[offset++];value=(value<<7)|(byte&127);}while(byte&128);return value;};
  while(offset<bytes.length){vlq();const status=bytes[offset++];if(status===255){offset++;const length=vlq();offset+=length;}else if((status&240)===192||(status&240)===208)offset++;else{const pitch=bytes[offset++],velocity=bytes[offset++];if((status&240)===144&&velocity>0)notes.push(pitch);}}
  return notes;
}
test('MusicXML and MIDI carry the new key and sounding pitches',()=>{
  const score=transposeScore({...base,input:'sa ri ga ma | pa dha ni sa(+1)'},'Eb');
  const xml=toMusicXML(score);
  assert.match(xml,/<fifths>-3<\/fifths>/);
  assert.deepEqual([...xml.matchAll(/<step>([A-G])<\/step>/g)].map(match=>match[1]),['E','F','G','A','B','C','D','E']);
  assert.deepEqual(midiPitches(toMIDI(score)),[63,65,67,68,70,72,74,75]);
  assert.deepEqual(score.events.map(note=>noteLabel(note,'swara').text),['sa','ri','ga','ma','pa','dha','ni','sa']);
});

test('same-key selection preserves Western spelling and round trips preserve the melody',()=>{
  const config={...base,inputNotation:'western',input:'d:2 e:2 | f♯:4'};
  assert.equal(transposeScore(config,'D').input,config.input);
  const roundTrip=transposeScore(transposeScore(config,'Bb'),'D');
  assert.deepEqual(roundTrip.events,compileScore(config).events);
});

test('invalid input or target scales fail without changing the source composition',()=>{
  for(const [config,target]of [[base,'invalid'],[{...base,input:'sa wrong ri'},'G'],[{...base,input:'sa | ri'},'G']]){
    const snapshot=structuredClone(config);
    assert.throws(()=>transposeScore(config,target));assert.deepEqual(config,snapshot);
  }
});

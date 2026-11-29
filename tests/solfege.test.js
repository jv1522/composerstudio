import test from 'node:test';
import assert from 'node:assert/strict';
import {KEYS,SWARAS,SOLFEGE,scaleMapping,compileScore,noteLabel,dottedLabelText,toMusicXML,toMIDI} from '../dist/core.js';
import {CompositionLibrary} from '../dist/composition-library.js';

const base={title:'Three ways to read',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',input:'sa ri ga ma pa dha ni sa(+1)'};

test('the eight-note mapping keeps swaras and movable-do fixed across every tonic',()=>{
  for(const key of Object.keys(KEYS)){
    const mapping=scaleMapping(key,4);
    assert.deepEqual(mapping.map(note=>note.swara),[...SWARAS,'sa']);
    assert.deepEqual(mapping.map(note=>note.solfege),[...SOLFEGE,'do']);
    assert.deepEqual(mapping.map(note=>note.pitch.name),[...KEYS[key],KEYS[key][0]]);
    assert.equal(mapping.at(-1).pitch.midi-mapping[0].pitch.midi,12);
    assert.deepEqual(mapping.map(note=>note.octaveShift),[0,0,0,0,0,0,0,1]);
  }
  assert.deepEqual(scaleMapping().map(note=>note.pitch.name),['D','E','F#','G','A','B','C#','D']);
  assert.deepEqual(scaleMapping('G').map(note=>note.pitch.name),['G','A','B','C','D','E','F#','G']);
  assert.deepEqual(scaleMapping('Bb').map(note=>note.pitch.name),['Bb','C','D','Eb','F','G','A','Bb']);
});

test('solfege score labels keep octave dots and rests consistent with the swaras',()=>{
  for(const key of ['D','G','Bb']){
    const score=compileScore({...base,key,labels:'solfege'});
    assert.deepEqual(score.events.map(note=>noteLabel(note,'solfege').text),['do','re','mi','fa','so','la','ti','do']);
  }
  const score=compileScore({...base,input:'sa(+2) ri(-1) ga(-2) ni sa(+1) rest'});
  assert.deepEqual(score.events.map(note=>dottedLabelText(note,'solfege')),['do\u0308','re\u0323','mi\u0324','ti','do\u0307','']);
  assert.equal(noteLabel(score.events.at(-1),'solfege'),null);
  assert.equal(noteLabel(score.events[0],'none'),null);
});

test('switching label systems changes MusicXML text while retaining pitches, rhythm, and MIDI',()=>{
  const swaras=compileScore({...base,input:'sa(+1):2 ri(-1):1 ga:1 rest:4'});
  const solfege=compileScore({...base,input:swaras.input,labels:'solfege'});
  const western=compileScore({...base,input:swaras.input,labels:'western'});
  assert.deepEqual(solfege.events,swaras.events);
  assert.deepEqual(toMIDI(solfege),toMIDI(western));
  assert.deepEqual(toMIDI(solfege),toMIDI(swaras));
  assert.match(toMusicXML(solfege),/<text>do\u0307<\/text>/);
  assert.match(toMusicXML(solfege),/<text>re\u0323<\/text>/);
  assert.match(toMusicXML(solfege),/<text>mi<\/text>/);
  assert.match(toMusicXML(western),/<text>F♯<\/text>/);
  assert.doesNotMatch(toMusicXML({...solfege,labels:'none'}),/<lyric>/);
});

test('solfege preferences survive saving, reopening, and a library backup',()=>{
  const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
  const library=new CompositionLibrary(storage),project=library.createProject('Solfège practice');
  library.save({...base,key:'G',labels:'solfege'},project.id);
  const saved=new CompositionLibrary(storage).read().compositions[0].score;
  assert.equal(saved.labels,'solfege');
  assert.equal(saved.key,'G');
  assert.equal(saved.input,base.input);
  const copied=new Map(),restored=new CompositionLibrary({getItem:key=>copied.get(key)||null,setItem:(key,value)=>copied.set(key,value)});
  assert.equal(restored.restore(library.backup()),1);
  assert.equal(restored.read().compositions[0].score.labels,'solfege');
});

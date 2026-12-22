import test from 'node:test';
import assert from 'node:assert/strict';
import {KEYS,compileScore,convertInputNotation,inputNoteFor,toMIDI,toMusicXML} from '../dist/core.js';
import {CompositionLibrary,compositionScoreMatches} from '../dist/composition-library.js';

const base={title:'Input systems',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',input:'sa:1.5 ri:1/2 rest:1 ga | ma:4 pa(+1):2 dha(-1):1.5 ni:1/2'};

test('all three input systems produce the same notes and exports in every tonic',()=>{
  for(const key of Object.keys(KEYS)){
    const original=compileScore({...base,key});
    for(const inputNotation of ['swara','solfege','western']){
      const input=convertInputNotation(base.input,'swara',inputNotation,key),score=compileScore({...base,key,input,inputNotation});
      assert.deepEqual(score.events,original.events,`${key} ${inputNotation}`);
      assert.deepEqual(toMIDI(score),toMIDI(original));
      assert.equal(toMusicXML(score),toMusicXML(original));
      assert.equal(convertInputNotation(input,inputNotation,'swara',key),base.input);
    }
  }
});

test('conversion preserves whitespace, bars, duration spelling, rests, and octave shifts',()=>{
  const input='  sa(+2):1/2\tri(-1):.5  |\nrest:3\n\nma:4 || -:2  ';
  const converted=convertInputNotation(input,'swara','solfege');
  assert.equal(converted,'  do(+2):1/2\tre(-1):.5  |\nrest:3\n\nfa:4 || -:2  ');
  assert.equal(convertInputNotation(converted,'solfege','western'),'  D(+2):1/2\tE(-1):.5  |\nrest:3\n\nG:4 || -:2  ');
  assert.equal(convertInputNotation('','western','solfege'),'');
  assert.throws(()=>convertInputNotation('sa wrong ri','swara','western'),/recognized note/);
  assert.throws(()=>convertInputNotation('rest(+1)','swara','solfege'),/Rests do not have octaves/);
});

test('explicit input notation distinguishes Western D from the Carnatic d alias',()=>{
  assert.equal(compileScore({...base,input:'d'}).events[0].swara,'dha');
  assert.equal(compileScore({...base,input:'d',inputNotation:'western'}).events[0].swara,'sa');
  assert.deepEqual(compileScore({...base,input:'DO re MI fa SOL la SI do(+1)',inputNotation:'solfege'}).events.map(note=>note.swara),['sa','ri','ga','ma','pa','dha','ni','sa']);
  assert.equal(inputNoteFor('ga',0,'D','western'),'F#');
  assert.equal(inputNoteFor('sa',1,'G','solfege'),'do(+1)');
  assert.throws(()=>compileScore({...base,inputNotation:'unknown'}),/Choose Swaras/);
});

test('Western input accepts case, Unicode accidentals and equivalent spellings within the scale',()=>{
  const score=compileScore({...base,inputNotation:'western',input:'d e f♯ g a b c♯ d(+1)'});
  assert.deepEqual(score.events.map(note=>note.pitch.name),['D','E','F#','G','A','B','C#','D']);
  assert.equal(compileScore({...base,inputNotation:'western',input:'Gb Db'}).events[0].swara,'ga');
  assert.equal(compileScore({...base,key:'Bb',inputNotation:'western',input:'b♭ c d e♭ f g a b♭(+1)'}).events[0].pitch.name,'Bb');
  assert.throws(()=>compileScore({...base,inputNotation:'western',input:'H'}),/recognized note/);
  const sharps=compileScore({...base,inputNotation:'western',input:'D# F G#'}).events;
  assert.deepEqual(sharps.map(note=>[note.swara,note.accidental,note.pitch.name]),[['sa',1,'D#'],['ri',1,'F'],['ma',1,'G#']]);
  const swaraSharp=compileScore({...base,input:'pa# sa#(+1)'}).events;
  assert.deepEqual(swaraSharp.map(note=>note.pitch.midi),[70,75]);
  const flats=compileScore({...base,input:'ri1:2 ḍha1 dha1(+1)'}).events;
  assert.deepEqual(flats.map(note=>[note.swara,note.accidental,note.pitch.midi,note.label]),[['ri',-1,63,'ri1'],['dha',-1,58,'dha1(-1)'],['dha',-1,82,'dha1(+1)']]);
  assert.equal(convertInputNotation('ri1 dha1','swara','solfege'),'do# so#');
  assert.throws(()=>compileScore({...base,input:'ga1'}),/recognized note/);
  assert.throws(()=>compileScore({...base,inputNotation:'solfege',input:'sa'}),/recognized note/);
});

test('Western tonic changes retain the same degrees, rhythm, and relative octaves',()=>{
  const original=convertInputNotation(base.input,'swara','western','D');
  const transposed=convertInputNotation(convertInputNotation(original,'western','swara','D'),'swara','western','G');
  const score=compileScore({...base,key:'G',input:transposed,inputNotation:'western'});
  const expected=compileScore({...base,key:'G'});
  assert.deepEqual(score.events,expected.events);
  assert.equal(transposed,'G:1.5 A:1/2 rest:1 B | C:4 D(+1):2 E(-1):1.5 F#:1/2');
});

test('legacy saves default to swaras and new input choices survive library backups',()=>{
  assert.equal(compileScore(base).inputNotation,'swara');
  assert.equal(compositionScoreMatches(base,{inputNotation:'swara',...base}),true);
  assert.equal(compositionScoreMatches(base,{...base,inputNotation:'western'}),false);
  const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)},library=new CompositionLibrary(storage);
  const input=convertInputNotation(base.input,'swara','western');
  library.save({...base,input,inputNotation:'western'});
  const saved=new CompositionLibrary(storage).read().compositions[0].score;
  assert.equal(saved.inputNotation,'western');
  assert.equal(saved.input,input);
  assert.deepEqual(compileScore(saved).events,compileScore(base).events);
  assert.equal(library.backup().compositions[0].score.inputNotation,'western');
});

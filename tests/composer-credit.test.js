import test from 'node:test';
import assert from 'node:assert/strict';
import {compileScore,toMusicXML} from '../dist/core.js';
import {CompositionLibrary,compositionScoreMatches} from '../dist/composition-library.js';

const base={title:'A new melody',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',input:'sa ri ga ma'};

test('blank composer names omit the credit and never substitute the app name',()=>{
  for(const composerName of [undefined,'','   ']){
    const score=compileScore({...base,composerName});
    assert.equal(score.composerName,'');
    assert.doesNotMatch(toMusicXML(score),/<creator|<identification|<part-name>Composer/);
  }
  assert.throws(()=>compileScore({...base,composerName:'a'.repeat(101)}),/100 characters/);
});

test('composer credits are escaped in MusicXML and retained in saved compositions',()=>{
  const composerName='P. Sivan & Co.',score=compileScore({...base,composerName:'  '+composerName+'  '});
  assert.equal(score.composerName,composerName);
  assert.match(toMusicXML(score),/<creator type="composer">P\. Sivan &amp; Co\.<\/creator>/);
  const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  const library=new CompositionLibrary(storage);library.save({...base,composerName});
  assert.equal(new CompositionLibrary(storage).read().compositions[0].score.composerName,composerName);
  assert.equal(library.backup().compositions[0].score.composerName,composerName);
  assert.equal(compositionScoreMatches(base,{...base,inputNotation:'swara',composerName:''}),true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {loadSystem,saveSystem,applySystemTheme,SYSTEM_STORAGE_KEY} from '../dist/system-preference.js';
import {convertInputNotation} from '../dist/core.js';

const memory=()=>{const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v))};};

test('first visit has no stored system, then the chosen one persists',()=>{
  const storage=memory();
  assert.equal(loadSystem(storage),null);
  assert.equal(saveSystem(storage,'western'),true);
  assert.equal(loadSystem(storage),'western');
});
test('unknown or tampered values are ignored and rejected',()=>{
  const storage=memory();storage.setItem(SYSTEM_STORAGE_KEY,'klingon');
  assert.equal(loadSystem(storage),null);
  assert.throws(()=>saveSystem(storage,'klingon'));
});
test('theme attribute follows the system',()=>{
  const root={dataset:{}};
  applySystemTheme(root,'solfege');assert.equal(root.dataset.system,'solfege');
  applySystemTheme(root,'nope');assert.equal(root.dataset.system,undefined);
});
test('sample composition converts to every system',()=>{
  const sample='sa ri ga ma | pa dha ni sa(+1)';
  for(const system of ['solfege','western'])assert.ok(convertInputNotation(sample,'swara',system,'D').length>0);
});

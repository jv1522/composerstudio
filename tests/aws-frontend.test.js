import test from 'node:test';
import assert from 'node:assert/strict';
import {RemoteLibrary,scopedStorage} from '../aws/frontend/remote-library.js';
import {CompositionLibrary} from '../dist/composition-library.js';
const score={title:'Saved melody',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',input:'sa ri ga ma'};
const memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};};
test('draft and active-record storage is isolated by signed-in user',()=>{
 const storage=memory(),a=scopedStorage(storage,'alice'),b=scopedStorage(storage,'bob');a.setItem('draft','alice music');assert.equal(b.getItem('draft'),null);b.setItem('draft','bob music');assert.equal(a.getItem('draft'),'alice music');assert.notEqual(a.eventKey('draft'),b.eventKey('draft'));
});
test('remote library loads every page, then saves with the captured revision',async()=>{
 const requests=[];const library=new RemoteLibrary(async(path,method,body)=>{requests.push({path,method,body});if(path==='/library')return {projects:[{id:'p',name:'Recital',createdAt:new Date().toISOString()}],compositions:[],cursor:'next'};if(path==='/library?cursor=next')return {projects:[],compositions:[{id:'c',projectId:'p',score,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),revision:2}],cursor:null};return {composition:{...library.item('c'),score:body.score,revision:3}};});
 await library.refresh();assert.equal(library.read().compositions.length,1);await library.rename('c','Updated');assert.equal(requests[2].body.expectedRevision,2);assert.equal(library.read().compositions[0].revision,3);
});
test('cloud backup import is resumable and never overwrites an existing composition',async()=>{
 const local=new CompositionLibrary(memory());local.save(score);const backup=local.backup();let saves=0;
 const library=new RemoteLibrary(async(path,method,body)=>{if(path==='/compositions'){saves++;return {composition:{id:body.id,projectId:body.projectId,score:body.score,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),revision:1}};}throw new Error('unexpected');});
 assert.equal(await library.restore(backup),1);assert.equal(await library.restore(backup),0);assert.equal(saves,1);
});
test('public routes recognise only /username and /username/id, never static files or the legacy workspace path',async()=>{
 const {publicRoute,validCopy}=await import('../aws/frontend/public-view.js');
 assert.deepEqual(publicRoute('/violinvanga'),{username:'violinvanga',id:undefined});
 assert.deepEqual(publicRoute('/violinvanga/composition-1/'),{username:'violinvanga',id:'composition-1'});
 for(const path of ['/','/u/violinvanga','/app.js','/ab','/Violin','/a-name/x/y','/a-name/bad id'])assert.equal(publicRoute(path),null);
 assert.deepEqual(validCopy({copy:{username:'violinvanga',id:'c1',extra:1}}),{username:'violinvanga',id:'c1'});
 assert.equal(validCopy({copy:{username:'../x',id:'c1'}}),null);
});
test('only the signed-in owner gets a share link, built from their own username',()=>{
 globalThis.location={origin:'https://composerstudio.net'};
 assert.equal(new RemoteLibrary(async()=>({}),'violinvanga').shareUrl('c 1'),'https://composerstudio.net/violinvanga/c%201');
 assert.equal(new RemoteLibrary(async()=>({})).shareUrl,undefined);
});

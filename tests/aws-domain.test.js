import test from 'node:test';
import assert from 'node:assert/strict';
import {createService,createPublicService,ApiError,checkedUsername,analyticsEvent} from '../aws/backend/domain.mjs';
import {createStore} from '../aws/backend/store.mjs';
import {createIngest} from '../aws/backend/ingest.mjs';
import {gunzipSync} from 'node:zlib';
const score={title:'Cloud melody',key:'D',meter:'4/4',duration:'1',octave:'4',tempo:'90',labels:'swara',input:'sa ri ga ma | pa dha ni sa(+1)'};
function fixture(){
 const records=new Map(),handles=new Map(),events=[];
 const store={
  get:async(user,key)=>structuredClone(records.get(`${user}:${key}`)??null),
  owner:async name=>handles.get(name)??null,
  list:async user=>({items:[...records.entries()].filter(([key])=>key.startsWith(user+':')).map(([key,data])=>({kind:key.includes(':PROJECT#')?'project':'composition',data:structuredClone(data)}))}),
  remove:async(user,key)=>{records.delete(`${user}:${key}`);},
  put:async(user,key,data,kind,expected)=>{const pk=`${user}:${key}`,old=records.get(pk);if(expected===0&&old||expected>0&&old?.revision!==expected)throw new ApiError(409,'revision conflict');records.set(pk,structuredClone(data));},
  claimUsername:async(user,name,profile)=>{if(handles.has(name)||records.has(`${user}:PROFILE`))throw new ApiError(409,'taken');handles.set(name,user);records.set(`${user}:PROFILE`,profile);}
 };
 const service=createService({store,emit:async event=>events.push(event)});
 const call=(userId,method,path,body={})=>service({userId,method,path,body});
 const publicCall=(path,method='GET')=>createPublicService({store})({method,path});
 return {call,publicCall,events,records};
}
test('cloud records belong to the authenticated subject, ignoring submitted owner fields',async()=>{
 const {call}=fixture();const {project}=await call('alice','POST','/projects',{name:'Recital',userId:'bob'});
 const {composition}=await call('alice','POST','/compositions',{score,projectId:project.id,userId:'bob'});
 assert.equal((await call('alice','GET','/library')).compositions[0].id,composition.id);
 assert.equal((await call('bob','GET','/library')).compositions.length,0);
 await assert.rejects(call('bob','PUT',`/compositions/${composition.id}`,{score,expectedRevision:1}),e=>e.status===404);
 await assert.rejects(call('bob','POST','/compositions',{score,projectId:project.id}),e=>e.status===400);
 await assert.rejects(call('','GET','/library'),e=>e.status===401);
});
test('conditional revisions reject stale saves; new IDs cannot overwrite an existing score',async()=>{
 const {call}=fixture(),created=await call('alice','POST','/compositions',{score,id:'my-score'});
 assert.equal(created.composition.revision,1);
 await call('alice','PUT','/compositions/my-score',{score:{...score,title:'New title'},expectedRevision:1});
 await assert.rejects(call('alice','PUT','/compositions/my-score',{score,expectedRevision:1}),e=>e.status===409);
 await assert.rejects(call('alice','POST','/compositions',{score,id:'my-score'}),e=>e.status===409);
 assert.equal((await call('alice','GET','/library')).compositions[0].score.title,'New title');
});
test('username claims are unique, immutable, and safe for workspace routing',async()=>{
 const {call}=fixture();await call('alice','PUT','/profile',{username:'violin-player'});
 await assert.rejects(call('bob','PUT','/profile',{username:'violin-player'}),e=>e.status===409);
 await assert.rejects(call('alice','PUT','/profile',{username:'new-name'}),e=>e.status===409);
 for(const bad of ['admin','a','a/b','UPPER','hello--world','hello-','vendor','u','assets'])assert.throws(()=>checkedUsername(bad));
 assert.equal((await call('alice','GET','/profile')).profile.username,'violin-player');
});
test('anyone can read a user\'s compositions by username without exposing owner IDs, and cannot write',async()=>{
 const {call,publicCall}=fixture();await call('alice-sub','PUT','/profile',{username:'violin-player'});
 const {composition}=await call('alice-sub','POST','/compositions',{score:{...score,composerName:'A. Player',secret:'dropped'}});
 const listing=await publicCall('/public/violin-player');
 assert.deepEqual(listing.owner,{username:'violin-player'});assert.equal(listing.compositions.length,1);assert.equal(listing.compositions[0].title,'Cloud melody');
 const one=await publicCall(`/public/violin-player/${composition.id}`);
 assert.equal(one.composition.score.composerName,'A. Player');assert.equal(one.composition.score.secret,undefined);
 assert.equal(JSON.stringify([listing,one]).includes('alice-sub'),false);
 for(const path of ['/public/nobody-here','/public/violin-player/missing','/public/Violin','/public/violin-player/a/b','/library'])await assert.rejects(publicCall(path),e=>e.status===404||e.status===400);
 for(const method of ['POST','PUT','PATCH','DELETE'])await assert.rejects(publicCall(`/public/violin-player/${composition.id}`,method),e=>e.status===405);
});
test('invalid or oversized compositions do not change cloud data',async()=>{
 const {call}=fixture();await assert.rejects(call('alice','POST','/compositions',{score:{...score,input:'bad-note'}}),e=>e.status===400);
 await assert.rejects(call('alice','POST','/compositions',{score:{...score,input:'sa '.repeat(100000)}}),e=>e.status===413);
 assert.equal((await call('alice','GET','/library')).compositions.length,0);
});
test('analytics use an allowlist and never include submitted notes, names or email',async()=>{
 const event=analyticsEvent('subject-private','score_exported',{scale:'D',notation:'swara',format:'pdf',input:'private music',email:'private@example.com',title:'My title',note_count:8});
 assert.deepEqual(event.properties,{scale:'D',notation:'swara',format:'pdf',note_count:8});
 assert.match(event.actor_id,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(event),/subject-private|private music|private@example.com|My title/);
 const {call,events}=fixture();await call('alice','POST','/compositions',{score});assert.equal(events[0].properties.note_count,8);assert.equal(events[0].properties.bar_count,2);
 await assert.rejects(call('alice','POST','/events',{type:'composition_saved'}),e=>e.status===400);
});
test('an analytics failure leaves a successful authoritative composition save intact',async()=>{
 const store={get:async()=>null,put:async()=>{}},call=createService({store,emit:async()=>{throw new Error('unavailable');}});
 assert.equal((await call({userId:'alice',method:'POST',path:'/compositions',body:{score}})).composition.revision,1);
});
test('DynamoDB cursor cannot be changed to query another user partition',async()=>{
 let commands=[];const store=createStore('test',{send:async command=>{commands.push(command);return {Items:[]};}});
 await assert.rejects(store.list('alice',Buffer.from(JSON.stringify({PK:'USER#bob',SK:'PROFILE'})).toString('base64url')),e=>e.status===400);
 assert.equal(commands.length,0);await store.list('alice');assert.equal(commands[0].input.ExpressionAttributeValues[':pk'],'USER#alice');
});
test('DynamoDB save uses an atomic condition, and username claim uses one transaction',async()=>{
 const commands=[],store=createStore('test',{send:async command=>{commands.push(command);return {};}});
 await store.put('alice','COMPOSITION#id',{revision:3},'composition',2);
 assert.equal(commands[0].input.ConditionExpression,'#data.revision = :revision');assert.equal(commands[0].input.ExpressionAttributeValues[':revision'],2);
 await store.claimUsername('alice','violin',{username:'violin'});
 assert.equal(commands[1].input.TransactItems.length,2);assert.equal(commands[1].input.TransactItems[0].Put.ConditionExpression,'attribute_not_exists(PK)');
});
test('ingestion is replay-safe and returns only failed SQS message identifiers',async()=>{
 const event=analyticsEvent('alice','score_transposed',{scale:'G'},'2026-11-29T15:00:00.000Z'),objects=new Map();
 const handler=createIngest({bucket:'private-lake',put:async input=>{if(objects.has(input.Key)){const error=new Error();error.name='PreconditionFailed';throw error;}objects.set(input.Key,input);}});
 const good={messageId:'good',body:JSON.stringify(event)},bad={messageId:'bad',body:'broken-json'};
 assert.deepEqual(await handler({Records:[good,good,bad]}),{batchItemFailures:[{itemIdentifier:'bad'}]});
 assert.equal(objects.size,1);const [key,input]=[...objects][0];assert.match(key,/raw\/events\/dt=2026-11-29\//);assert.equal(input.IfNoneMatch,'*');assert.equal(JSON.parse(gunzipSync(input.Body)).event_id,event.event_id);
});
test('a user can delete only their own composition',async()=>{
 const {call}=fixture();const {composition}=await call('alice','POST','/compositions',{score});
 await assert.rejects(call('bob','DELETE',`/compositions/${composition.id}`),e=>e.status===404);
 assert.equal((await call('alice','GET','/library')).compositions.length,1);
 assert.deepEqual(await call('alice','DELETE',`/compositions/${composition.id}`),{deleted:true});
 assert.equal((await call('alice','GET','/library')).compositions.length,0);
 await assert.rejects(call('alice','DELETE',`/compositions/${composition.id}`),e=>e.status===404);
});

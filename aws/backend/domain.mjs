import {createHash,randomUUID} from 'node:crypto';
import {compileScore,KEYS,INPUT_NOTATIONS} from '../../dist/core.js';
export class ApiError extends Error { constructor(status,message){super(message);this.status=status;} }
const fail=(status,message)=>{throw new ApiError(status,message);};
const cleanName=(v,max=100)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,`Enter a name of 1–${max} characters.`);return v.trim();};
export function validId(v){if(typeof v!=='string'||!/^[a-zA-Z0-9_-]{1,150}$/.test(v))fail(400,'Invalid record ID.');return v;}
export function checkedScore(value){
  if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'A score is required.');
  if(Buffer.byteLength(JSON.stringify(value))>240000)fail(413,'This composition is too large. Export a backup and split it into smaller compositions.');
  const score={};for(const key of ['title','key','meter','duration','octave','input','tempo','labels','barsPerLine','inputNotation','composerName','arrangement'])if(value[key]!==undefined)score[key]=value[key];
  score.title=cleanName(score.title);if(String(score.composerName??'').length>100)fail(400,'Composer name is too long.');
  try{compileScore(score);}catch(error){fail(400,error.message);}
  return score;
}
const RESERVED=new Set(['about','admin','api','app','assets','auth','composer','help','index','login','logout','new','privacy','projects','public','robots','settings','static','studio','support','terms','u','vendor','www']);
export function checkedUsername(value){if(typeof value!=='string'||!/^[a-z][a-z0-9-]{2,29}$/.test(value)||value.endsWith('-')||value.includes('--')||RESERVED.has(value))fail(400,'Use 3–30 lowercase letters, numbers, or single hyphens, starting with a letter. Choose another name if reserved.');return value;}
const CLIENT_EVENTS=new Set(['composition_opened','score_transposed','playback_started','score_exported']);
const SERVER_EVENTS=new Set(['composition_saved','project_created']);
export function analyticsEvent(userId,type,properties={},now=new Date().toISOString()){
  if(!CLIENT_EVENTS.has(type)&&!SERVER_EVENTS.has(type))fail(400,'Unknown event type.');
  if(!properties||typeof properties!=='object'||Array.isArray(properties))properties={};
  const safe={};
  if(Object.hasOwn(KEYS,properties.scale))safe.scale=properties.scale;
  if(INPUT_NOTATIONS.includes(properties.notation))safe.notation=properties.notation;
  if(['pdf','svg','xml','midi','project'].includes(properties.format))safe.format=properties.format;
  for(const key of ['note_count','bar_count','tempo'])if(Number.isInteger(properties[key])&&properties[key]>=0&&properties[key]<=100000)safe[key]=properties[key];
  return {schema_version:1,event_id:randomUUID(),event_type:type,actor_id:createHash('sha256').update(userId).digest('hex'),occurred_at:now,received_at:now,properties:safe};
}
// Unauthenticated, read-only. Exposes only the whitelisted score fields and the public username, never the owner's subject ID, projects or profile.
export function createPublicService({store}){
  return async function dispatch({method,path,cursor}){
    if(method!=='GET')fail(405,'Method not allowed.');
    const parts=path.split('/').filter(Boolean);
    if(parts[0]!=='public'||parts.length<2||parts.length>3)fail(404,'Not found.');
    const username=parts[1],owner=/^[a-z][a-z0-9-]{2,29}$/.test(username)?await store.owner(username):null;
    if(!owner)fail(404,'This page does not exist.');
    if(parts[2]){
      const item=await store.get(owner,`COMPOSITION#${validId(parts[2])}`);
      if(!item?.score)fail(404,'This composition does not exist.');
      return {owner:{username},composition:{id:item.id,score:checkedScore(item.score),updatedAt:item.updatedAt}};
    }
    const page=await store.list(owner,cursor);
    return {owner:{username},compositions:page.items.filter(x=>x.kind==='composition'&&x.data?.score).map(({data})=>({id:data.id,title:data.score.title,composerName:data.score.composerName??'',key:data.score.key,meter:data.score.meter,updatedAt:data.updatedAt})),cursor:page.cursor??null};
  };
}
export function createService({store,emit=async()=>{},now=()=>new Date().toISOString(),uuid=randomUUID}){
  const recordEvent=async(user,type,props)=>{try{await emit(analyticsEvent(user,type,props,now()));}catch{console.warn(JSON.stringify({level:'warn',code:'ANALYTICS_ENQUEUE_FAILED',event_type:type}));}};
  return async function dispatch({userId,method,path,body={},cursor}){
    if(typeof userId!=='string'||!userId)fail(401,'Sign in to continue.');
    const parts=path.split('/').filter(Boolean),[resource,id]=parts;
    if(parts.length>2)fail(404,'Not found.');
    if(resource==='profile'&&parts.length===1){
      if(method==='GET')return {profile:await store.get(userId,'PROFILE')};
      if(method==='PUT'){
        const username=checkedUsername(body.username),existing=await store.get(userId,'PROFILE');
        if(existing){if(existing.username===username)return {profile:existing};fail(409,'Your username is already set.');}
        const profile={userId,username,createdAt:now()};await store.claimUsername(userId,username,profile);return {profile};
      }
    }
    if(resource==='library'&&method==='GET'&&parts.length===1){
      const page=await store.list(userId,cursor);return {projects:page.items.filter(x=>x.kind==='project').map(x=>x.data),compositions:page.items.filter(x=>x.kind==='composition').map(x=>x.data),cursor:page.cursor??null};
    }
    if(resource==='projects'){
      if(method==='POST'&&parts.length===1){const project={id:`project-${uuid()}`,name:cleanName(body.name,80),createdAt:now()};await store.put(userId,`PROJECT#${project.id}`,project,'project',0);await recordEvent(userId,'project_created');return {project};}
      if(method==='PATCH'&&id){validId(id);if(id==='project-unfiled')fail(400,'The Unfiled project keeps its name.');const old=await store.get(userId,`PROJECT#${id}`);if(!old)fail(404,'This project no longer exists.');const project={...old,name:cleanName(body.name,80)};await store.put(userId,`PROJECT#${id}`,project,'project',null);return {project};}
    }
    if(resource==='compositions'&&((method==='POST'&&!id)||(method==='PUT'&&id))){
      if(id)validId(id);
      const score=checkedScore(body.score),projectId=validId(body.projectId??'project-unfiled');
      if(projectId!=='project-unfiled'&&!await store.get(userId,`PROJECT#${projectId}`))fail(400,'Choose an existing project.');
      const existing=id?await store.get(userId,`COMPOSITION#${id}`):null;
      if(id&&!existing)fail(404,'This composition no longer exists.');
      const revision=id?body.expectedRevision:0;
      if(id&&(!Number.isInteger(revision)||revision<1))fail(400,'The saved revision is required.');
      const at=now(),item={id:id??validId(body.id??`composition-${uuid()}`),projectId,score,createdAt:existing?.createdAt??at,updatedAt:at,revision:revision+1};
      await store.put(userId,`COMPOSITION#${item.id}`,item,'composition',revision);
      const compiled=compileScore(score);await recordEvent(userId,'composition_saved',{scale:score.key,notation:score.inputNotation??'swara',note_count:compiled.events.length,bar_count:compiled.measures.length,tempo:Number(score.tempo)});
      return {composition:item};
    }
    if(resource==='compositions'&&method==='DELETE'&&id){
      validId(id);if(!await store.get(userId,`COMPOSITION#${id}`))fail(404,'This composition no longer exists.');
      await store.remove(userId,`COMPOSITION#${id}`);return {deleted:true};
    }
    if(resource==='events'&&method==='POST'&&parts.length===1){if(!CLIENT_EVENTS.has(body.type))fail(400,'Unknown event type.');await recordEvent(userId,body.type,body.properties);return {accepted:true};}
    fail(404,'Not found.');
  };
}

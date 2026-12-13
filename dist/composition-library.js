import {compileScore} from './core.js?v=28';
export const LIBRARY_KEY='carnatic-etudes-library-v1';
export const UNFILED='project-unfiled';
export function compositionScoreMatches(saved,current){
  const normalized=score=>Object.fromEntries(Object.entries({...score,inputNotation:score.inputNotation??'swara',composerName:String(score.composerName??'').trim()}).sort(([a],[b])=>a.localeCompare(b)));
  return JSON.stringify(normalized(saved))===JSON.stringify(normalized(current));
}
const clone=value=>JSON.parse(JSON.stringify(value));
const nameOf=(value,max=100)=>{const name=String(value??'').trim();if(!name||name.length>max)throw new Error(`Enter a name of 1–${max} characters.`);return name;};
const id=prefix=>`${prefix}-${crypto.randomUUID()}`;
const timestamp=()=>new Date().toISOString();
const safeDate=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?value:timestamp();
export function emptyLibrary(){return {version:1,projects:[{id:UNFILED,name:'Unfiled',createdAt:timestamp()}],compositions:[]};}
function checkedScore(value){if(!value||typeof value!=='object')throw new Error('This composition has no score.');compileScore(value);return clone(value);}
export function validateLibrary(value){
  if(!value||value.version!==1||!Array.isArray(value.projects)||!Array.isArray(value.compositions))throw new Error('Choose a valid Composer library backup.');
  if(value.projects.length>500||value.compositions.length>5000)throw new Error('This library is too large.');
  const projectIds=new Set(),compositionIds=new Set();
  const projects=value.projects.map(project=>{if(!project||typeof project.id!=='string'||!project.id.trim()||project.id.length>150||projectIds.has(project.id))throw new Error('Project IDs must be unique.');projectIds.add(project.id);return {id:project.id,name:nameOf(project.name,80),createdAt:safeDate(project.createdAt)};});
  if(!projectIds.has(UNFILED))projects.unshift({id:UNFILED,name:'Unfiled',createdAt:timestamp()});
  const compositions=value.compositions.map(item=>{
    if(!item||typeof item.id!=='string'||!item.id.trim()||item.id.length>150||compositionIds.has(item.id)||!projects.some(project=>project.id===item.projectId))throw new Error('A composition has an invalid project or ID.');
    compositionIds.add(item.id);return {id:item.id,projectId:item.projectId,score:checkedScore(item.score),createdAt:safeDate(item.createdAt),updatedAt:safeDate(item.updatedAt),revision:Number.isInteger(item.revision)&&item.revision>0?item.revision:1};
  });
  return {version:1,projects,compositions};
}
export class CompositionLibrary{
  constructor(storage=localStorage){this.storage=storage;}
  read(){
    let raw;try{raw=this.storage.getItem(LIBRARY_KEY);}catch{throw new Error('Browser storage is unavailable. Enable storage to save compositions.');}
    if(!raw)return emptyLibrary();
    try{return validateLibrary(JSON.parse(raw));}catch{throw new Error('The saved library could not be read. It has been left unchanged. Recover the saved browser data before continuing.');}
  }
  write(value){
    const checked=validateLibrary(value);
    try{this.storage.setItem(LIBRARY_KEY,JSON.stringify(checked));}catch{throw new Error('The library could not be saved. Storage may be full or disabled. Download a backup before clearing anything.');}
    return checked;
  }
  createProject(name){const library=this.read(),clean=nameOf(name,80);if(library.projects.some(project=>project.name.toLowerCase()===clean.toLowerCase()))throw new Error('A project with this name already exists.');const project={id:id('project'),name:clean,createdAt:timestamp()};library.projects.push(project);this.write(library);return project;}
  renameProject(projectId,name){const library=this.read(),project=library.projects.find(item=>item.id===projectId);if(!project)throw new Error('This project no longer exists.');if(projectId===UNFILED)throw new Error('The Unfiled project keeps its name.');const clean=nameOf(name,80);if(library.projects.some(item=>item.id!==projectId&&item.name.toLowerCase()===clean.toLowerCase()))throw new Error('A project with this name already exists.');project.name=clean;this.write(library);return project;}
  save(score,projectId=UNFILED,compositionId=null,expectedRevision=null){
    const library=this.read();if(!library.projects.some(project=>project.id===projectId))throw new Error('Choose an existing project.');
    const clean=checkedScore({...score,title:nameOf(score.title)}),existing=compositionId?library.compositions.find(item=>item.id===compositionId):null;
    if(compositionId&&!existing)throw new Error('This composition no longer exists. Save it as a new composition.');
    if(existing&&expectedRevision!==null&&existing.revision!==expectedRevision)throw new Error('This composition changed in another tab. Reopen it or save a new copy.');
    const now=timestamp(),item={id:existing?.id||id('composition'),projectId,score:clean,createdAt:existing?.createdAt||now,updatedAt:now,revision:(existing?.revision||0)+1};
    if(existing)library.compositions[library.compositions.findIndex(record=>record.id===existing.id)]=item;else library.compositions.push(item);
    this.write(library);return clone(item);
  }
  rename(compositionId,title){const library=this.read(),item=library.compositions.find(record=>record.id===compositionId);if(!item)throw new Error('This composition no longer exists.');return this.save({...item.score,title:nameOf(title)},item.projectId,item.id,item.revision);}
  move(compositionId,projectId){const item=this.read().compositions.find(record=>record.id===compositionId);if(!item)throw new Error('This composition no longer exists.');return this.save(item.score,projectId,item.id,item.revision);}
  duplicate(compositionId){const item=this.read().compositions.find(record=>record.id===compositionId);if(!item)throw new Error('This composition no longer exists.');return this.save({...item.score,title:(item.score.title.slice(0,94)+' copy')},item.projectId);}
  remove(compositionId){const library=this.read(),index=library.compositions.findIndex(record=>record.id===compositionId);if(index<0)throw new Error('This composition no longer exists.');const [removed]=library.compositions.splice(index,1);this.write(library);return clone(removed);}
  backup(){return {format:'carnatic-etudes-library',...this.read(),exportedAt:timestamp()};}
  restore(backup){
    if(backup?.format!=='carnatic-etudes-library')throw new Error('Choose a Composer library backup (.json).');
    const incoming=validateLibrary(backup),library=this.read(),projectMap=new Map();
    for(const project of incoming.projects){let target=library.projects.find(item=>item.id===project.id&&item.name===project.name)||library.projects.find(item=>item.name.toLowerCase()===project.name.toLowerCase());if(!target){target={...project,id:id('project')};library.projects.push(target);}projectMap.set(project.id,target.id);}
    let added=0;
    for(const item of incoming.compositions){const targetId=projectMap.get(item.projectId),existing=library.compositions.find(record=>record.id===item.id);if(existing&&existing.projectId===targetId&&JSON.stringify(existing.score)===JSON.stringify(item.score))continue;library.compositions.push({...item,id:existing?id('composition'):item.id,projectId:targetId});added++;}
    this.write(library);return added;
  }
}

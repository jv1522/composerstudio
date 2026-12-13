import {emptyLibrary,validateLibrary,UNFILED} from '../../dist/composition-library.js';
export class RemoteLibrary{
  constructor(request,username){this.request=request;this.data=emptyLibrary();this.cloud=true;if(username)this.shareUrl=id=>`${location.origin}/${username}/${encodeURIComponent(id)}`;}
  read(){return structuredClone(this.data);}
  async refresh(){
    const next=emptyLibrary();let cursor=null;const seen=new Set();
    do{const page=await this.request(`/library${cursor?'?cursor='+encodeURIComponent(cursor):''}`);next.projects.push(...page.projects.filter(p=>p.id!==UNFILED));next.compositions.push(...page.compositions);cursor=page.cursor;if(cursor&&seen.has(cursor))throw new Error('The cloud library could not finish loading. Please reload.');seen.add(cursor);}while(cursor);
    this.data=validateLibrary(next);return this.read();
  }
  async createProject(name){if(this.data.projects.some(p=>p.name.toLowerCase()===name.trim().toLowerCase()))throw new Error('A project with this name already exists.');const {project}=await this.request('/projects','POST',{name});this.data.projects.push(project);return project;}
  async renameProject(id,name){const {project}=await this.request(`/projects/${encodeURIComponent(id)}`,'PATCH',{name});this.data.projects=this.data.projects.map(p=>p.id===id?project:p);return project;}
  async save(score,projectId=UNFILED,id=null,expectedRevision=null){
    const body={score,projectId,...(id?{expectedRevision}:{id:`composition-${crypto.randomUUID()}`})};
    let result;try{result=await this.request(id?`/compositions/${encodeURIComponent(id)}`:'/compositions',id?'PUT':'POST',body);}catch(error){if(error.status===409)await this.refresh().catch(()=>{});throw error;}
    const item=result.composition,index=this.data.compositions.findIndex(c=>c.id===item.id);if(index<0)this.data.compositions.push(item);else this.data.compositions[index]=item;return structuredClone(item);
  }
  item(id){const item=this.data.compositions.find(c=>c.id===id);if(!item)throw new Error('This composition no longer exists.');return item;}
  rename(id,title){const item=this.item(id);return this.save({...item.score,title},item.projectId,id,item.revision);}
  move(id,projectId){const item=this.item(id);return this.save(item.score,projectId,id,item.revision);}
  duplicate(id){const item=this.item(id);return this.save({...item.score,title:item.score.title.slice(0,94)+' copy'},item.projectId);}
  async remove(id){this.item(id);await this.request(`/compositions/${encodeURIComponent(id)}`,'DELETE');const index=this.data.compositions.findIndex(c=>c.id===id);const [removed]=this.data.compositions.splice(index,1);return removed;}
  backup(){return {format:'carnatic-etudes-library',...this.read(),exportedAt:new Date().toISOString()};}
  async restore(value){
    if(value?.format!=='carnatic-etudes-library')throw new Error('Choose a Composer library backup (.json).');
    const incoming=validateLibrary(value),map=new Map([[UNFILED,UNFILED]]);let added=0;
    // Each successful record is committed independently; a retry skips identical scores.
    for(const project of incoming.projects){if(project.id===UNFILED)continue;const target=this.data.projects.find(p=>p.name.toLowerCase()===project.name.toLowerCase())??await this.createProject(project.name);map.set(project.id,target.id);}
    for(const item of incoming.compositions){const projectId=map.get(item.projectId);if(this.data.compositions.some(c=>c.projectId===projectId&&JSON.stringify(c.score)===JSON.stringify(item.score)))continue;try{await this.save(item.score,projectId);added++;}catch(error){throw new Error(`${added} compositions imported before this error: ${error.message} Retry the backup to continue.`);}}
    return added;
  }
}
export function scopedStorage(storage,userId){const prefix=`composer-user:${userId}:`;return {getItem:key=>storage.getItem(prefix+key),setItem:(key,value)=>storage.setItem(prefix+key,value),removeItem:key=>storage.removeItem(prefix+key),eventKey:key=>prefix+key};}

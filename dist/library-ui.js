import {CompositionLibrary,UNFILED,LIBRARY_KEY,compositionScoreMatches} from './composition-library.js?v=19';
const ACTIVE_KEY='carnatic-etudes-library-active-v1';
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
export function createProjectLibrary({getScore,onOpen,onNew,onSaved,onResume,onViewChange,notify,storage=localStorage,repository=null}){
  const $=id=>document.getElementById(id),library=repository??new CompositionLibrary(storage);
  let writing=false;
  const mutation=handler=>async event=>{
    event.preventDefault();if(writing)return;writing=true;document.body.dataset.libraryBusy='true';
    const controls=[...document.querySelectorAll('dialog[open] button, dialog[open] input, dialog[open] select')].map(control=>[control,control.disabled]);
    for(const [control]of controls)control.disabled=true;
    try{await handler(event);}finally{for(const [control,disabled]of controls)control.disabled=disabled;writing=false;delete document.body.dataset.libraryBusy;}
  };
  for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('cancel',event=>{if(writing)event.preventDefault();});
  let activeId=null,revision=null,preferredProject=UNFILED,selectedProject=UNFILED,afterSave=null,pendingSwitch=null,action=null;
  try{const current=JSON.parse(storage.getItem(ACTIVE_KEY)||'null');activeId=current?.id||null;revision=current?.revision||null;preferredProject=current?.projectId||UNFILED;selectedProject=current?.selectedProject||preferredProject;}catch{}
  const error=(id,message)=>{$(id).textContent=message;$(id).hidden=!message;};
  const remember=()=>{try{storage.setItem(ACTIVE_KEY,JSON.stringify({id:activeId,revision,projectId:preferredProject,selectedProject}));}catch{}};
  const currentRecord=data=>data.compositions.find(item=>item.id===activeId);
  let lastSig=null,chain=Promise.resolve(),autoTimer=null;
  const isSaved=()=>{try{const item=currentRecord(library.read());return !!item&&(compositionScoreMatches(item.score,getScore())||JSON.stringify(getScore())===lastSig);}catch{return false;}};
  // Saves the open composition (creating it in the current project the first time) without any prompt.
  function autosave(){
    clearTimeout(autoTimer);
    chain=chain.then(async()=>{
      const score=getScore();if(!score.input?.trim())return true;
      const sig=JSON.stringify(score);if(sig===lastSig&&currentRecord(library.read()))return true;
      const item=await library.save(score,currentRecord(library.read())?.projectId||preferredProject,activeId,revision);
      activeId=item.id;revision=item.revision;preferredProject=item.projectId;lastSig=sig;remember();refreshCurrent();
      if(!$('projects-view').hidden)refresh();
      return true;
    }).catch(()=>false);
    return chain;
  }
  const scheduleAutosave=()=>{clearTimeout(autoTimer);autoTimer=setTimeout(autosave,1200);};
  function refreshCurrent(){
    try{const data=library.read(),item=currentRecord(data),project=data.projects.find(record=>record.id===(item?.projectId||preferredProject));
      $('composition-project').textContent=project?.name||'Unfiled';$('composition-state').textContent=item?(isSaved()?'Saved composition':'Unsaved changes'):'Unsaved composition';
      $('composition-location').dataset.saved=String(!!item&&isSaved());
      const hasDraft=!!getScore().input?.trim();$('resume-composition').hidden=!hasDraft;$('editor-open').hidden=!hasDraft;$('resume-title').textContent=getScore().title||'Untitled composition';$('resume-detail').textContent=item&&isSaved()?'Continue where you left off.':'Your unsaved draft is kept on this device.';
    }catch{$('composition-state').textContent='Library unavailable';}
  }
  function fillProjects(select,selected){const data=library.read();select.replaceChildren();for(const project of data.projects){const option=el('option','',project.name);option.value=project.id;select.append(option);}select.value=data.projects.some(project=>project.id===selected)?selected:UNFILED;}
  function refresh(){
    error('library-error','');const data=library.read();if(!data.projects.some(item=>item.id===selectedProject))selectedProject=UNFILED;
    const project=data.projects.find(item=>item.id===selectedProject),query=$('library-search').value.trim().toLowerCase();
    $('project-list').replaceChildren();for(const item of data.projects){const count=data.compositions.filter(record=>record.projectId===item.id).length,button=el('button','project-tab');button.type='button';button.dataset.project=item.id;button.setAttribute('aria-pressed',String(item.id===selectedProject));button.append(el('span','',item.name),el('small','',String(count)));$('project-list').append(button);}
    $('library-project-title').textContent=project.name;$('rename-project').disabled=selectedProject===UNFILED;
    const items=data.compositions.filter(item=>item.projectId===selectedProject&&item.score.title.toLowerCase().includes(query)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    $('composition-list').replaceChildren();
    if(!items.length){const empty=el('div','library-empty');empty.append(el('h3','',query?'No matching compositions':'A place for your music'),el('p','',query?'Try a different title.':'Save a composition here, or start a new one.'));$('composition-list').append(empty);}
    for(const item of items){const card=el('article','composition-card');card.dataset.composition=item.id;const summary=el('div','composition-card-summary');summary.append(el('h3','',item.score.title),el('p','',`${item.score.key} major · ${item.score.meter} · ${new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date(item.updatedAt))}`));const actions=el('div','composition-card-actions');for(const [key,label]of [['open','Open'],['rename','Rename'],['move','Move'],['duplicate','Duplicate'],...(library.remove?[['delete','Delete']]:[]),...(library.shareUrl?[['link','Copy link']]:[])]){const button=el('button',key==='open'?'button primary':'text-button',label);button.type='button';button.dataset.action=key;button.setAttribute('aria-label',`${label} ${item.score.title}`);actions.append(button);}card.append(summary,actions);$('composition-list').append(card);}
  }
  function showView(view,{focus=true}={}){
    const editing=view==='editor';document.body.dataset.view=view;$('editor-view').hidden=!editing;$('projects-view').hidden=editing;$('save-composition').hidden=!editing;$('save-status').hidden=!editing;
    $('projects-open').setAttribute('aria-pressed',String(!editing));$('editor-open').setAttribute('aria-pressed',String(editing));document.title=editing?'Composer · Notation Studio':'Composer · Projects';
    window.scrollTo({top:0,behavior:'auto'});onViewChange?.(view);if(!editing&&focus)$('projects-heading').focus({preventScroll:true});
  }
  function showLibrary({focus=true}={}){showView('projects',{focus});try{refresh();refreshCurrent();}catch(exception){error('library-error',exception.message);}}
  function resume(){showView('editor');onResume?.();}
  function startNew(){switchTo(()=>{activeId=null;revision=null;lastSig=null;preferredProject=selectedProject;remember();showView('editor');onNew();refreshCurrent();});}
  function activate(item){item=library.read().compositions.find(record=>record.id===item.id);if(!item)throw new Error('This composition no longer exists.');activeId=item.id;revision=item.revision;preferredProject=item.projectId;selectedProject=item.projectId;remember();showView('editor');onOpen(item.score);lastSig=JSON.stringify(getScore());refreshCurrent();}
  async function switchTo(callback){
    if(getScore().input?.trim()&&!isSaved()&&!await autosave()){pendingSwitch=callback;$('switch-dialog').showModal();return;}
    callback();
  }
  function showSave(done=null){
    try{const data=library.read(),item=currentRecord(data);afterSave=done;error('save-error','');$('save-name').value=getScore().title||'Untitled composition';fillProjects($('save-project'),item?.projectId||preferredProject);$('save-copy').checked=false;$('save-copy-label').hidden=!item;$('save-dialog-title').textContent=item?'Save composition':'Save a composition';$('save-new-project').value='';$('save-dialog').showModal();$('save-name').focus();}catch(exception){notify(exception.message);}
  }
  function showAction(kind,item=null){
    action={kind,item};error('library-action-error','');$('library-action-name-label').hidden=kind==='move';$('library-action-project-label').hidden=kind!=='move';
    $('library-action-title').textContent=kind==='project'?'Rename project':kind==='move'?'Move composition':'Rename composition';
    $('library-action-name').value=kind==='project'?library.read().projects.find(project=>project.id===selectedProject).name:item.score.title;
    $('library-action-name').required=kind!=='move';$('library-action-name').maxLength=kind==='project'?80:100;
    if(kind==='move')fillProjects($('library-action-project'),item.projectId);
    $('library-action-dialog').showModal();
  }
  $('projects-open').addEventListener('click',()=>showLibrary());$('projects-home').addEventListener('click',event=>{event.preventDefault();showLibrary();});$('resume-editor').addEventListener('click',resume);$('editor-open').addEventListener('click',resume);$('new-score').addEventListener('click',startNew);$('save-composition').addEventListener('click',()=>showSave());
  for(const [button,dialog]of [['cancel-save','save-dialog'],['close-save','save-dialog'],['cancel-library-action','library-action-dialog'],['close-library-action','library-action-dialog']])$(button).addEventListener('click',()=>$(dialog).close());
  $('project-list').addEventListener('click',event=>{const button=event.target.closest('[data-project]');if(!button)return;selectedProject=button.dataset.project;remember();$('library-search').value='';refresh();});
  $('library-search').addEventListener('input',refresh);
  $('create-project-form').addEventListener('submit',mutation(async event=>{event.preventDefault();try{const project=await library.createProject($('new-project-name').value);selectedProject=project.id;remember();$('new-project-name').value='';refresh();notify('Project created.');}catch(exception){error('library-error',exception.message);}}));
  $('rename-project').addEventListener('click',()=>showAction('project'));
  $('library-new-composition').addEventListener('click',startNew);
  $('composition-list').addEventListener('click',mutation(async event=>{const button=event.target.closest('[data-action]'),card=button?.closest('[data-composition]');if(!card)return;try{const item=library.read().compositions.find(record=>record.id===card.dataset.composition);if(!item)throw new Error('This composition no longer exists.');if(button.dataset.action==='open')switchTo(()=>activate(item));else if(button.dataset.action==='link'){await navigator.clipboard.writeText(library.shareUrl(item.id));notify('Public link copied. Anyone with it can view and play this composition.');}else if(button.dataset.action==='delete'){if(!window.confirm(`Delete “${item.score.title}”? This cannot be undone. Download a library backup first if you may want it back.`))return;await library.remove(item.id);if(item.id===activeId){activeId=null;revision=null;lastSig=null;remember();}refresh();refreshCurrent();notify('Composition deleted.');}else if(button.dataset.action==='duplicate'){await library.duplicate(item.id);refresh();notify('Composition duplicated.');}else showAction(button.dataset.action,item);}catch(exception){error('library-error',exception.message);}}));
  $('library-action-form').addEventListener('submit',mutation(async event=>{event.preventDefault();try{
    let updated;if(action.kind==='project')await library.renameProject(selectedProject,$('library-action-name').value);else if(action.kind==='move')updated=await library.move(action.item.id,$('library-action-project').value);else updated=await library.rename(action.item.id,$('library-action-name').value);
    if(updated?.id===activeId){revision=updated.revision;preferredProject=updated.projectId;if(action.kind==='rename')onSaved({...getScore(),title:updated.score.title});remember();}
    $('library-action-dialog').close();refresh();refreshCurrent();notify('Updated.');
  }catch(exception){error('library-action-error',exception.message);}}));
  $('save-add-project').addEventListener('click',mutation(async()=>{try{const project=await library.createProject($('save-new-project').value);fillProjects($('save-project'),project.id);$('save-new-project').value='';error('save-error','');}catch(exception){error('save-error',exception.message);}}));
  $('save-composition-form').addEventListener('submit',mutation(async event=>{event.preventDefault();try{
    const item=await library.save({...getScore(),title:$('save-name').value},$('save-project').value,$('save-copy').checked?null:activeId,$('save-copy').checked?null:revision);
    activeId=item.id;revision=item.revision;preferredProject=item.projectId;selectedProject=item.projectId;lastSig=JSON.stringify(item.score);remember();onSaved(item.score);refreshCurrent();$('save-dialog').close();if(!$('projects-view').hidden)refresh();notify('Composition saved to project.');const done=afterSave;afterSave=null;done?.();
  }catch(exception){error('save-error',exception.message);}}));
  $('switch-save').addEventListener('click',()=>{$('switch-dialog').close();const callback=pendingSwitch;pendingSwitch=null;showSave(callback);});
  $('switch-discard').addEventListener('click',()=>{$('switch-dialog').close();const callback=pendingSwitch;pendingSwitch=null;callback?.();});
  $('switch-cancel').addEventListener('click',()=>{pendingSwitch=null;$('switch-dialog').close();});
  $('download-library').addEventListener('click',()=>{try{const blob=new Blob([JSON.stringify(library.backup(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=el('a');link.href=url;link.download=`composer-library-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Library backup downloaded.');}catch(exception){error('library-error',exception.message);}});
  $('restore-library').addEventListener('click',()=>$('library-backup-file').click());
  $('library-backup-file').addEventListener('change',mutation(async event=>{const file=event.target.files?.[0];if(!file)return;try{if(file.size>20000000)throw new Error('Choose a library backup smaller than 20 MB.');const count=await library.restore(JSON.parse(await file.text()));refresh();refreshCurrent();notify(`${count} ${count===1?'composition':'compositions'} added. Existing saves were kept.`);}catch(exception){error('library-error',exception.message);}event.target.value='';}));
  window.addEventListener('storage',event=>{if(event.key===(storage.eventKey?.(LIBRARY_KEY)??LIBRARY_KEY)){refreshCurrent();if(!$('projects-view').hidden)try{refresh();}catch(exception){error('library-error',exception.message);}}});
  window.addEventListener('composer-library-refreshed',()=>{refreshCurrent();if(!$('projects-view').hidden)refresh();});
  refreshCurrent();showLibrary({focus:false});document.addEventListener('visibilitychange',()=>{if(document.hidden)autosave();});window.addEventListener('pagehide',autosave);
  return {refreshCurrent,scheduleAutosave,showLibrary,detach(){activeId=null;revision=null;lastSig=null;preferredProject=UNFILED;remember();refreshCurrent();}};
}

// Direct editing on the staff: drag across repeated notes to merge them, right-click a long note to split it.
const NAMES={16:'whole',12:'dotted half',8:'half',6:'dotted quarter',4:'quarter',3:'dotted eighth',2:'eighth',1:'sixteenth'};
export const tokensOf=text=>String(text).replace(/\|+/g,' | ').trim().split(/\s+/).filter(Boolean);
const beatsText=units=>String(units/4);
const baseName=token=>token.replace(/:.*$/,'');
const sameNote=(a,b)=>a.rest===b.rest&&a.swara===b.swara&&!!a.accidental===!!b.accidental&&(a.octaveShift||0)===(b.octaveShift||0);
export function mergeTokens(tokens,events,from,to){
  const lo=Math.min(from,to),hi=Math.max(from,to);if(lo===hi)return null;
  for(let id=lo+1;id<=hi;id++)if(!sameNote(events[lo],events[id]))return null;
  const units=events.slice(lo,hi+1).reduce((sum,event)=>sum+event.units,0),indexes=eventIndexes(tokens);
  const out=[];let eventId=-1;
  tokens.forEach((token,index)=>{
    if(token==='|'){if(eventId>=lo&&eventId<hi)return;out.push(token);return;}
    eventId++;
    if(eventId===lo)out.push(`${baseName(token)}:${beatsText(units)}`);else if(eventId>lo&&eventId<=hi)return;else out.push(token);
  });
  return indexes.length?out:null;
}
const eventIndexes=tokens=>tokens.map((token,index)=>token==='|'?-1:index).filter(index=>index>=0);
export function splitOptions(units){
  const step=units%4===0?4:units%2===0?2:0,results=[];
  if(!step||units<2*step)return results;
  const walk=(left,parts)=>{
    if(results.length>=12||parts.length>4)return;
    if(!left){if(parts.length>1)results.push(parts);return;}
    for(let part=step;part<=left;part+=step)if(NAMES[part]&&(left!==units||part<units))walk(left-part,[...parts,part]);
  };
  walk(units,[]);
  return results.sort((a,b)=>a.length-b.length||0);
}
export function splitTokens(tokens,eventId,parts){
  const out=[];let current=-1;
  for(const token of tokens){
    if(token==='|'){out.push(token);continue;}
    current++;
    if(current===eventId)for(const part of parts)out.push(`${baseName(token)}:${beatsText(part)}`);else out.push(token);
  }
  return out;
}
export function tagNotes(root,renderedNotes){
  for(const entry of renderedNotes){
    const element=entry.note.getSVGElement?.();
    if(element&&!entry.part.rest&&entry.part.id>=0)element.dataset.eventId=String(entry.part.id);
    else if(element&&entry.part.rest&&entry.part.id>=0)element.dataset.eventId=String(entry.part.id);
  }
}
export function createNoteEditing({root,getScore,getText,setText,notify}){
  let drag=null,menu=null;
  const idOf=target=>{const node=target?.closest?.('[data-event-id]');return node?Number(node.dataset.eventId):null;};
  const nodesFor=id=>[...root.querySelectorAll(`[data-event-id="${id}"]`)];
  function clearMarks(){root.querySelectorAll('.merge-range').forEach(node=>node.classList.remove('merge-range'));}
  function validRange(from,to,events){
    const lo=Math.min(from,to),hi=Math.max(from,to);if(lo===hi)return false;
    for(let id=lo+1;id<=hi;id++)if(!events[id]||!sameNote(events[lo],events[id]))return false;return true;
  }
  root.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;const id=idOf(event.target),score=getScore();
    if(id===null||!score||!score.events[id])return;
    drag={id,events:score.events,moved:false};event.preventDefault();root.classList.add('merging');
  });
  document.addEventListener('pointermove',event=>{
    if(!drag)return;drag.moved=true;clearMarks();
    const hit=idOf(document.elementFromPoint(event.clientX,event.clientY));
    drag.target=hit;
    if(hit!==null&&validRange(drag.id,hit,drag.events))for(let id=Math.min(drag.id,hit);id<=Math.max(drag.id,hit);id++)nodesFor(id).forEach(node=>node.classList.add('merge-range'));
  });
  document.addEventListener('pointerup',()=>{
    if(!drag)return;const {id,target,events}=drag;drag=null;clearMarks();root.classList.remove('merging');
    if(target==null||target===id||!validRange(id,target,events))return;
    const result=mergeTokens(tokensOf(getText()),events,id,target);
    if(result){setText(result.join(' '));notify?.('Notes joined.');}
  });
  function closeMenu(){menu?.remove();menu=null;}
  root.addEventListener('contextmenu',event=>{
    const id=idOf(event.target),score=getScore();
    if(id===null||!score?.events[id]||score.events[id].rest)return;
    const options=splitOptions(score.events[id].units);
    if(!options.length)return;
    event.preventDefault();closeMenu();
    menu=document.createElement('div');menu.className='split-menu';menu.setAttribute('role','menu');
    const title=document.createElement('div');title.className='split-title';title.textContent=`Split ${NAMES[score.events[id].units]||'note'} into`;menu.append(title);
    for(const parts of options){
      const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');
      button.textContent=parts.map(part=>NAMES[part]).join(' + ');
      button.addEventListener('click',()=>{closeMenu();setText(splitTokens(tokensOf(getText()),id,parts).join(' '));});
      menu.append(button);
    }
    document.body.append(menu);
    const {innerWidth,innerHeight}=window,box=menu.getBoundingClientRect();
    menu.style.left=`${Math.min(event.clientX,innerWidth-box.width-8)}px`;menu.style.top=`${Math.min(event.clientY,innerHeight-box.height-8)}px`;
  });
  document.addEventListener('pointerdown',event=>{if(menu&&!menu.contains(event.target))closeMenu();},true);
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenu();});
  window.addEventListener('scroll',closeMenu,true);
}

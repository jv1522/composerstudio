// Direct editing on the staff: drag across repeated notes to merge them, right-click a long note to split it.
const NAMES={16:'whole',12:'dotted half',8:'half',6:'dotted quarter',4:'quarter',3:'dotted eighth',2:'eighth',1:'sixteenth',.5:'thirty-second'};
const MARKS=/[<>!{}]+$/;
const END_MARKS=/[!}]/g;
const marksOf=token=>MARKS.exec(token)?.[0]||'';
const partsLabel=parts=>{const groups=[];for(const part of parts){const last=groups.at(-1);if(last&&last.part===part)last.count++;else groups.push({part,count:1});}return groups.map(({part,count})=>count>1?`${count} × ${NAMES[part]}`:NAMES[part]).join(' + ');};
// A blank line in the notes box starts a new section; it travels through edits as the ¶ token.
export const isBreak=token=>token==='|'||token==='¶';
export const tokensOf=text=>String(text).replace(/\|+/g,' | ').replace(/\n[ \t]*\n\s*/g,' ¶ ').trim().split(/\s+/).filter(Boolean);
export const joinTokens=tokens=>tokens.join(' ').replace(/ ?¶ ?/g,'\n\n');
const beatsText=units=>String(units/4);
const baseName=token=>token.replace(MARKS,'').replace(/:.*$/,'');
const sameNote=(a,b)=>a.rest===b.rest&&a.swara===b.swara&&!!a.accidental===!!b.accidental&&(a.octaveShift||0)===(b.octaveShift||0);
export function mergeTokens(tokens,events,from,to){
  const lo=Math.min(from,to),hi=Math.max(from,to);if(lo===hi)return null;
  for(let id=lo+1;id<=hi;id++)if(!sameNote(events[lo],events[id]))return null;
  const units=events.slice(lo,hi+1).reduce((sum,event)=>sum+event.units,0),indexes=eventIndexes(tokens);
  const out=[];let eventId=-1;
  tokens.forEach((token,index)=>{
    if(isBreak(token)){if(eventId>=lo&&eventId<hi)return;out.push(token);return;}
    eventId++;
    if(eventId===lo){const all=tokens.filter(t=>!isBreak(t)).slice(lo,hi+1).map(marksOf).join(''),marks=marksOf(token).replace(END_MARKS,'')+(all.includes('!')?'!':'')+(all.includes('}')?'}':'');out.push(`${baseName(token)}:${beatsText(units)}${marks}`);}else if(eventId>lo&&eventId<=hi)return;else out.push(token);
  });
  return indexes.length?out:null;
}
const eventIndexes=tokens=>tokens.map((token,index)=>isBreak(token)?-1:index).filter(index=>index>=0);
const FINE={4:[[2,2],[2,1,1],[1,1,2],[1,1,1,1],[.5,.5,.5,.5,.5,.5,.5,.5]],2:[[1,1],[1,.5,.5],[.5,.5,1],[.5,.5,.5,.5]],1:[[.5,.5]]};
export function splitOptions(units){
  if(FINE[units])return FINE[units].map(parts=>[...parts]);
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
    if(isBreak(token)){out.push(token);continue;}
    current++;
    if(current===eventId){const marks=marksOf(token),start=marks.replace(END_MARKS,''),end=(marks.includes('!')?'!':'')+(marks.includes('}')?'}':'');parts.forEach((part,index)=>out.push(`${baseName(token)}:${beatsText(part)}${index===0?start:''}${index===parts.length-1?end:''}`));}else out.push(token);
  }
  return out;
}
// Marks a crescendo (<) or decrescendo (>) on the first note of the range and its end (!) on the last; null clears the range.
export function setHairpin(tokens,from,to,type){
  const lo=Math.min(from,to),hi=Math.max(from,to);let id=-1;
  return tokens.map(token=>{
    if(isBreak(token))return token;
    id++;if(id<lo||id>hi)return token;
    const kept=marksOf(token).replace(/[<>!]/g,''),base=token.replace(MARKS,'');
    if(!type)return base+kept;
    return id===lo?base+(type==='cresc'?'<':'>')+kept:id===hi?base+kept+'!':base+kept;
  });
}
// Slur: { on the first note, } on the last; null clears the range.
export function setSlur(tokens,from,to,on){
  const lo=Math.min(from,to),hi=Math.max(from,to);let id=-1;
  return tokens.map(token=>{
    if(isBreak(token))return token;
    id++;if(id<lo||id>hi)return token;
    const kept=marksOf(token).replace(/[{}]/g,''),base=token.replace(MARKS,'');
    return base+(on&&id===lo?'{':'')+kept+(on&&id===hi?'}':'');
  });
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
    if(hit!==null&&hit!==drag.id)for(let id=Math.min(drag.id,hit);id<=Math.max(drag.id,hit);id++)nodesFor(id).forEach(node=>node.classList.add('merge-range'));
  });
  document.addEventListener('pointerup',event=>{
    if(!drag)return;const {id,target,events}=drag;drag=null;clearMarks();root.classList.remove('merging');
    if(target==null||target===id)return;
    if(!event.shiftKey&&validRange(id,target,events)){
      const result=mergeTokens(tokensOf(getText()),events,id,target);
      if(result){setText(joinTokens(result));notify?.('Notes joined.');}
      return;
    }
    openMenu(event,'Mark these notes',[['Crescendo (getting louder)','cresc'],['Decrescendo (getting softer)','dim'],['Clear crescendo / decrescendo',null],['Slur (connect the notes)','slur'],['Clear slur','unslur']],type=>{const tokens=tokensOf(getText());setText((type==='slur'||type==='unslur'?setSlur(tokens,id,target,type==='slur'):setHairpin(tokens,id,target,type)).join(' '));});
  });
  function closeMenu(){menu?.remove();menu=null;}
  function openMenu(event,heading,items,choose){
    closeMenu();menu=document.createElement('div');menu.className='split-menu';menu.setAttribute('role','menu');
    const title=document.createElement('div');title.className='split-title';title.textContent=heading;menu.append(title);
    for(const [label,value]of items){
      const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');button.textContent=label;
      button.addEventListener('click',()=>{closeMenu();choose(value);});menu.append(button);
    }
    document.body.append(menu);
    const {innerWidth,innerHeight}=window,box=menu.getBoundingClientRect();
    menu.style.left=`${Math.min(event.clientX,innerWidth-box.width-8)}px`;menu.style.top=`${Math.min(event.clientY,innerHeight-box.height-8)}px`;
  }
  root.addEventListener('contextmenu',event=>{
    const id=idOf(event.target),score=getScore();
    if(id===null||!score?.events[id]||score.events[id].rest)return;
    const options=splitOptions(score.events[id].units);
    if(!options.length)return;
    event.preventDefault();
    openMenu(event,`Split ${NAMES[score.events[id].units]||'note'} into`,options.map(parts=>[partsLabel(parts),parts]),parts=>setText(joinTokens(splitTokens(tokensOf(getText()),id,parts))));
  });
  document.addEventListener('pointerdown',event=>{if(menu&&!menu.contains(event.target))closeMenu();},true);
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenu();});
  window.addEventListener('scroll',closeMenu,true);
}

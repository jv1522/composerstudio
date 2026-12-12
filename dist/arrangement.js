export const emptyArrangement=()=>({enabled:false,sections:[],order:[]});
export const sectionName=index=>index===0?'Pallavi':index===1?'Anupallavi':`Charanam ${index-1}`;
export function sectionsFromLines(measures,barsPerLine=2){
  const sections=[];
  for(let startBar=1;startBar<=measures.length;startBar+=Number(barsPerLine)){
    if(sections.length>=64)throw new Error('Use larger sections for scores with more than 64 staff lines.');
    sections.push({id:`section-${sections.length+1}`,name:sectionName(sections.length),startBar,endBar:Math.min(measures.length,startBar+Number(barsPerLine)-1),plays:1});
  }
  return {enabled:true,sections,order:sections.map(section=>section.id)};
}
// Sections follow the writer's paragraphs: a blank line starts the next section.
export function sectionsFromParagraphs(text,score){
  const sizes=String(text).replace(/\|+/g,' ').split(/\n[ \t]*\n/).map(part=>part.trim().split(/\s+/).filter(Boolean).length).filter(Boolean);
  const barCount=score.measures.length,sections=[];let token=0;
  for(const size of sizes){
    const event=score.events[token];token+=size;
    if(!event)break;
    const startBar=Math.floor(event.start/score.barUnits)+1;
    if(sections.length&&startBar<=sections.at(-1).startBar)continue;
    if(sections.length>=64)throw new Error('Use no more than 64 sections.');
    sections.push({id:`section-${sections.length+1}`,name:sectionName(sections.length),startBar,endBar:barCount,plays:1});
  }
  sections.forEach((section,index)=>{if(sections[index+1])section.endBar=sections[index+1].startBar-1;});
  return {enabled:true,sections,order:sections.map(section=>section.id)};
}
export const isOpenEndedSection=section=>section.openEnded===true||section.endBar==null||(typeof section.endBar==='string'&&!section.endBar.trim());
export const sectionEndBar=(section,barCount)=>isOpenEndedSection(section)?barCount:Number(section.endBar);
export function validateArrangement(value,barCount){
  if(value==null)return emptyArrangement();
  if(typeof value!=='object'||!Array.isArray(value.sections)||!Array.isArray(value.order))throw new Error('The section plan must contain sections and a play order.');
  if(value.sections.length>64||value.order.length>128)throw new Error('Keep the plan to 64 sections and 128 play-order steps or fewer.');
  const enabled=value.enabled===true,ids=new Set();
  const sections=value.sections.map((section,index)=>{
    if(!section||typeof section.id!=='string'||!/^section-[a-zA-Z0-9_-]+$/.test(section.id)||ids.has(section.id))throw new Error('Each section needs a unique section ID.');
    ids.add(section.id);
    const openEnded=isOpenEndedSection(section);
    const name=String(section.name??'').trim(),startBar=Number(section.startBar),endBar=sectionEndBar(section,barCount),plays=Number(section.plays??1);
    if(enabled&&(!name||name.length>48))throw new Error(`Give section ${index+1} a name of 1–48 characters.`);
    if(enabled&&(!Number.isInteger(startBar)||!Number.isInteger(endBar)||startBar<1||endBar<startBar))throw new Error(`${name}: enter a valid first and last bar.`);
    if(enabled&&(!Number.isInteger(plays)||plays<1||plays>8))throw new Error(`${name}: choose 1–8 plays per visit.`);
    if(enabled&&endBar>barCount)throw new Error(`${name} ends at bar ${endBar}, but this score has only ${barCount} bars. Update its bar range.`);
    return {id:section.id,name,startBar,endBar,plays,...(openEnded?{openEnded:true}:{})};
  });
  const order=value.order.map(id=>{if(typeof id!=='string'||!ids.has(id))throw new Error('A play-order step refers to a missing section. Choose an existing section.');return id;});
  if(enabled){
    if(!sections.length||!order.length)throw new Error('Add at least one section and one play-order step.');
    const sorted=[...sections].sort((a,b)=>a.startBar-b.startBar);
    for(let index=1;index<sorted.length;index++)if(sorted[index].startBar<=sorted[index-1].endBar)throw new Error(`${sorted[index-1].name} and ${sorted[index].name} overlap. Give each section its own bars.`);
  }
  return {enabled,sections,order};
}
export function playOrderText(arrangement){
  if(!arrangement?.enabled)return '';
  const sections=new Map(arrangement.sections.map(section=>[section.id,section]));
  return arrangement.order.map(id=>{const section=sections.get(id);return section?section.name+(section.plays>1?` ×${section.plays}`:''):'';}).join(' · ');
}
// Rehearsal letters depend on written source position, never on editor names.
export function rehearsalLabels(arrangement){
  const letter=index=>{let text='';for(let n=index+1;n;n=Math.floor((n-1)/26))text=String.fromCharCode(65+(n-1)%26)+text;return text;};
  return new Map([...(arrangement?.sections??[])].sort((a,b)=>a.startBar-b.startBar).map((section,index)=>[section.id,letter(index)]));
}
export function scoreNotation(score){
  const markers=[],signs=[],blocks=[],measures=[],arrangement=score.arrangement;
  if(!arrangement?.enabled||!arrangement.order.length)return {markers,signs,blocks,measures:score.measures.map(notes=>({notes,section:null,visits:null}))};
  const labels=rehearsalLabels(arrangement),byId=new Map(arrangement.sections.map(section=>[section.id,section]));
  const route=arrangement.order.map(id=>byId.get(id));
  const append=(section,visit)=>{const block={section,label:labels.get(section.id),visits:[visit],startBar:measures.length+1};
    for(let source=section.startBar-1;source<section.endBar;source++){
      const sectionStart=source===section.startBar-1,sectionEnd=source===section.endBar-1;
      measures.push({notes:sectionMeasureNotes(score.measures[source],sectionStart,sectionEnd),section,sectionStart,sectionEnd,label:block.label,visits:block.visits,sourceIndex:source});
    }
    block.endBar=measures.length;blocks.push(block);return block;
  };
  const marker=(block,kind,text,extra={})=>markers.push({bar:block.endBar,kind,text,caption:'',...extra});
  let segnoTarget=null;
  const jump=(source,target,mode)=>{
    const dc=target.startBar===1,kind=dc?'dc':'ds';
    marker(source,kind,`${dc?'D.C.':'D.S.'} al ${mode==='coda'?'Coda':'Fine'}`,{mode,targetBar:target.startBar,caption:blocks.some(block=>block.section.plays>1)?'with repeats':''});
    if(!dc&&!segnoTarget){signs.push({bar:target.startBar,kind:'segno',text:'Segno'});segnoTarget=target;}
  };
  // Encode one intermediate return with a single unambiguous Coda destination.
  // Further intermediate returns are written out, rather than numbered jump prose.
  const seen=new Set();let firstReturn=-1;
  route.some((section,index)=>{if(seen.has(section.id)){firstReturn=index;return true;}seen.add(section.id);return false;});
  let remaining=0,codaTarget=null;
  if(firstReturn>=2&&firstReturn<route.length-1){
    route.slice(0,firstReturn).forEach((section,index)=>append(section,index+1));
    codaTarget=blocks.find(block=>block.section.id===route[firstReturn].id);
    codaTarget.visits.push(firstReturn+1);marker(codaTarget,'to-coda','To Coda');
    jump(blocks.at(-1),codaTarget,'coda');remaining=firstReturn+1;
  }
  const last=route.at(-1),prefix=route.slice(remaining,-1);
  const target=blocks.find(block=>block.section.id===last.id);
  const prefixTarget=prefix.findIndex(section=>section.id===last.id);
  const canReturn=prefix.length>0&&(target||prefixTarget>=0)&&(!codaTarget||codaTarget.section.id===last.id);
  const tail=canReturn?prefix:route.slice(remaining);
  tail.forEach((section,index)=>append(section,remaining+index+1));
  if(codaTarget){
    const coda=blocks.find(block=>block.visits.includes(remaining+1));
    signs.push({bar:coda.startBar,kind:'coda',text:'Coda'});
    markers.find(item=>item.mode==='coda').codaBar=coda.startBar;
  }
  if(canReturn){
    const destination=blocks.find(block=>block.section.id===last.id);
    destination.visits.push(route.length);marker(destination,'fine','Fine');jump(blocks.at(-1),destination,'fine');
  }
  return {markers,signs,blocks,measures};
}
export function scoreNavigation(score){const {markers,signs}=scoreNotation(score);return {markers,signs};}
export function sectionMeasureNotes(notes,first,last){
  const clipped=notes.map(note=>({...note}));
  if(first&&clipped[0].tieIn){clipped[0].tieIn=false;clipped[0].first=true;}
  if(last)clipped.at(-1).tieOut=false;
  return clipped;
}
export function buildPerformance(score){
  const arrangement=score.arrangement;
  if(!arrangement.enabled){
    const events=score.events.map(event=>({...event,sectionName:'',pass:1,visit:1}));
    if(score.padding)events.push({id:-1,rest:true,units:score.padding,start:score.totalUnits,sectionName:'',pass:1,visit:1});
    return {events,measures:score.measures.map((notes,index)=>({notes,sourceIndex:index,sectionName:'',sectionStart:false})),totalUnits:score.totalUnits+score.padding};
  }
  const byId=new Map(arrangement.sections.map(section=>[section.id,section]));
  const events=[],measures=[];let position=0;
  arrangement.order.forEach((id,visitIndex)=>{
    const section=byId.get(id);
    for(let pass=1;pass<=section.plays;pass++){
      let previous=null;
      for(let sourceIndex=section.startBar-1;sourceIndex<section.endBar;sourceIndex++){
        const first=sourceIndex===section.startBar-1,last=sourceIndex===section.endBar-1;
        // A return starts a new attack, even if the written note crosses the boundary.
        const notes=sectionMeasureNotes(score.measures[sourceIndex],first,last);
        measures.push({notes,sourceIndex,sectionId:section.id,sectionName:section.name,sectionStart:first,pass,visit:visitIndex+1,plays:section.plays});
        for(const note of notes){
          if(previous&&previous.id===note.id&&(note.rest||note.tieIn)){previous.units+=note.units;}
          else{previous={...note,units:note.units,start:position,sectionId:section.id,sectionName:section.name,pass,visit:visitIndex+1};events.push(previous);}
          position+=note.units;
          if(events.length>8192||measures.length>8192)throw new Error('This play order is too long. Use fewer repeats or steps.');
        }
      }
    }
  });
  return {events,measures,totalUnits:position};
}

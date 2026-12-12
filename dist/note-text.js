import {displayTokens,shiftTokenOctave} from './core.js?v=28';
const TOKEN=/[^\s|]+/g;
function tokenSpans(text){return [...text.matchAll(TOKEN)].map(match=>({start:match.index,end:match.index+match[0].length,text:match[0]}));}
export function tokenIndexAt(text,caret){
  const spans=tokenSpans(text);if(!spans.length)return -1;
  const inside=spans.findIndex(span=>caret>=span.start&&caret<=span.end);if(inside>=0)return inside;
  const before=spans.filter(span=>span.end<caret).length;return before?before-1:0;
}
// Everything written to the notes box is shown with octave dots instead of (+1) / (-1).
export function installDottedValue(textarea){
  const native=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');
  Object.defineProperty(textarea,'value',{get(){return native.get.call(this);},set(value){native.set.call(this,displayTokens(value));this.dispatchEvent(new Event('valuechange'));},configurable:true});
}
// Underline the note under the caret and let Up/Down change its octave.
export function createNoteCursor(textarea,{onChange}){
  const wrap=document.createElement('div');wrap.className='note-box';
  const mirror=document.createElement('div');mirror.className='note-mirror';mirror.setAttribute('aria-hidden','true');
  const inner=document.createElement('div');mirror.append(inner);
  textarea.setAttribute('wrap','off');
  mirror.style.color=getComputedStyle(textarea).color;
  textarea.before(wrap);wrap.append(textarea,mirror);
  // The octave dot and its letter are drawn in colour over the (transparent) textarea text.
  function addText(parent,text){
    let last=0;
    for(const match of text.matchAll(/[^\s|]*[\u0307\u0308\u0323\u0324][^\s|]*/g)){
      parent.append(text.slice(last,match.index));
      const token=match[0],found=/([a-z])([\u0307\u0308\u0323\u0324]+)/i.exec(token);
      const up=/[\u0307\u0308]/.test(found[2]),pill=document.createElement('span'),dots=document.createElement('span');
      pill.className=up?'oct-pill oct-up':'oct-pill oct-down';
      dots.className='oct-dots';dots.textContent='•'.repeat([...found[2]].reduce((sum,mark)=>sum+(mark==='\u0308'||mark==='\u0324'?2:1),0));
      pill.append(token.slice(0,found.index),found[1],dots,token.slice(found.index+found[0].length));
      parent.append(pill);
      last=match.index+token.length;
    }
    parent.append(text.slice(last));
  }
  function paint(){
    const style=getComputedStyle(textarea);
    for(const property of ['fontFamily','fontSize','lineHeight','letterSpacing','paddingTop','paddingRight','paddingBottom','paddingLeft'])mirror.style[property]=style[property];
    mirror.style.width=`${textarea.clientWidth}px`;mirror.style.height=`${textarea.clientHeight}px`;
    const text=textarea.value,index=document.activeElement===textarea?tokenIndexAt(text,textarea.selectionStart):-1,span=index>=0?tokenSpans(text)[index]:null;
    inner.replaceChildren();
    if(span){const mark=document.createElement('mark');addText(inner,text.slice(0,span.start));addText(mark,span.text);inner.append(mark);addText(inner,text.slice(span.end)+'\n');}
    else addText(inner,text+'\n');
    inner.style.transform=`translate(${-textarea.scrollLeft}px,${-textarea.scrollTop}px)`;inner.style.width='max-content';inner.style.minWidth='100%';
  }
  for(const type of ['valuechange','input','click','keyup','focus','blur','select','scroll'])textarea.addEventListener(type,()=>requestAnimationFrame(paint));
  new ResizeObserver(paint).observe(textarea);
  document.addEventListener('selectionchange',()=>{if(document.activeElement===textarea)paint();});
  textarea.addEventListener('keydown',event=>{
    if((event.key!=='ArrowUp'&&event.key!=='ArrowDown')||event.shiftKey||event.altKey||event.metaKey||event.ctrlKey)return;
    const text=textarea.value,index=tokenIndexAt(text,textarea.selectionStart);if(index<0)return;
    event.preventDefault();
    const span=tokenSpans(text)[index],next=shiftTokenOctave(span.text,event.key==='ArrowUp'?1:-1);
    if(!next||next===span.text)return;
    textarea.value=text.slice(0,span.start)+next+text.slice(span.end);
    const end=tokenSpans(textarea.value)[index].end;textarea.setSelectionRange(end,end);
    onChange?.();paint();
  });
  paint();return {paint};
}

// Lay the notes out like the sheet: bars divided by |, wrapped to the box width.
// A blank line in the text marks a new section and is kept.
export function formatLines(text,score,maxChars=0){
  const paragraphs=String(text).replace(/\|+/g,' ').split(/\n[ \t]*\n/).map(part=>part.trim().split(/\s+/).filter(Boolean)).filter(part=>part.length);
  const barUnits=score.barUnits,starts=new Map(score.events.map(event=>[event.id,event]));
  const count=paragraphs.reduce((sum,part)=>sum+part.length,0);
  if(!count||starts.size!==count)return null;
  const plain=value=>[...value.normalize('NFD').replace(/[\u0300-\u036f]/g,'')].length;
  let id=0;
  return paragraphs.map(tokens=>{
    // A | is only valid where a bar really ends, so a note tied across a bar line stays in its group.
    const groups=[];
    tokens.forEach((token,index)=>{const event=starts.get(id++);if(!groups.length||event.start%barUnits===0)groups.push({tokens:[],bars:0,start:event.start});const group=groups.at(-1);group.tokens.push(token);group.bars=Math.max(1,Math.ceil((event.start+event.units-group.start)/barUnits));});
    groups.forEach(group=>{group.text=group.tokens.join(' ');});
    const lines=[];
    if(maxChars>0){
      let line='';
      for(const group of groups){const next=line?`${line} | ${group.text}`:group.text;if(line&&plain(next)>maxChars){lines.push(line);line=group.text;}else line=next;}
      if(line)lines.push(line);
    }else{
      const perLine=Number(score.barsPerLine)||2;
      let line=[],bars=0;
      for(const group of groups){if(line.length&&bars+group.bars>perLine){lines.push(line.join(' | '));line=[];bars=0;}line.push(group.text);bars+=group.bars;}
      if(line.length)lines.push(line.join(' | '));
    }
    return lines.join('\n');
  }).join('\n\n');
}

// How many characters fit on one line of the box right now.
export function visibleChars(textarea){
  const style=getComputedStyle(textarea),context=document.createElement('canvas').getContext('2d');
  context.font=`${style.fontSize} ${style.fontFamily}`;
  const width=context.measureText('M').width||8,inner=textarea.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  return Math.max(12,Math.floor(inner/width)-1);
}

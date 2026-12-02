import {displayTokens,shiftTokenOctave} from './core.js?v=26';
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
  Object.defineProperty(textarea,'value',{get(){return native.get.call(this);},set(value){native.set.call(this,displayTokens(value));},configurable:true});
}
// Underline the note under the caret and let Up/Down change its octave.
export function createNoteCursor(textarea,{onChange}){
  const wrap=document.createElement('div');wrap.className='note-box';
  const mirror=document.createElement('div');mirror.className='note-mirror';mirror.setAttribute('aria-hidden','true');
  const inner=document.createElement('div');mirror.append(inner);
  mirror.style.color=getComputedStyle(textarea).color;
  textarea.before(wrap);wrap.append(textarea,mirror);
  // The octave dot and its letter are drawn in colour over the (transparent) textarea text.
  function addText(parent,text){
    let last=0;
    for(const match of text.matchAll(/([a-z])([\u0307\u0308\u0323\u0324]+)/gi)){
      parent.append(text.slice(last,match.index));
      const up=/[\u0307\u0308]/.test(match[2]),dots=document.createElement('span');
      dots.className=up?'oct-dots oct-up':'oct-dots oct-down';dots.textContent='•'.repeat([...match[2]].reduce((sum,mark)=>sum+(mark==='\u0308'||mark==='\u0324'?2:1),0));
      parent.append(match[1],dots);
      last=match.index+match[0].length;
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
    inner.style.transform=`translateY(${-textarea.scrollTop}px)`;
  }
  for(const type of ['input','click','keyup','focus','blur','select','scroll'])textarea.addEventListener(type,()=>requestAnimationFrame(paint));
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

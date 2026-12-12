import {emptyArrangement,sectionsFromParagraphs,rehearsalLabels} from './arrangement.js?v=18';
const letterName=index=>{let text='';for(let n=index+1;n;n=Math.floor((n-1)/26))text=String.fromCharCode(65+(n-1)%26)+text;return text;};
// One section per paragraph (blank line) of the notes, named A, B, C…; the play order is typed as letters, e.g. ABACADAE.
export function createArrangementEditor(root,{scoreForLines,getText,onChange,onError}){
  const input=root.querySelector('#play-order'),hint=root.querySelector('[data-order-hint]'),errorBox=root.querySelector('#arrangement-error');
  const parse=()=>[...input.value.toUpperCase().replace(/[\s,·\-]+/g,'')];
  function lines(){try{return sectionsFromParagraphs(getText(),scoreForLines()).sections.map((section,index)=>({...section,name:letterName(index)}));}catch{return [];}}
  function problem(){
    const letters=parse(),available=lines().map(section=>section.name);
    if(!letters.length)return '';
    if(!available.length)return 'Create your sheet music first, then enter a play order.';
    const bad=[...new Set(letters.filter(letter=>!available.includes(letter)))];
    if(bad.length)return `${bad.join(', ')} ${bad.length===1?'is':'are'} not a section. Available: ${available[0]}–${available.at(-1)}.`;
    if(letters.length>128)return 'Keep the play order to 128 steps or fewer.';
    return '';
  }
  function refresh(){
    const available=lines();
    hint.textContent=available.length?`Sections: ${available.map(section=>section.name).join(' ')} (a blank line starts a new section). Leave blank to play ${available[0].name}–${available.at(-1).name} in order.`:'Sections appear as you create sheet music.';
    const message=problem();errorBox.textContent=message;errorBox.hidden=!message;input.toggleAttribute('aria-invalid',Boolean(message));
  }
  input.addEventListener('input',()=>{refresh();onChange();});
  return {
    get(){
      const sections=lines(),letters=parse();
      if(!sections.length||!letters.length||problem())return emptyArrangement();
      const ids=new Map(sections.map(section=>[section.name,section.id]));
      return {enabled:true,sections:sections.map(({id,name,startBar,endBar,plays})=>({id,name,startBar,endBar,plays})),order:letters.map(letter=>ids.get(letter))};
    },
    set(arrangement){
      if(arrangement?.enabled&&arrangement.order?.length){const labels=rehearsalLabels(arrangement);input.value=arrangement.order.map(id=>labels.get(id)??'').join('');}
      else input.value='';
      refresh();
    },
    problem,
    refresh
  };
}

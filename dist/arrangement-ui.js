import {emptyArrangement,sectionsFromLines,sectionName,playOrderText,isOpenEndedSection,sectionEndBar} from './arrangement.js?v=17';
const copy=value=>JSON.parse(JSON.stringify(value));
export function createArrangementEditor(root,{scoreForLines,onChange,onApply,onError}){
  let value=emptyArrangement();
  const find=selector=>root.querySelector(selector);
  const button=(text,action,className='button subtle')=>{const element=document.createElement('button');element.type='button';element.className=className;element.textContent=text;element.addEventListener('click',action);return element;};
  function edited(){onChange();updateSummary();}
  function updateSummary(){find('[data-arrangement-status]').textContent=value.enabled?`${value.sections.length} ${value.sections.length===1?'section':'sections'} · ${value.order.length} ${value.order.length===1?'step':'steps'}`:'Off';find('[data-order-preview]').textContent=playOrderText(value)||'Add sections and choose the order in which they should play.';}
  function field(labelText,accessibleName,current,type,onInput,allowBlank=false){
    const label=document.createElement('label');label.className='arrangement-field';const caption=document.createElement('span');caption.textContent=labelText;
    const input=document.createElement(type==='select'?'select':'input');input.setAttribute('aria-label',accessibleName);
    if(type==='select'){for(let count=1;count<=8;count++){const option=new Option(String(count),String(count));input.add(option);}}
    else{input.type=type;if(type==='number'){input.min='1';input.step='1';}else input.maxLength=48;}
    if(allowBlank){input.placeholder='End';input.title='Leave blank to include all remaining bars.';input.setAttribute('aria-describedby','last-bar-hint');}
    input.value=String(current??'');input.addEventListener('input',()=>{onInput(allowBlank&&input.value===''?null:type==='number'||type==='select'?Number(input.value):input.value);edited();});label.append(caption,input);return label;
  }
  function render(){
    const enabled=find('#arrangement-enabled');enabled.checked=value.enabled;find('[data-arrangement-editor]').hidden=!value.enabled;
    const sectionList=find('[data-section-list]');sectionList.replaceChildren();
    value.sections.forEach((section,index)=>{
      const row=document.createElement('div');row.className='section-definition';row.dataset.sectionId=section.id;
      row.append(field('Name',`Section ${index+1} name`,section.name,'text',name=>section.name=name),field('First bar',`Section ${index+1} first bar`,section.startBar,'number',bar=>section.startBar=bar),field('Last bar',`Section ${index+1} last bar`,isOpenEndedSection(section)?null:section.endBar,'number',bar=>{section.endBar=bar;if(bar===null)section.openEnded=true;else delete section.openEnded;},true),field('Plays',`Section ${index+1} plays per visit`,section.plays,'select',plays=>section.plays=plays));
      const remove=button('×',()=>{value.sections.splice(index,1);value.order=value.order.filter(id=>id!==section.id);render();edited();},'arrangement-link');remove.setAttribute('aria-label',`Remove section ${index+1}`);remove.title=`Remove section ${index+1}`;row.append(remove);sectionList.append(row);
    });
    const orderList=find('[data-order-list]');orderList.replaceChildren();
    value.order.forEach((id,index)=>{
      const row=document.createElement('div');row.className='play-order-step';
      const step=document.createElement('span');step.className='order-step-number';step.textContent=index+1;
      const select=document.createElement('select');select.setAttribute('aria-label',`Play-order step ${index+1}`);
      value.sections.forEach(section=>select.add(new Option(section.name+(section.plays>1?` · ${section.plays} plays`:''),section.id)));
      select.value=id;select.addEventListener('change',()=>{value.order[index]=select.value;edited();});
      const controls=document.createElement('div');controls.className='order-step-actions';
      const move=offset=>{[value.order[index],value.order[index+offset]]=[value.order[index+offset],value.order[index]];render();edited();};
      const earlier=button('Up',()=>move(-1),'arrangement-link'),later=button('Down',()=>move(1),'arrangement-link'),remove=button('×',()=>{value.order.splice(index,1);render();edited();},'arrangement-link');
      earlier.disabled=index===0;later.disabled=index===value.order.length-1;
      earlier.setAttribute('aria-label',`Move step ${index+1} earlier`);later.setAttribute('aria-label',`Move step ${index+1} later`);remove.setAttribute('aria-label',`Remove step ${index+1}`);
      earlier.title='Move earlier';later.title='Move later';remove.title='Remove step';controls.append(earlier,later,remove);row.append(step,select,controls);orderList.append(row);
    });
    find('#add-play-step').disabled=!value.sections.length;find('#pallavi-pattern').disabled=value.sections.length<2;updateSummary();
  }
  find('#arrangement-enabled').addEventListener('change',()=>{
    try{if(find('#arrangement-enabled').checked){if(!value.sections.length){const score=scoreForLines();value=sectionsFromLines(score.measures,score.barsPerLine);}else value.enabled=true;}else value.enabled=false;render();edited();onApply();}
    catch(error){value.enabled=false;render();onError(error.message);}
  });
  find('#add-section').addEventListener('click',()=>{
    try{
      const score=scoreForLines();if(value.sections.length>=64)throw new Error('This score already has 64 sections.');
      let startBar=1;while(startBar<=score.measures.length&&value.sections.some(section=>startBar>=section.startBar&&startBar<=sectionEndBar(section,score.measures.length)))startBar++;
      if(startBar>score.measures.length)throw new Error('All bars already belong to a section. Shorten a section’s bar range to split it, or add more notes first.');
      let endBar=Math.min(score.measures.length,startBar+score.barsPerLine-1);
      for(const section of value.sections)if(section.startBar>startBar)endBar=Math.min(endBar,section.startBar-1);
      let nameIndex=value.sections.length,name=sectionName(nameIndex);while(value.sections.some(section=>section.name===name))name=sectionName(++nameIndex);
      const section={id:`section-${Date.now().toString(36)}-${value.sections.length}`,name,startBar,endBar,plays:1};
      value.sections.push(section);value.order.push(section.id);render();edited();
    }catch(error){onError(error.message);}
  });
  find('#add-play-step').addEventListener('click',()=>{if(value.order.length>=128){onError('Use 128 play-order steps or fewer.');return;}if(value.sections.length){value.order.push(value.sections[0].id);render();edited();}});
  find('#pallavi-pattern').addEventListener('click',()=>{value.order=[value.sections[0].id];for(const section of value.sections.slice(1))value.order.push(section.id,value.sections[0].id);render();edited();});
  find('#apply-arrangement').addEventListener('click',()=>{onApply();render();});
  render();
  return {get:()=>copy(value),set:next=>{value=next&&Array.isArray(next.sections)&&Array.isArray(next.order)?copy(next):emptyArrangement();render();},refresh:render};
}

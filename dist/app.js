import {KEYS,scaleMapping,inputNoteFor,convertInputNotation,compileScore,transposeScore,toMusicXML,toMIDI,vexDuration,layoutRows,noteLabel,dottedLabelText} from './core.js?v=28';
import {playNote,preload} from './instrument.js?v=3';
import {emptyArrangement,scoreNotation,rehearsalLabels,sectionsFromParagraphs} from './arrangement.js?v=18';
import {createNoteEditing,tagNotes,tokensOf,isBreak,joinTokens} from './note-editing.js?v=6';
import {installDottedValue,createNoteCursor,formatLines,visibleChars} from './note-text.js?v=10';
import {scheduleBacking,scheduleMood,tonicPitchClass} from './backing.js?v=2';
import {createPiano} from './keyboard.js?v=4';
import {createArrangementEditor} from './arrangement-ui.js?v=19';
import {createScoreView} from './score-layout.js?v=30';
import {applySheetTheme,highlightPlayedNote,SCORE_INK} from './score-theme.js?v=17';
import {createProjectLibrary} from './library-ui.js?v=20';
import {openCloudSession} from './cloud-session.js';
import {exportVideo,videoFormat} from './video-export.js?v=5';
import {loadSystem,saveSystem,applySystemTheme} from './system-preference.js?v=1';
const cloud=await openCloudSession();
const draftStorage=cloud.storage;
const $=id=>document.getElementById(id);
const fields=['title','key','meter','duration','octave','input','tempo','labels','barsPerLine','inputNotation','composerName'];
const storageKey='carnatic-etudes-score-v1';
const initial={title:'Morning light',key:'D',meter:'4/4',duration:'1',octave:'4',input:'sa ri ga ma | pa dha ni sa(+1)\nsa(+1) ni dha pa | ma ga ri sa',tempo:'90',labels:'swara',barsPerLine:'2',inputNotation:'swara',composerName:'',arrangement:emptyArrangement()};
let currentScore=null,dirty=false,toastTimer,saveTimer,playSession=null,audioContext=null;
let cursor=null,blankRender=false,renderedNotes=[],barBoxes=[],currentInputNotation='swara',currentInputKey='D';
let arrangementEditor,libraryUI,piano;
const scoreView=createScoreView({viewport:$('score-viewport'),content:$('score-pages'),printRoot:$('print-score')});
const fieldElement=id=>$(id==='input'?'notes':id);
const readFields=()=>Object.fromEntries(fields.map(id=>[id,id==='composerName'?fieldElement(id).value.trim():fieldElement(id).value]));
const readForm=()=>({...readFields(),arrangement:arrangementEditor?.get()??emptyArrangement()});
const scoreConfig=score=>({...Object.fromEntries(fields.map(id=>[id,score[id]])),arrangement:score.arrangement??emptyArrangement()});
function setForm(config){cursor=null;for(const id of fields)fieldElement(id).value=config[id]??initial[id];arrangementEditor.set(config.arrangement);currentInputNotation=$('inputNotation').value;currentInputKey=$('key').value;updateCount();updatePaletteMapping(readForm());}
function showError(message){$('error').textContent=message;$('error').hidden=false;}
arrangementEditor=createArrangementEditor($('arrangement-panel'),{scoreForLines:()=>compileScore({...readFields(),arrangement:emptyArrangement()}),getText:()=>$('notes').value,onChange:()=>{$('error').hidden=true;changed();}});
const displayPitch=p=>p.name.replace('#','♯').replace('b','♭')+p.octave;
const displayKey=key=>key.replace('#','♯').replace('b','♭');
$('score-scale').replaceChildren(...[...$('key').options].map(option=>{const copy=option.cloneNode(true);copy.value=option.value;copy.textContent=`${option.textContent} major`;return copy;}));
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function updateCount(){const count=$('notes').value.trim().split(/\s+|\|+/).filter(Boolean).length;$('token-count').textContent=`${count} ${count===1?'note':'notes'}`;}
function persist(){try{draftStorage.setItem(storageKey,JSON.stringify({draft:readForm(),rendered:currentScore?scoreConfig(currentScore):null}));$('save-status').innerHTML='<svg><use href="#i-check"/></svg>Draft saved on this device';}catch{$('save-status').textContent='Storage unavailable';$('save-status').title='Export a score project to save a copy.';}libraryUI?.refreshCurrent();libraryUI?.scheduleAutosave();}
function changed(){arrangementEditor?.refresh();dirty=true;$('pending').hidden=false;$('save-status').textContent='Saving…';updateCount();clearTimeout(saveTimer);saveTimer=setTimeout(persist,300);}
function updatePaletteMapping(config){
  const notes=scaleMapping(config.key,Number(config.octave)),mode=config.inputNotation||'swara';
  $('score-scale').value=config.key;
  $('tonic-label').textContent=`Tonic (${mode==='swara'?'Sa':mode==='solfege'?'Do':displayKey(config.key)})`;
  const names={swara:'Carnatic notes',solfege:'Solfège notes',western:'Western notes'};
  $('notes-label').textContent=names[mode];$('input-caption').textContent=mode==='swara'?'SWARA INPUT':mode==='solfege'?'SOLFÈGE INPUT':'WESTERN INPUT';
  const buttons=[...document.querySelectorAll('.swara-palette button')];
  notes.forEach((note,index)=>{const button=buttons[index],text=noteLabel(note,mode).text;button.dataset.note=inputNoteFor(note.swara,note.octaveShift,config.key,mode);button.textContent=text+(note.octaveShift?'⁺':'');button.title=`Insert ${button.dataset.note} · ${displayPitch(note.pitch)}`;});
  const alternatives=['swara','solfege','western'].filter(system=>system!==mode);
  alternatives.forEach((system,index)=>{
    const row=document.createDocumentFragment(),container=$(`palette-equivalent-${index+1}`);container.className=`palette-equivalents palette-${system}`;container.setAttribute('aria-label',`${names[system]} equivalents`);
    for(const note of notes){
      const label=document.createElement('span');label.textContent=noteLabel(note,system).text;label.title=`${inputNoteFor(note.swara,note.octaveShift,config.key,system)} · ${displayPitch(note.pitch)}`;
      if(note.octaveShift){label.className='palette-octave-up';label.setAttribute('aria-label',`${label.textContent}, one octave higher`);}
      row.append(label);
    }
    container.replaceChildren(row);
  });
  const code=text=>{const node=document.createElement('code');node.textContent=text;return node;},tonic=inputNoteFor('sa',0,config.key,mode);
  piano?.refresh();
  $('note-hint').replaceChildren('Use ',code(tonic+'(+1)'),' for an octave up, ',code(tonic+':2'),' for 2 beats, and ',code('rest'),' for a pause.');
}
function changeInputNotation(){
  const next=$('inputNotation').value;
  try{
    const input=convertInputNotation($('notes').value,currentInputNotation,next,$('key').value);stopPlayback();$('notes').value=input;currentInputNotation=next;
    if(currentScore&&!dirty){currentScore.input=input;currentScore.inputNotation=next;}else changed();
    updatePaletteMapping(readForm());clearTimeout(saveTimer);persist();
  }catch(error){$('inputNotation').value=currentInputNotation;showError(error.message);}
}
function changeScale(key){
  const previousKey=currentInputKey,config={...readForm(),key:previousKey};
  try{
    const score=config.input.trim()?transposeScore(config,key):null;
    stopPlayback();$('key').value=key;currentInputKey=key;
    if(score){$('notes').value=score.input;commitScore(score);if(key!==previousKey)cloud.track('score_transposed',{scale:key,notation:score.inputNotation});}
    else{changed();renderEmpty();clearTimeout(saveTimer);persist();}
  }catch(error){
    $('key').value=previousKey;currentInputKey=previousKey;$('notes').value=config.input;updatePaletteMapping(readForm());showError(error.message);
  }
}

function svgText(svg,text,x,y,size,color,anchor='start',family='DM Sans, sans-serif',weight='400') {const el=document.createElementNS('http://www.w3.org/2000/svg','text');el.textContent=text;for(const [key,value]of Object.entries({x,y,'font-size':size,fill:color,stroke:'none','text-anchor':anchor,'font-family':family,'font-weight':weight}))el.setAttribute(key,value);svg.append(el);return el;}
function wrapScoreText(text,maxLength){const lines=[];let line='';for(const word of text.split(' ')){if(line&&line.length+word.length+1>maxLength){lines.push(line);line='';}line+=(line?' ':'')+word;}if(line)lines.push(line);return lines;}
function render(score){
  if(!window.Vex?.Flow)throw new Error('The notation library could not load. Refresh the page to try again.');
  const VF=window.Vex.Flow;
  // Without a play order, a letter marks the start of each blank-line-separated paragraph.
  const paragraphLetters=new Map(blankRender?[[0,'A']]:sectionsFromParagraphs($('notes').value,score).sections.map((section,index)=>[section.startBar-1,String.fromCharCode(65+index%26)]));
  const root=document.createDocumentFragment();renderedNotes=[];barBoxes=[];
  const navigation=scoreNotation(score);
  const rows=layoutRows(navigation.measures.map(measure=>measure.notes),score.barsPerLine).map(row=>row.map(measure=>({...measure,...navigation.measures[measure.index]})));
  const maxDots=Math.max(0,...score.events.map(event=>Math.abs(event.octaveShift||0)));
  const maxMarkers=Math.max(0,...navigation.measures.map((_,index)=>navigation.markers.filter(marker=>marker.bar===index+1).length));
  const lowestPitch=Math.min(60,...score.events.filter(event=>!event.rest).map(event=>event.pitch.midi));
  const rowHeight=180+Math.max(0,maxDots-2)*6+(maxMarkers?maxMarkers*75+Math.max(0,60-lowestPitch)*2:0);
  const rowsPerPage=rows.length;
  const pageGroups=[rows];
  const allParts=[];
  pageGroups.forEach((pageRows,pageIndex)=>{
    const page=document.createElement('div');page.className='score-page';
    const rowWidths=pageRows.map(row=>row.reduce((sum,m,index)=>sum+Math.max(4,m.notes.length)*34+(index===0?160:22),84));
    const width=Math.max(1000,...rowWidths);
    const height=Math.max(640,190+pageRows.length*rowHeight);
    const renderer=new VF.Renderer(page,VF.Renderer.Backends.SVG);renderer.resize(width,height);const context=renderer.getContext();
    const svg=page.querySelector('svg');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.removeAttribute('width');svg.removeAttribute('height');svg.style.removeProperty('width');svg.style.removeProperty('height');svg.setAttribute('role','img');svg.setAttribute('aria-label',`${score.title}, ${displayKey(score.key)} major, ${score.meter}, page ${pageIndex+1}`);
    svg.dataset.scoreWidth=width;svg.dataset.headerBottom=128;
    const pageTitle=svgText(svg,score.title,width/2,48,26,'#273b30','middle','Lora, Georgia, serif','500');
    if(score.title.length>45)pageTitle.setAttribute('font-size','23');
    svgText(svg,`${displayKey(score.key)} major  ·  ${score.meter}`,width/2,75,12,'#8b9a8d','middle');
    if(score.composerName)svgText(svg,score.composerName,width-45,108,score.composerName.length>60?12:14,'#617566','end');
    svgText(svg,`♩ = ${score.tempo}`,45,108,16,'#617566');
    pageRows.forEach((row,rowOffset)=>{
      let x=42;const y=150+rowOffset*rowHeight;const rowWidth=width-84;
      const rowLabels=[],rowNavigation=[];
      const weights=row.map((m,i)=>Math.max(4,m.notes.length)+(i===0?1.8:0));const sum=weights.reduce((a,b)=>a+b,0);
      const systemGroup=context.openGroup('score-system');systemGroup.setAttribute('data-bars',row.length);systemGroup.setAttribute('data-score-system','');
      row.forEach((measure,measureOffset)=>{
        const staveWidth=rowWidth*weights[measureOffset]/sum;
        const stave=new VF.Stave(x,y,staveWidth);
        if(measureOffset===0){stave.addClef('treble').addKeySignature(score.key);if(pageIndex===0&&rowOffset===0)stave.addTimeSignature(score.meter);}
        const sectionStart=measure.sectionStart?measure.section:null;
        const sectionEnd=measure.sectionEnd?measure.section:null;
        if(sectionStart?.plays>1)stave.setBegBarType(VF.Barline.type.REPEAT_BEGIN);
        if(sectionEnd?.plays>1)stave.setEndBarType(VF.Barline.type.REPEAT_END);else if(measure.index===navigation.measures.length-1)stave.setEndBarType(VF.Barline.type.END);
        stave.setContext(context).draw();
        for(const sign of navigation.signs.filter(sign=>sign.bar===measure.index+1)){
          const group=context.openGroup('navigation-sign');group.setAttribute('data-navigation-kind',sign.kind);group.setAttribute('data-bar',sign.bar);
          if(['segno','coda'].includes(sign.kind))VF.Glyph.renderGlyph(context,x+6,y-48,22,sign.kind,{category:sign.kind});
          else svgText(systemGroup,sign.text,x+3,y-43,12,'#304d39');
          context.closeGroup();
        }
        const rowLetter=paragraphLetters.get(measure.index),lineStart=!measure.section&&rowLetter!==undefined;
        if(sectionStart||lineStart){const text=svgText(systemGroup,measure.label??rowLetter,x+3,y-22,13,'#304d39','start','DM Sans, sans-serif','600');text.setAttribute('class','rehearsal-label');const box=document.createElementNS('http://www.w3.org/2000/svg','rect');for(const [key,value]of Object.entries({x:x-2,y:y-37,width:Math.max(22,(measure.label??rowLetter).length*11+9),height:22,fill:'none',stroke:'#304d39','stroke-width':1}))box.setAttribute(key,value);systemGroup.insertBefore(box,text);}
        if(sectionEnd?.plays>1)svgText(systemGroup,`${sectionEnd.plays}×`,x+staveWidth-9,y-5,11,'#567a60','end');
        if(measureOffset===0)svgText(systemGroup,String(measure.index+1),x+3,y-3,11,'#abb5ac');
        const markers=navigation.markers.filter(marker=>marker.bar===measure.index+1);
        if(markers.length)rowNavigation.push({markers,x,width:staveWidth});
        const writtenParts=measure.notes;
        const notes=writtenParts.map(part=>{
          const note=new VF.StaveNote({clef:'treble',keys:[part.rest?'b/4':part.pitch.vexKey],duration:vexDuration(part),auto_stem:true});
          if(!part.rest&&part.accidental){
            const signature=(KEYS[score.key]||[]).find(name=>name[0]===part.pitch.step),signed=signature?(signature[1]==='#'?1:signature[1]==='b'?-1:0):0;
            if(signed!==part.pitch.alter)note.addModifier(new VF.Accidental(part.pitch.alter>0?'#':part.pitch.alter<0?'b':'n'));
          }
          if(part.duration.dot)VF.Dot.buildAndAttach([note],{all:true});
          if(!part.rest&&part.first&&score.labels!=='none'){
            const label=noteLabel(part,score.labels);
            const annotation=new VF.Annotation(label.text).setFont('DM Sans',12,400).setVerticalJustification(VF.Annotation.VerticalJustify.BOTTOM);
            note.addModifier(annotation);rowLabels.push({label,annotation,note});
          }
          allParts.push({part,note,context,rowGroup:systemGroup,row:pageIndex*rowsPerPage+rowOffset,pageIndex});
          renderedNotes.push({part,note,svg,visits:measure.visits});return note;
        });
        const voice=new VF.Voice({num_beats:score.numerator,beat_value:score.denominator});voice.addTickables(notes);
        const compound=score.denominator===8&&score.numerator%3===0;
        const beams=VF.Beam.generateBeams(notes,{groups:compound?[new VF.Fraction(3,8)]:[new VF.Fraction(1,4)],beam_rests:false});
        new VF.Formatter().joinVoices([voice]).formatToStave([voice],stave,{align_rests:false});voice.draw(context,stave);beams.forEach(beam=>beam.setContext(context).draw());
        {const NS='http://www.w3.org/2000/svg',make=(cls,rx,ry,w,h)=>{const r=document.createElementNS(NS,'rect');r.setAttribute('class',cls);r.setAttribute('x',rx);r.setAttribute('y',ry);r.setAttribute('width',w);r.setAttribute('height',h);return r;};
          const overlay=document.createElementNS(NS,'g'),fill=make('bar-fill',x+1,y-8,staveWidth-2,120),beatCount=compound?score.numerator/3:score.numerator,beats=[];overlay.setAttribute('class','bar-overlay');overlay.append(fill);
          for(let b=0;b<beatCount;b++){const w=(staveWidth-2)/beatCount,beat=make('bar-beat',x+1+b*w+3,y+106,Math.max(2,w-6),5);beats.push(beat);overlay.append(beat);}
          svg.insertBefore(overlay,svg.firstChild);barBoxes[measure.index]={overlay,fill,beats};}
        x+=staveWidth;
      });
      // Align labels below the whole system, leaving room above and below for octave dots.
      const labels=rowLabels.map(item=>({...item,group:svg.querySelector(`#vf-${item.annotation.getAttribute('id')}`)})).map(item=>({...item,textElement:item.group?.querySelector('text')})).filter(item=>item.textElement);
      const aboveDots=Math.max(0,...labels.map(item=>item.label.octaveShift));
      const baseline=labels.length?Math.max(0,...labels.map(item=>Number(item.textElement.getAttribute('y'))))+aboveDots*5:y+95;
      for(const {label,group,textElement,note} of labels){
        textElement.setAttribute('y',baseline);group.setAttribute('data-octave-shift',label.octaveShift);
        group.setAttribute('aria-label',`${label.text}${label.octaveShift?`, ${Math.abs(label.octaveShift)} ${Math.abs(label.octaveShift)===1?'octave':'octaves'} ${label.octaveShift>0?'higher':'lower'}`:''}`);
        const center=note.getModifierStartXY(VF.Modifier.Position.ABOVE,0).x;
        for(let dotIndex=0;dotIndex<Math.abs(label.octaveShift);dotIndex++){
          const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
          dot.setAttribute('cx',center);dot.setAttribute('cy',label.octaveShift>0?baseline-15-dotIndex*5:baseline+6+dotIndex*5);dot.setAttribute('r','1.3');dot.setAttribute('fill','#526e59');dot.setAttribute('stroke','none');dot.setAttribute('class','octave-dot');dot.setAttribute('aria-hidden','true');group.append(dot);
        }
      }
      const belowDots=Math.max(0,...labels.map(item=>-item.label.octaveShift));
      let hairpinBottom=0;
      for(const hairpin of score.hairpins||[]){
        const inRow=allParts.filter(item=>item.rowGroup===systemGroup&&item.part.first&&item.part.id>=hairpin.from&&item.part.id<=hairpin.to);
        if(!inRow.length)continue;
        const x1=inRow[0].note.getAbsoluteX()-2,x2=inRow.at(-1).note.getAbsoluteX()+(inRow.at(-1).part.id===hairpin.to?12:26),hy=baseline+belowDots*5+18;
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',hairpin.type==='cresc'?`M${x2},${hy-6} L${x1},${hy} L${x2},${hy+6}`:`M${x1},${hy-6} L${x2},${hy} L${x1},${hy+6}`);
        for(const [key,value]of Object.entries({class:'hairpin','data-hairpin':hairpin.type,fill:'none',stroke:'#4a4234','stroke-width':1.2,'stroke-linecap':'round','aria-label':hairpin.type==='cresc'?'crescendo':'decrescendo'}))path.setAttribute(key,value);
        systemGroup.append(path);hairpinBottom=hy+16;
      }
      for(const slur of score.slurs||[]){
        const inRow=allParts.filter(item=>item.rowGroup===systemGroup&&item.part.first&&item.part.id>=slur.from&&item.part.id<=slur.to);
        if(!inRow.length)continue;
        const first=inRow[0],last=inRow.at(-1),pick=item=>{const e=item.note.getStemExtents();return Math.min(e.topY,e.baseY);};
        const x1=first.note.getAbsoluteX()+(first.part.id===slur.from?5:-4),x2=last.note.getAbsoluteX()+(last.part.id===slur.to?5:16),top=Math.min(...inRow.map(pick))-3,rise=Math.min(10,5+(x2-x1)/20);
        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',`M${x1},${top} Q${(x1+x2)/2},${top-rise*2} ${x2},${top}`);
        for(const [key,value]of Object.entries({class:'slur','data-slur':'',fill:'none',stroke:'#4a4234','stroke-width':1.4,'stroke-linecap':'round','aria-label':'slur'}))path.setAttribute(key,value);
        systemGroup.append(path);
      }
      const navigationY=Math.max(y+125,baseline+belowDots*5+30,hairpinBottom);
      for(const entry of rowNavigation){
        let markerY=navigationY;
        for(const marker of entry.markers){
          const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.setAttribute('class','score-navigation');group.setAttribute('data-navigation-kind',marker.kind);group.setAttribute('data-bar',marker.bar);group.setAttribute('aria-label',[marker.text,marker.caption].filter(Boolean).join('. '));systemGroup.append(group);
          const maxLength=Math.max(12,Math.floor((entry.width-18)/8));
          for(const line of wrapScoreText(marker.text,maxLength)){const text=svgText(group,line,entry.x+entry.width-9,markerY,16,'#223d2b','end','Georgia, serif','600');text.setAttribute('font-style','italic');group.append(text);markerY+=19;}
          for(const line of wrapScoreText(marker.caption,Math.max(16,Math.floor((entry.width-18)/6.5)))){group.append(svgText(group,line,entry.x+entry.width-9,markerY,12,'#577260','end'));markerY+=16;}
          markerY+=12;
        }
      }
      context.closeGroup();
    });
    const pageNumber=svgText(svg,String(pageIndex+1),width-43,height-29,10,'#a1aea2','end');pageNumber.setAttribute('data-score-footer','');pageNumber.setAttribute('data-page-number','');
    root.append(page);
  });
  for(let i=1;i<allParts.length;i++){
    const prev=allParts[i-1],next=allParts[i];if(!prev.part.tieOut||!next.part.tieIn||prev.part.id!==next.part.id)continue;
    const draw=(first,last,ctx,parent)=>{const group=ctx.openGroup('score-tie');new VF.StaveTie({first_note:first,last_note:last,first_indices:[0],last_indices:[0]}).setContext(ctx).draw();ctx.closeGroup();parent.append(group);};
    if(prev.row===next.row)draw(prev.note,next.note,prev.context,prev.rowGroup);else{draw(prev.note,null,prev.context,prev.rowGroup);draw(null,next.note,next.context,next.rowGroup);}
  }
  $('score-pages').replaceChildren(root);
  applySheetTheme($('score-pages').querySelector('svg'));
  scoreView.set($('score-pages').querySelector('svg'));tagNotes($('score-pages'),renderedNotes);placeSeekCaret();
  const noteCount=score.events.filter(n=>!n.rest).length,restCount=score.events.filter(n=>n.rest).length;
  $('score-stats').textContent=`${noteCount} ${noteCount===1?'note':'notes'}${restCount?` · ${restCount} ${restCount===1?'rest':'rests'}`:''} · ${navigation.measures.length} ${navigation.measures.length===1?'bar':'bars'} · ${score.meter}${score.arrangement.enabled?` · ${score.performance.measures.length} bars played`:''}`;
  $('score-notice').replaceChildren();const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.innerHTML='<use href="#i-check"/>';$('score-notice').append(icon,document.createTextNode(score.padding?`Final bar filled with ${score.padding/4} ${score.padding===4?'beat':'beats'} of rests`:'Ready to practice'));
  updatePaletteMapping(readForm());
}
// A blinking bar marks where the next note will go; it only shows while the pointer is over the sheet/keyboard area.
function placeSeekCaret(){
  const svg=$('score-pages').querySelector('svg');if(!svg)return;svg.querySelector('.seek-caret')?.remove();
  const entries=renderedNotes.filter(entry=>entry.part.id>=0&&entry.note.getSVGElement?.());if(!entries.length)return;
  const inside=!blankRender&&cursor!==null?entries.find(entry=>entry.part.id===cursor&&entry.part.first):null;
  const target=inside||(blankRender?entries[0]:entries.reduce((best,entry)=>entry.part.id>=best.part.id?entry:best));
  const element=target.note.getSVGElement(),box=element.getBBox(),staves=[...(element.closest('.vf-score-system')?.querySelectorAll('.vf-stave')||[])];
  if(!staves.length)return;
  const staveBox=staves[0].getBBox(),lastBox=staves.at(-1).getBBox(),x=blankRender||inside?box.x-8:Math.min(box.x+box.width+14,lastBox.x+lastBox.width-6);
  const caret=document.createElementNS('http://www.w3.org/2000/svg','rect');
  for(const [key,value]of Object.entries({class:'seek-caret',x,y:staveBox.y+10,width:3,height:Math.max(40,staveBox.height-30),rx:1.5,opacity:0,'pointer-events':'none'}))caret.setAttribute(key,value);
  svg.append(caret);
}
function commitScore(compiled){
  if(cursor!==null&&cursor>=compiled.events.length)cursor=null;
  stopPlayback();render(compiled);currentScore=compiled;arrangementEditor.set(compiled.arrangement);dirty=false;$('pending').hidden=true;$('error').hidden=true;$('notes').removeAttribute('aria-invalid');clearTimeout(saveTimer);persist();
}
function generate({quiet=false}={}){
  const orderProblem=arrangementEditor.problem();if(orderProblem){showError(orderProblem);return false;}
  try{commitScore(compileScore(readForm()));if(!quiet)toast('Your sheet music is ready.');return true;}
  catch(error){showError(error.message);$('notes').setAttribute('aria-invalid','true');return false;}
}
function blankScore(){
  const config=readFields(),meter=/^\s*(\d{1,2})\s*\/\s*(2|4|8|16)\s*$/.exec(config.meter),beats=meter?meter[1]*4/meter[2]:4;
  return compileScore({...config,input:Array(Number(config.barsPerLine)).fill(`rest:${beats}`).join(' '),arrangement:emptyArrangement()});
}
function renderEmpty(){
  try{blankRender=true;render(blankScore());blankRender=false;$('score-stats').textContent='Press a piano key to add your first note';$('score-notice').textContent='';updatePaletteMapping(readForm());}
  catch{
    blankRender=false;scoreView.clear();$('score-pages').replaceChildren();const empty=document.createElement('div');empty.className='empty-score';const heading=document.createElement('h3');heading.textContent='Every melody starts with a note.';const p=document.createElement('p');p.textContent='Press a piano key to add your first note.';empty.append(heading,p);$('score-pages').append(empty);$('score-stats').textContent='Your next musical idea starts here';$('score-notice').textContent='';updatePaletteMapping(readForm());
  }
}
async function sound(midi){
  try{const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;audioContext??=new AudioContextClass();await audioContext.resume();await preload(audioContext,[midi]);playNote(audioContext,{midi,when:audioContext.currentTime+.02,duration:.7});}catch{}
}
let entryTimer;
function entryChanged(delay=0){
  changed();clearTimeout(entryTimer);
  const apply=()=>{if(!$('notes').value.trim()){currentScore=null;renderEmpty();return;}generate({quiet:true});};
  if(delay)entryTimer=setTimeout(apply,delay);else apply();
}
function tidy(){const box=$('notes');if(!currentScore||!box.value.trim())return;const text=formatLines(box.value,currentScore,visibleChars(box));if(text&&text!==box.value)box.value=text;}
// cursor is the index of the note the next key replaces; null means "after the last note".
function showCursor(){const viewport=$('score-viewport'),keep=viewport.scrollTop;placeSeekCaret();viewport.scrollTop=keep;requestAnimationFrame(()=>$('score-pages').querySelector('.seek-caret')?.scrollIntoView({block:'nearest',inline:'nearest'}));}
function addToken(token){
  stopPlayback();const box=$('notes'),count=currentScore?.events.length||0;
  if(cursor!==null&&cursor<count){
    let id=-1;const keep=$('score-viewport').scrollTop;
    box.value=joinTokens(tokensOf(box.value).map(item=>{
      if(isBreak(item))return item;id++;if(id!==cursor)return item;
      return token+(/:[^<>!{}]*/.exec(item)?.[0]||'')+(/[<>!{}]+$/.exec(item)?.[0]||'');
    }));
    cursor++;entryChanged();tidy();$('score-viewport').scrollTop=keep;showCursor();return;
  }
  cursor=null;box.value=`${box.value.trim()} ${token}`.trim();entryChanged();tidy();revealEnd();
}
function revealEnd(){requestAnimationFrame(()=>requestAnimationFrame(()=>scoreView.scrollToEnd()));}
function removeLast(){
  stopPlayback();const box=$('notes'),count=currentScore?.events.length||0;
  if(cursor!==null&&cursor<count){
    if(cursor===0)return;
    let id=-1;box.value=joinTokens(tokensOf(box.value).filter(item=>isBreak(item)||++id!==cursor-1));
    cursor--;entryChanged();tidy();showCursor();return;
  }
  const tokens=box.value.trim().split(/\s+/).filter(Boolean);
  while(tokens.at(-1)==='|')tokens.pop();tokens.pop();while(tokens.at(-1)==='|')tokens.pop();
  box.value=tokens.join(' ');entryChanged();tidy();revealEnd();
}
function moveCursor(step){
  const count=currentScore?.events.length||0;if(!count)return;
  const next=(cursor??count)+step;if(next<0)return;
  if(next>count){if(currentScore.totalUnits%currentScore.barUnits)addToken('rest');return;}
  cursor=next===count?null:next;showCursor();
}
let overSheet=false;
{const sheet=document.querySelector('.preview-section');sheet.addEventListener('mouseenter',()=>{overSheet=true;});sheet.addEventListener('mouseleave',()=>{overSheet=false;});}
document.addEventListener('keydown',event=>{
  if(!overSheet||event.ctrlKey||event.metaKey||event.altKey||(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')||document.querySelector('dialog[open]')||event.target.closest?.('input,select,textarea,[contenteditable]'))return;
  event.preventDefault();moveCursor(event.key==='ArrowRight'?1:-1);
});
$('score-pages').addEventListener('click',event=>{
  const hit=event.target.closest?.('[data-event-id]');if(!hit||!currentScore)return;
  const id=Number(hit.dataset.eventId),count=currentScore.events.length;if(!Number.isInteger(id)||id<0||id>=count)return;
  cursor=id;showCursor();
});
$('notes').addEventListener('input',()=>{cursor=null;});
installDottedValue($('notes'));$('notes').addEventListener('blur',tidy);new ResizeObserver(()=>{if(document.activeElement!==$('notes'))tidy();}).observe($('notes'));createNoteCursor($('notes'),{onChange:()=>entryChanged()});
createNoteEditing({root:$('score-pages'),getScore:()=>currentScore,getText:()=>$('notes').value,setText:text=>{const keep=$('score-viewport').scrollTop;cursor=null;$('notes').value=text;entryChanged();tidy();$('score-viewport').scrollTop=keep;},notify:toast});
piano=createPiano($('piano'),{getConfig:()=>readFields(),onNote:note=>{addToken(note.token);sound(note.midi);},onRest:()=>addToken('rest'),onBackspace:removeLast});
document.addEventListener('change',event=>{if(event.target.matches?.('select'))event.target.blur();});
function stopPlayback(){scoreView.resetFollow?.();if(!playSession)return;playSession.stopped=true;cancelAnimationFrame(playSession.frame);for(const timer of playSession.timers)clearTimeout(timer);for(const oscillator of playSession.oscillators){try{oscillator.stop();}catch{}}playSession.box?.overlay.classList.remove('active');for(const n of playSession.lit||[])highlightPlayedNote(n,false);playSession=null;$('score-viewport').classList.remove('reveal-play');$('score-pages').querySelectorAll('.unrevealed').forEach(el=>el.classList.remove('unrevealed'));$('score-pages').querySelectorAll('[data-reveal-clip]').forEach(el=>{el.removeAttribute('clip-path');el.removeAttribute('data-reveal-clip');});$('score-pages').querySelectorAll('clipPath.reveal-clip').forEach(el=>el.remove());$('play').classList.remove('playing');$('play').innerHTML='<svg><use href="#i-play"/></svg><span>Listen</span>';$('playback-status').hidden=true;}
async function play(){
  if(playSession){stopPlayback();return;}
  if((dirty||!currentScore)&&!generate({quiet:true}))return;
  try{
    const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)throw new Error('Audio playback is not supported in this browser. You can export MIDI instead.');
    cloud.track('playback_started',{scale:currentScore.key,notation:currentScore.inputNotation,tempo:currentScore.tempo});
    audioContext??=new AudioContext();await audioContext.resume();await preload(audioContext,currentScore.performance.events.filter(e=>!e.rest).map(e=>e.pitch.midi));
    const session={stopped:false,timers:[],oscillators:[],cues:[],lit:[],frame:0,box:null,ahead:null};playSession=session;
    const start=audioContext.currentTime+.1,beatSeconds=60/currentScore.tempo;
    $('play').classList.add('playing');$('play').innerHTML='<svg><use href="#i-stop"/></svg><span>Stop</span>';
    // Reveal mode: the page stays fixed; notes (and the beams/ties that join them) fade in as they are played.
    const scoreRoot=$('score-pages');$('score-viewport').classList.add('reveal-play');
    for(const r of renderedNotes)r.note.getSVGElement()?.classList.add('unrevealed');
    const joins=[...scoreRoot.querySelectorAll('.vf-beam,.vf-curve,.vf-stavetie')].map(el=>({el,system:el.closest('[data-score-system]'),right:el.getBoundingClientRect().right}));
    joins.forEach(j=>j.el.classList.add('unrevealed'));const reached=new Map();
    // Slurs and hairpins grow with the notes: a clip rectangle widens as each note is played.
    const growing=[...scoreRoot.querySelectorAll('.hairpin,.slur')].map((el,index)=>{
      const svg=el.ownerSVGElement,bbox=el.getBBox(),screen=el.getBoundingClientRect(),clip=document.createElementNS('http://www.w3.org/2000/svg','clipPath'),rect=document.createElementNS('http://www.w3.org/2000/svg','rect');
      clip.setAttribute('id',`reveal-clip-${index}`);clip.setAttribute('class','reveal-clip');
      for(const [key,value]of Object.entries({x:bbox.x-3,y:bbox.y-6,width:0,height:bbox.height+12}))rect.setAttribute(key,value);
      clip.append(rect);(svg.querySelector('defs')||svg.insertBefore(document.createElementNS('http://www.w3.org/2000/svg','defs'),svg.firstChild)).append(clip);
      el.setAttribute('clip-path',`url(#reveal-clip-${index})`);el.setAttribute('data-reveal-clip','');
      return {el,rect,bbox,screen,system:el.closest('[data-score-system]')};
    });
    // Follow the finite play order; merge tied fragments within each section visit.
    for(const event of currentScore.performance.events){
      const offset=event.start/4*beatSeconds,duration=event.units/4*beatSeconds;
      if(!event.rest){session.oscillators.push(playNote(audioContext,{midi:event.pitch.midi,when:start+offset,duration:event.legato?duration+.06:duration,volume:(event.vol??.8)/.8}));}
      session.cues.push({at:start+offset,event});
    }
    // Cues follow the audio clock (minus output latency) so the highlight lands with the heard note.
    const endAt=start+currentScore.performance.totalUnits/4*beatSeconds+.2;
    const unitsPerBeat=currentScore.denominator===8&&currentScore.numerator%3===0?6:16/currentScore.denominator,bars=[],beatCues=[];
    let position=0;currentScore.performance.measures.forEach((measure,index)=>{const units=measure.notes.reduce((sum,note)=>sum+note.units,0);bars.push({sourceIndex:measure.sourceIndex});
      for(let beat=0;beat*unitsPerBeat<units;beat++)beatCues.push({at:start+(position+beat*unitsPerBeat)/4*beatSeconds,bar:index,beat});position+=units;});
    session.oscillators.push(...scheduleBacking(audioContext,{mode:$('backing').value,beats:beatCues,beatSeconds:unitsPerBeat/4*beatSeconds,beatsPerBar:Math.round(currentScore.performance.measures[0]?.notes.reduce((t,n)=>t+n.units,0)/unitsPerBeat)||currentScore.numerator}));
    const barSpans=currentScore.performance.measures.map((measure,index)=>{const at=beatCues.find(c=>c.bar===index&&c.beat===0).at;
      return {at,end:(beatCues.find(c=>c.bar===index+1&&c.beat===0)?.at)??endAt-.2,notes:measure.notes.filter(n=>!n.rest).map(n=>({pc:n.pitch.midi%12,units:n.units}))};});
    session.oscillators.push(...scheduleMood(audioContext,{mood:$('mood').value,bars:barSpans,beats:beatCues,beatSeconds:unitsPerBeat/4*beatSeconds,tonicPc:tonicPitchClass(KEYS[currentScore.key][0])}));
    let next=0,nextBeat=0;const tick=()=>{
      if(session.stopped)return;
      const heard=audioContext.currentTime-(audioContext.outputLatency||audioContext.baseLatency||0)+.008;
      let beatCue=null;while(nextBeat<beatCues.length&&beatCues[nextBeat].at<=heard)beatCue=beatCues[nextBeat++];
      if(beatCue){const box=barBoxes[bars[beatCue.bar].sourceIndex];
        if(box){if(session.box!==box){session.box?.overlay.classList.remove('active');box.overlay.classList.add('active');session.box=box;session.ahead=barBoxes[bars[Math.min(bars.length-1,beatCue.bar+1)].sourceIndex]?.fill;}
          box.beats.forEach((el,i)=>el.classList.toggle('current',i===beatCue.beat));}}
      let cue=null;while(next<session.cues.length&&session.cues[next].at<=heard)cue=session.cues[next++];
      if(cue){const event=cue.event,matches=r=>r.part.id===event.id&&(!r.visits||r.visits.includes(event.visit));
        for(const n of session.lit||[])highlightPlayedNote(n,false);
        session.lit=[];
        for(const r of renderedNotes)if(matches(r)){const node=r.note.getSVGElement();node.classList.remove('unrevealed');highlightPlayedNote(node,true);session.lit.push(node);const system=node.closest('[data-score-system]');reached.set(system,Math.max(reached.get(system)||0,node.getBoundingClientRect().right));}
        for(const g of growing){const edge=reached.get(g.system)||0;if(edge<=g.screen.left)continue;const full=edge>=g.screen.right-1,ratio=g.bbox.width/Math.max(1,g.screen.width);g.rect.setAttribute('width',full?g.bbox.width+6:Math.min(g.bbox.width+6,(edge-g.screen.left+4)*ratio+3));}
        for(const j of joins)if(j.el.classList.contains('unrevealed')&&(reached.get(j.system)||0)>=j.right-1)j.el.classList.remove('unrevealed');
        scoreView.follow(session.lit[0]);}
      if(audioContext.currentTime>=endAt){stopPlayback();return;}
      session.frame=requestAnimationFrame(tick);};
    session.frame=requestAnimationFrame(tick);
  }catch(error){stopPlayback();toast(error.message||'Audio could not start. Please try again.');}
}
function download(data,filename,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function filename(){return(currentScore.title.replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-')||'composition').slice(0,90);}

// Same audio as Listen, scheduled on a separate context so it can be recorded.
async function scheduleVideoAudio(context,start){
  const score=currentScore,beatSeconds=60/score.tempo;
  await preload(context,score.performance.events.filter(e=>!e.rest).map(e=>e.pitch.midi));
  for(const event of score.performance.events){
    if(event.rest)continue;
    const offset=event.start/4*beatSeconds,duration=event.units/4*beatSeconds;
    playNote(context,{midi:event.pitch.midi,when:start+offset,duration:event.legato?duration+.06:duration,volume:(event.vol??.8)/.8});
  }
  const endAt=start+score.performance.totalUnits/4*beatSeconds+.2;
  const unitsPerBeat=score.denominator===8&&score.numerator%3===0?6:16/score.denominator,beatCues=[];
  let position=0;score.performance.measures.forEach((measure,index)=>{const units=measure.notes.reduce((sum,note)=>sum+note.units,0);
    for(let beat=0;beat*unitsPerBeat<units;beat++)beatCues.push({at:start+(position+beat*unitsPerBeat)/4*beatSeconds,bar:index,beat});position+=units;});
  scheduleBacking(context,{mode:$('backing').value,beats:beatCues,beatSeconds:unitsPerBeat/4*beatSeconds,beatsPerBar:Math.round(score.performance.measures[0]?.notes.reduce((t,n)=>t+n.units,0)/unitsPerBeat)||score.numerator});
  const barSpans=score.performance.measures.map((measure,index)=>({at:beatCues.find(c=>c.bar===index&&c.beat===0).at,end:(beatCues.find(c=>c.bar===index+1&&c.beat===0)?.at)??endAt-.2,notes:measure.notes.filter(n=>!n.rest).map(n=>({pc:n.pitch.midi%12,units:n.units}))}));
  scheduleMood(context,{mood:$('mood').value,bars:barSpans,beats:beatCues,beatSeconds:unitsPerBeat/4*beatSeconds,tonicPc:tonicPitchClass(KEYS[score.key][0])});
}
let videoCancelled=false;
async function makeVideo(){
  if(!videoFormat()){toast('This browser cannot record video. Try Chrome, Edge or Safari.');return;}
  stopPlayback();const dialog=$('video-dialog'),bar=$('video-progress');videoCancelled=false;bar.value=0;$('video-status').textContent='Preparing the animation…';dialog.showModal();
  try{
    const result=await exportVideo({score:currentScore,root:$('score-pages'),renderedNotes,barBoxes,scheduleAudio:scheduleVideoAudio,logoUrl:'icon.svg',isCancelled:()=>videoCancelled,
      onProgress:value=>{bar.value=value;$('video-status').textContent=`Recording ${Math.round(value*100)}% — this runs faster than playback.`;}});
    if(result){download(result.blob,`${filename()}.${result.ext}`,result.blob.type);toast('Video saved.');}
  }catch(error){toast(error.message||'The video could not be recorded.');}
  finally{dialog.close();}
}
async function exportScore(type){
  $('export-menu').hidden=true;$('export-toggle').setAttribute('aria-expanded','false');
  if((dirty||!currentScore)&&!generate({quiet:true}))return;
  cloud.track('score_exported',{scale:currentScore.key,notation:currentScore.inputNotation,format:type});
  const name=filename();
  if(type==='video'){await makeVideo();return;}
  if(type==='pdf'){stopPlayback();await document.fonts.ready;window.print();}
  if(type==='xml')download(toMusicXML(currentScore),`${name}.musicxml`,'application/vnd.recordare.musicxml+xml');
  if(type==='midi')download(toMIDI(currentScore),`${name}.mid`,'audio/midi');
  if(type==='project')download(JSON.stringify({format:'carnatic-etudes',version:1,score:readForm()},null,2),`${name}.json`,'application/json');
  if(type==='svg'){
    stopPlayback();
    const svgs=[...$('score-pages').querySelectorAll('svg')];const namespace='http://www.w3.org/2000/svg';const combined=document.createElementNS(namespace,'svg');combined.setAttribute('xmlns',namespace);combined.setAttribute('stroke',SCORE_INK);combined.setAttribute('stroke-width','0.3');combined.setAttribute('fill',SCORE_INK);combined.setAttribute('font-family','Arial, sans-serif');const sizes=svgs.map(s=>s.viewBox.baseVal);const width=Math.max(...sizes.map(s=>s.width));const height=sizes.reduce((sum,s)=>sum+s.height,0);combined.setAttribute('viewBox',`0 0 ${width} ${height}`);combined.setAttribute('width',width);combined.setAttribute('height',height);const background=document.createElementNS(namespace,'rect');background.setAttribute('width','100%');background.setAttribute('height','100%');background.setAttribute('fill','#f3e3c3');combined.append(background);let y=0;svgs.forEach((s,i)=>{const group=document.createElementNS(namespace,'g');group.setAttribute('transform',`translate(0 ${y})`);for(const child of s.children)group.append(child.cloneNode(true));combined.append(group);y+=sizes[i].height;});download(new XMLSerializer().serializeToString(combined),`${name}.svg`,'image/svg+xml');
  }
}
$('score-form').addEventListener('submit',event=>{event.preventDefault();generate();});
for(const id of fields)fieldElement(id).addEventListener('input',()=>{
  if(id==='inputNotation'){changeInputNotation();return;}
  if(id==='key'){changeScale($('key').value);return;}
  if(id==='barsPerLine'){stopPlayback();arrangementEditor.refresh();entryChanged();tidy();}
  else if(id==='labels'&&currentScore&&!dirty){stopPlayback();currentScore.labels=$('labels').value;render(currentScore);persist();}
  else if(id==='input'){entryChanged(450);}
  else{if(id==='octave')updatePaletteMapping(readForm());entryChanged(350);}
});
$('score-scale').addEventListener('input',event=>changeScale(event.target.value));
$('play').addEventListener('click',play);
$('notes').addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();generate();}});
document.querySelectorAll('[data-note]').forEach(button=>button.addEventListener('click',()=>{const editor=$('notes'),start=editor.selectionStart,end=editor.selectionEnd,token=button.dataset.note;const before=editor.value.slice(0,start),after=editor.value.slice(end);const text=(before&&!/\s$/.test(before)?' ':'')+token+(after&&!/^\s/.test(after)?' ':'');editor.setRangeText(text,start,end,'end');editor.focus();changed();}));
$('load-example').addEventListener('click',()=>{libraryUI?.detach();setForm({...readForm(),...initial,title:'Morning light'});generate({quiet:true});toast('D-major practice example loaded.');});
for(const id of ['open-guide','footer-guide'])$(id).addEventListener('click',()=>$('guide').showModal());
for(const id of ['close-guide','guide-done'])$(id).addEventListener('click',()=>$('guide').close());
$('export-toggle').addEventListener('click',()=>{const isOpen=$('export-menu').hidden;$('export-menu').hidden=!isOpen;$('export-toggle').setAttribute('aria-expanded',String(isOpen));});
document.addEventListener('click',event=>{if(!event.target.closest('.export-wrap')){$('export-menu').hidden=true;$('export-toggle').setAttribute('aria-expanded','false');}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){$('export-menu').hidden=true;$('export-toggle').setAttribute('aria-expanded','false');}});
$('video-cancel').addEventListener('click',()=>{videoCancelled=true;});
document.querySelectorAll('[data-export]').forEach(button=>button.addEventListener('click',()=>exportScore(button.dataset.export)));
$('import-project').addEventListener('click',()=>{$('export-menu').hidden=true;$('export-toggle').setAttribute('aria-expanded','false');$('project-file').click();});
$('project-file').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{if(file.size>500000)throw new Error('Choose a score project smaller than 500 KB.');const project=JSON.parse(await file.text());if(project.format!=='carnatic-etudes'||project.version!==1||!project.score)throw new Error('Choose a Composer score project (.json).');compileScore(project.score);libraryUI?.detach();setForm(project.score);generate({quiet:true});toast('Score project opened.');}catch(error){toast(error.message||'This score project could not be opened.');}event.target.value='';});
window.addEventListener('pagehide',stopPlayback);
let restored=null;try{restored=JSON.parse(draftStorage.getItem(storageKey)||'null');}catch{}
setForm(restored?.draft||{...initial,title:'Untitled composition',input:''});
try{if(restored?.rendered)currentScore=compileScore(restored.rendered);}catch{currentScore=null;}
dirty=!currentScore||fields.some(key=>String(readForm()[key])!==String(currentScore[key]))||JSON.stringify(readForm().arrangement)!==JSON.stringify(currentScore.arrangement);
$('pending').hidden=!dirty;renderEmpty();

const swaraSample=initial.input;
function applySystem(system,{sync}){
  applySystemTheme(document.documentElement,system);$('system-select').value=system;
  initial.inputNotation=initial.labels=system;
  initial.input=system==='swara'?swaraSample:convertInputNotation(swaraSample,'swara',system,'D');
  if(!sync)return;
  for(const id of ['inputNotation','labels'])if($(id).value!==system){$(id).value=system;$(id).dispatchEvent(new Event('input'));}
}
function chooseSystem(system){saveSystem(draftStorage,system);applySystem(system,{sync:true});}
const savedSystem=loadSystem(draftStorage);
if(savedSystem)applySystem(savedSystem,{sync:!restored?.draft});
else if(!cloud.publicView){
  $('system-chooser').addEventListener('click',event=>{const option=event.target.closest('[data-system]');if(!option)return;chooseSystem(option.dataset.system);$('system-chooser').close();});
  $('system-chooser').showModal();
}
$('system-select').addEventListener('input',event=>chooseSystem(event.target.value));

libraryUI=createProjectLibrary({
  getScore:readForm,notify:toast,storage:draftStorage,repository:cloud.repository,

  onViewChange:view=>{if(view==='projects'){stopPlayback();clearTimeout(saveTimer);persist();}else scoreView.fit();},
  onResume:()=>{if(currentScore)render(currentScore);else if($('notes').value.trim())generate({quiet:true});else renderEmpty();},
  onOpen:score=>{cloud.track('composition_opened',{scale:score.key,notation:score.inputNotation});stopPlayback();setForm(score);generate({quiet:true});},
  onSaved:score=>{setForm(score);if(!$('editor-view').hidden)generate({quiet:true});else{try{currentScore=compileScore(score);dirty=false;persist();}catch{dirty=true;}}},
  onNew:()=>{stopPlayback();setForm({...initial,title:'Untitled composition',input:''});currentScore=null;dirty=true;$('pending').hidden=false;$('error').hidden=true;renderEmpty();persist();$('title').focus();}
});
if(cloud.notice)toast(cloud.notice);
cloud.publicView?.mount({notify:toast,show:score=>{stopPlayback();setForm(score);generate({quiet:true});document.body.dataset.view='editor';$('projects-view').hidden=true;$('editor-view').hidden=false;scoreView.fit();}});

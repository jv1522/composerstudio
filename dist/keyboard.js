import {SWARAS,pitchFor,inputNoteFor,dottedLabelText} from './core.js?v=24';
// A chromatic piano starting at Sa. The Q/number row is the main (lowest) range; the Z row continues above it.
const LOWER=['z','s','x','d','c','v','g','b','h','n','j','m'];
const UPPER=['q','2','w','3','e','r','5','t','6','y','7','u','i','9','o','0','p'];
const INTERVALS=[0,2,4,5,7,9,11],BLACK=new Set([1,3,6,8,10]);
const WESTERN=name=>name.replace('#','♯').replace('b','♭');
const KEYS=[...UPPER,...LOWER];
function degreeFor(semitone){const step=semitone%12,shift=Math.floor(semitone/12),exact=INTERVALS.indexOf(step);return exact>=0?{swara:SWARAS[exact],accidental:0,shift}:{swara:SWARAS[INTERVALS.indexOf(step-1)],accidental:1,shift};}
export function createPiano(root,{getConfig,onNote,onRest,onBackspace}){
  const host=root.querySelector('[data-piano-rows]'),byKey=new Map(),held={left:false,right:false};let current=null;
  const offset=()=>(held.right?1:0)-(held.left?1:0);
  function noteAt(semitone,shiftOctaves){
    const {swara,accidental,shift}=degreeFor(semitone),config=current.config;
    const pitch=pitchFor(swara,shift+shiftOctaves,config.key,Number(config.octave),accidental);
    return {token:inputNoteFor(swara,shift+shiftOctaves,config.key,current.mode,accidental),midi:pitch.midi};
  }
  function refresh(){
    const config=getConfig(),mode=config.inputNotation||'swara';byKey.clear();current={config,mode};
    const strip=document.createElement('div');strip.className='piano-strip';let lastWhite=null;
    KEYS.forEach((letter,semitone)=>{
      const {swara,accidental,shift}=degreeFor(semitone),button=document.createElement('button');
      button.type='button';button.tabIndex=-1;
      try{
        const pitch=pitchFor(swara,shift,config.key,Number(config.octave),accidental),black=BLACK.has(((pitch.midi%12)+12)%12);
        const note={token:inputNoteFor(swara,shift,config.key,mode,accidental),midi:pitch.midi};
        button.className=black?'pk-black':'pk-white';button.title=`${note.token} · ${WESTERN(pitch.name)}${pitch.octave}`;
        const main=document.createElement('span');main.className='pk-note';main.textContent=dottedLabelText({swara,accidental,octaveShift:shift,pitch},mode)||swara;
        const kbd=document.createElement('kbd');kbd.textContent=letter.toUpperCase();
        button.append(main);
        if(!black){const west=document.createElement('span');west.className='pk-west';west.textContent=WESTERN(pitch.name)+pitch.octave;button.append(west);}
        button.append(kbd);
        button.addEventListener('click',()=>onNote(note));byKey.set(letter,{button,note,semitone});
        if(black){if(!lastWhite){lastWhite=document.createElement('div');lastWhite.className='pk-slot ghost';strip.append(lastWhite);}lastWhite.append(button);}
        else{lastWhite=document.createElement('div');lastWhite.className='pk-slot';lastWhite.append(button);strip.append(lastWhite);}
      }catch{}
    });
    host.replaceChildren(strip);
  }
  // Keep focus where it was so typing keeps working after a mouse click on a key.
  host.addEventListener('mousedown',event=>event.preventDefault());
  const track=down=>event=>{if(event.code==='ShiftLeft')held.left=down;else if(event.code==='ShiftRight')held.right=down;else return;root.dataset.octave=String(offset());};
  document.addEventListener('keydown',track(true));document.addEventListener('keyup',track(false));
  window.addEventListener('blur',()=>{held.left=held.right=false;root.dataset.octave='0';});
  document.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.repeat||root.offsetParent===null||document.querySelector('dialog[open]'))return;
    const target=event.target;if(target.closest?.('input,select,textarea,[contenteditable]'))return;
    const key=event.code.startsWith('Key')?event.code.slice(3).toLowerCase():event.code.startsWith('Digit')?event.code.slice(5):event.code==='Comma'?',':event.code==='Period'?'.':event.code==='Slash'?'/':event.key.toLowerCase();
    if(key===' '){event.preventDefault();target.blur?.();onRest();return;}
    if(key==='backspace'){event.preventDefault();onBackspace();return;}
    const hit=byKey.get(key);if(!hit)return;
    event.preventDefault();hit.button.classList.add('pressed');setTimeout(()=>hit.button.classList.remove('pressed'),130);
    let note=hit.note;if(offset()){try{note=noteAt(hit.semitone,offset());}catch{return;}}
    onNote(note);
  });
  return {refresh};
}

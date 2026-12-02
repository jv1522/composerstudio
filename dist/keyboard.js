import {SWARAS,pitchFor,inputNoteFor,noteLabel} from './core.js?v=22';
// Two computer-keyboard rows act as white piano keys. Sa sits on the first key (Z); the upper row (Q) starts one octave higher.
const ROWS=[{keys:['q','w','e','r','t','y','u','i','o','p'],first:7},{keys:['z','x','c','v','b','n','m',',','.','/'],first:0}];
const WESTERN=name=>name.replace('#','♯').replace('b','♭');
export function createPiano(root,{getConfig,onNote,onRest,onBackspace}){
  const rowsHost=root.querySelector('[data-piano-rows]'),byKey=new Map();
  function refresh(){
    const config=getConfig(),mode=config.inputNotation||'swara';byKey.clear();
    rowsHost.replaceChildren(...ROWS.map(row=>{
      const el=document.createElement('div');el.className='piano-row';
      row.keys.forEach((key,index)=>{
        const degree=row.first+index,swara=SWARAS[degree%7],shift=Math.floor(degree/7),button=document.createElement('button');
        button.type='button';button.tabIndex=-1;button.className='piano-key';button.dataset.octave=String(shift);
        try{
          const pitch=pitchFor(swara,shift,config.key,Number(config.octave)),label=noteLabel({swara,octaveShift:shift,pitch},mode);
          const note={token:inputNoteFor(swara,shift,config.key,mode),midi:pitch.midi};
          const main=document.createElement('span');main.className='pk-note';main.textContent=label?label.text:swara;
          const west=document.createElement('span');west.className='pk-west';west.textContent=WESTERN(pitch.name)+pitch.octave;
          const kbd=document.createElement('kbd');kbd.textContent=key.toUpperCase();
          button.append(main,west,kbd);button.title=`${note.token} · ${WESTERN(pitch.name)}${pitch.octave}`;
          button.addEventListener('click',()=>onNote(note));byKey.set(key,{button,note});
        }catch{button.disabled=true;const kbd=document.createElement('kbd');kbd.textContent=key.toUpperCase();button.append(kbd);}
        el.append(button);
      });
      return el;
    }));
  }
  // Keep focus where it was so typing keeps working after a mouse click on a key.
  rowsHost.addEventListener('mousedown',event=>event.preventDefault());
  document.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.repeat||root.offsetParent===null||document.querySelector('dialog[open]'))return;
    const target=event.target;if(target.closest?.('input,select,textarea,[contenteditable]'))return;
    const key=event.key.toLowerCase();
    if(key===' '){event.preventDefault();target.blur?.();onRest();return;}
    if(key==='backspace'){event.preventDefault();onBackspace();return;}
    const hit=byKey.get(key);if(!hit)return;
    event.preventDefault();hit.button.classList.add('pressed');setTimeout(()=>hit.button.classList.remove('pressed'),130);onNote(hit.note);
  });
  return {refresh};
}

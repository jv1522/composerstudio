import {validateArrangement,buildPerformance,rehearsalLabels} from './arrangement.js?v=18';
export const SWARAS = ['sa', 'ri', 'ga', 'ma', 'pa', 'dha', 'ni'];
export const SOLFEGE = ['do', 're', 'mi', 'fa', 'so', 'la', 'ti'];
export const INPUT_NOTATIONS = ['swara','solfege','western'];
export const KEYS = {
  C: ['C','D','E','F','G','A','B'],
  Db: ['Db','Eb','F','Gb','Ab','Bb','C'],
  D: ['D','E','F#','G','A','B','C#'],
  Eb: ['Eb','F','G','Ab','Bb','C','D'],
  E: ['E','F#','G#','A','B','C#','D#'],
  F: ['F','G','A','Bb','C','D','E'],
  'F#': ['F#','G#','A#','B','C#','D#','E#'],
  G: ['G','A','B','C','D','E','F#'],
  Ab: ['Ab','Bb','C','Db','Eb','F','G'],
  A: ['A','B','C#','D','E','F#','G#'],
  Bb: ['Bb','C','D','Eb','F','G','A'],
  B: ['B','C#','D#','E','F#','G#','A#']
};
const NATURAL = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const INTERVALS = [0,2,4,5,7,9,11];
const ALIASES = {s:'sa',r:'ri',g:'ga',m:'ma',p:'pa',d:'dha',n:'ni'};
const FIFTHS = {C:0,Db:-5,D:2,Eb:-3,E:4,F:-1,'F#':6,G:1,Ab:-4,A:3,Bb:-2,B:5};
function checkedNotation(mode){if(!INPUT_NOTATIONS.includes(mode))throw new Error('Choose Swaras, Solfège, or Western notes for the input.');return mode;}
export function inputNoteFor(swara,shift=0,key='D',mode='swara',accidental=0){
  checkedNotation(mode);const degree=SWARAS.indexOf(swara);
  if(degree<0||!KEYS[key])throw new Error('Unknown note or tonic.');
  const name=mode==='western'?(accidental?pitchFor(swara,0,key,4,accidental).name:KEYS[key][degree]):accidental<0?(mode==='solfege'?SOLFEGE[degree-1]+'#':swara+'1'):(mode==='solfege'?SOLFEGE[degree]:swara)+(accidental?'#':'');
  return name+(shift?`(${shift>0?'+':''}${shift})`:'');
}
const OCTAVE_MARKS={'\u0307':1,'\u0308':2,'\u0323':-1,'\u0324':-2};
export function octaveMarks(shift){
  const count=Math.abs(shift),above=shift>0,two=above?'\u0308':'\u0324',one=above?'\u0307':'\u0323';
  return two.repeat(Math.floor(count/2))+(count%2?one:'');
}
// The marks sit on the first letter: a dot over a final i would vanish into its own dot.
function dotted(name,shift){return name.slice(0,1)+octaveMarks(shift)+name.slice(1)}
// Dots over (or under) a note name stand for octave shifts: sȧ is sa(+1).
export function displayTokens(text){
  return String(text).replace(/([a-z]+)([#♯])?\(([+-]?\d+)\)/gi,(all,name,accidental,shift)=>dotted(name,Number(shift))+(accidental||''));
}
export function shiftTokenOctave(token,delta){
  const decomposed=token.replace(/\u0131/g,'i').normalize('NFD');let marked=0;
  for(const char of decomposed)marked+=OCTAVE_MARKS[char]||0;
  const match=/^([a-z#♯♭]+)(?:\(([+-]?\d+)\))?(:[^<>!{}]*)?([<>!{}]*)$/i.exec(decomposed.replace(/[\u0300-\u036f]/g,''));
  if(!match||/^(rest|-)$/i.test(match[1]))return null;
  const total=Math.max(-4,Math.min(4,marked+Number(match[2]||0)+delta)),parts=/^(.*?)([#♯])?$/.exec(match[1]);
  return dotted(parts[1],total)+(parts[2]||'')+(match[3]||'')+(match[4]||'');
}
function parseInputToken(token,mode,key){
  const marks=/[<>!{}]+$/.exec(token)?.[0]||'';token=token.slice(0,token.length-marks.length);
  const decomposed=token.replace(/\u0131/g,'i').normalize('NFD');let markShift=0;
  for(const char of decomposed)markShift+=OCTAVE_MARKS[char]||0;
  token=decomposed.replace(/[\u0300-\u036f]/g,'');
  const match=/^([a-z#♯♭]+1?|-)(?:\(([+-]?\d+)\))?(?::(\d+(?:\.\d+)?|\.\d+|\d+\/\d+))?$/i.exec(token);
  const examples=mode==='western'?KEYS[key].join(' '):mode==='solfege'?SOLFEGE.join(' '):SWARAS.join(' ');
  const invalid=()=>new Error(`“${token}” is not a recognized note in this input system. Use ${examples}, (+1) for a higher octave, or rest.`);
  if(!match)throw invalid();
  let raw=match[1].toLowerCase().replace('♯','#').replace('♭','b'),accidental=0;
  if(mode!=='western'&&raw.length>1&&raw.endsWith('#')){raw=raw.slice(0,-1);accidental=1;}
  if(mode==='swara'&&/^(ri|r|dha|d)1$/.test(raw)){raw=raw.slice(0,-1);accidental=-1;}
  const rest=raw==='rest'||raw==='-';
  if(rest&&match[2])throw new Error('Rests do not have octaves. Use rest:2 for a two-beat rest.');
  let degree=-1;
  if(!rest){
    if(mode==='swara')degree=SWARAS.indexOf(ALIASES[raw]||raw);
    else if(mode==='solfege')degree=SOLFEGE.indexOf(raw==='sol'?'so':raw==='si'?'ti':raw);
    else{
      const western=/^([a-g])([#b]?)$/i.exec(raw);
      if(western){
        const pitchClass=(NATURAL[western[1].toUpperCase()]+(western[2]==='#'?1:western[2]==='b'?-1:0)+12)%12;
        const pcOf=name=>(NATURAL[name[0]]+(name[1]==='#'?1:name[1]==='b'?-1:0)+12)%12;
        degree=KEYS[key].findIndex(name=>pcOf(name)===pitchClass);
        if(degree<0){degree=KEYS[key].findIndex(name=>(pcOf(name)+1)%12===pitchClass);if(degree>=0)accidental=1;}
      }
    }
    if(degree<0)throw invalid();
  }
  return {swara:rest?'rest':SWARAS[degree],rest,shift:Number(match[2]||0)+markShift,value:match[3],rawName:match[1],accidental,marks};
}
export function convertInputNotation(input,from='swara',to='swara',key='D'){
  checkedNotation(from);checkedNotation(to);if(!KEYS[key])throw new Error('Choose a tonic from the list.');
  return String(input).replace(/[^\s|]+/g,token=>{
    const note=parseInputToken(token,from,key);
    return (note.rest?note.rawName:inputNoteFor(note.swara,note.shift,key,to,note.accidental))+(note.value!==undefined?`:${note.value}`:'')+note.marks;
  });
}
export const DURATIONS = [
  {units:16,vex:'w',type:'whole'}, {units:12,vex:'h',type:'half',dot:true},
  {units:8,vex:'h',type:'half'}, {units:6,vex:'q',type:'quarter',dot:true},
  {units:4,vex:'q',type:'quarter'}, {units:3,vex:'8',type:'eighth',dot:true},
  {units:2,vex:'8',type:'eighth'}, {units:1,vex:'16',type:'16th'}, {units:.5,vex:'32',type:'32nd'}
];
export const vexDuration = part => part.duration.vex+(part.duration.dot?'d':'')+(part.rest?'r':'');
export function noteLabel(part,mode='swara') {
  if(part.rest||mode==='none')return null;
  const octaveShift=part.octaveShift??Number(/\(([+-]?\d+)\)/.exec(part.label||'')?.[1]||0);
  const text=mode==='western'?part.pitch.name.replace('#','♯').replace('b','♭'):(mode==='solfege'?SOLFEGE[SWARAS.indexOf(part.swara)]:part.swara)+(part.accidental<0?(mode==='solfege'?'♭':'1'):part.accidental?'♯':'');
  return {text,octaveShift};
}
export function dottedLabelText(part,mode='swara') {
  const label=noteLabel(part,mode);if(!label)return '';
  const count=Math.abs(label.octaveShift),above=label.octaveShift>0;
  // Combining diaeresis gives two clear dots in text-based score formats.
  const dots=(count>=2?(above?'\u0308':'\u0324').repeat(Math.floor(count/2)):'')+(count%2?(above?'\u0307':'\u0323'):'');
  return label.text+dots;
}
export function layoutRows(measures,barsPerLine=2) {
  const count=Number(barsPerLine);
  if(!Number.isInteger(count)||count<1||count>8) throw new Error('Choose between 1 and 8 bars per line.');
  const rows=[];
  for(let index=0;index<measures.length;index+=count)rows.push(measures.slice(index,index+count).map((notes,offset)=>({notes,index:index+offset})));
  return rows;
}
export function pitchFor(swara, shift=0, key='D', baseOctave=4, accidental=0) {
  const degree = SWARAS.indexOf(swara);
  if (degree < 0 || !KEYS[key]) throw new Error('Unknown swara or tonic.');
  const tonic = KEYS[key][0];
  const tonicPC = NATURAL[tonic[0]] + (tonic[1]==='#'?1:tonic[1]==='b'?-1:0);
  const midi = 12*(Number(baseOctave)+1) + tonicPC + INTERVALS[degree] + shift*12 + accidental;
  if (midi < 0 || midi > 127) throw new Error('This octave is outside the supported MIDI range (0–127).');
  const name = accidental ? ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][((midi%12)+12)%12] : KEYS[key][degree];
  const alteration = name[1]==='#'?1:name[1]==='b'?-1:0;
  const octave = (midi - NATURAL[name[0]] - alteration)/12 - 1;
  return {name,octave,midi,step:name[0],alter:alteration,vexKey:`${name.toLowerCase()}/${octave}`};
}
export function scaleMapping(key='D',baseOctave=4) {
  return [...SWARAS,'sa'].map((swara,index)=>{
    const octaveShift=index===7?1:0;
    return {swara,solfege:SOLFEGE[index%7],octaveShift,pitch:pitchFor(swara,octaveShift,key,baseOctave)};
  });
}
export function compileScore(config) {
  const inputNotation=checkedNotation(config.inputNotation??'swara');
  const composerName=String(config.composerName??'').trim();
  if(composerName.length>100)throw new Error('Use a composer name of 100 characters or fewer.');
  const barsPerLine=Number(config.barsPerLine??2);
  if(!Number.isInteger(barsPerLine)||barsPerLine<1||barsPerLine>8)throw new Error('Choose between 1 and 8 bars per line.');
  const meter = /^\s*(\d{1,2})\s*\/\s*(2|4|8|16)\s*$/.exec(config.meter);
  if (!meter || +meter[1]<1 || +meter[1]>16) throw new Error('Use a time signature such as 4/4, 3/4 or 6/8 (1–16 beats; denominator 2, 4, 8 or 16).');
  const numerator = +meter[1], denominator = +meter[2];
  const barUnits = numerator*16/denominator;
  const defaultUnits = Number(config.duration)*4;
  if (!Number.isInteger(defaultUnits) || defaultUnits<1 || defaultUnits>16) throw new Error('Choose a valid default note length.');
  if (!KEYS[config.key]) throw new Error('Choose a tonic from the list.');
  const tempo = Number(config.tempo);
  if (!Number.isFinite(tempo) || tempo<30 || tempo>240) throw new Error('Tempo must be between 30 and 240 BPM.');
  if (!['3','4','5'].includes(String(config.octave))) throw new Error('Choose a base octave of 3, 4 or 5.');
  const tokens = String(config.input).replace(/\|+/g,' | ').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) throw new Error(`Add some notes first. Try: ${inputNotation==='western'?KEYS[config.key].join(' '):inputNotation==='solfege'?SOLFEGE.join(' '):SWARAS.join(' ')}`);
  if (tokens.length>1024) throw new Error('Please keep each score to 1,024 input tokens or fewer.');
  const events=[],hairpins=[],slurs=[];let openHairpin=null,openSlur=null;
  let totalUnits=0;
  for (let i=0;i<tokens.length;i++) {
    const token=tokens[i];
    if (token==='|') {
      if (totalUnits===0 || totalUnits%barUnits!==0) throw new Error(`Bar line after token ${i} is off the beat: each ${numerator}/${denominator} bar needs ${barUnits/4} quarter-note beats. Remove | to group notes automatically.`);
      continue;
    }
    let parsed;try{parsed=parseInputToken(token,inputNotation,config.key);}catch(error){throw new Error(`${error.message} (token ${i+1})`);}
    const {swara,rest,shift,value,accidental}=parsed;
    const beats=value?(value.includes('/')?Number(value.split('/')[0])/Number(value.split('/')[1]):Number(value)):defaultUnits/4;
    const units=beats*4;
    if(!Number.isFinite(units)||!Number.isInteger(units*2)||units<.5||units>128) throw new Error(`“${token}” needs a length from 0.125 to 32 quarter-note beats, in steps of 0.125. Try sa:2 or ri:0.5.`);
    const pitch=rest?null:pitchFor(swara,shift,config.key,Number(config.octave),accidental);
    const label=rest?'rest':swara+(accidental<0?'1':accidental?'#':'')+(shift?`(${shift>0?'+':''}${shift})`:'');
    const noteId=events.length;
    for(const mark of parsed.marks||''){
      if(mark==='{'){openSlur=noteId;continue;}
      if(mark==='}'){if(openSlur!==null&&noteId>openSlur)slurs.push({from:openSlur,to:noteId});openSlur=null;continue;}
      if(mark==='!'){if(openHairpin&&noteId>openHairpin.from)hairpins.push({...openHairpin,to:noteId});openHairpin=null;}
      else{if(openHairpin&&noteId>openHairpin.from)hairpins.push({...openHairpin,to:noteId});openHairpin={type:mark==='<'?'cresc':'dim',from:noteId};}
    }
    events.push({id:events.length,swara,accidental,label,octaveShift:shift,rest,pitch,units,start:totalUnits});
    totalUnits+=units;
    if(totalUnits>16384) throw new Error('This score is too long. Split it into smaller sections.');
  }
  if(!events.length) throw new Error('Add at least one note or rest.');
  if(openHairpin&&events.length-1>openHairpin.from)hairpins.push({...openHairpin,to:events.length-1});
  if(openSlur!==null&&events.length-1>openSlur)slurs.push({from:openSlur,to:events.length-1});
  for(const slur of slurs)for(let id=slur.from;id<slur.to;id++)events[id].legato=true;
  // Playback loudness: base level, ramped across each hairpin and held at its end level afterwards.
  {let level=.8,next=0;
    for(const event of events){
      const h=hairpins.find(item=>event.id>=item.from&&event.id<=item.to);
      if(h){const t=(event.id-h.from)/(h.to-h.from);level=h.type==='cresc'?.45+.55*t:1-.55*t;}
      event.vol=level;
    }}
  const padding=(barUnits-totalUnits%barUnits)%barUnits;
  const sourceEvents=[...events];
  if(padding) sourceEvents.push({id:-1,rest:true,swara:'rest',label:'',pitch:null,units:padding,start:totalUnits,padding:true});
  const measures=[];
  let position=0;
  for(const event of sourceEvents) {
    let remaining=event.units, eventOffset=0;
    while(remaining>0) {
      const barIndex=Math.floor(position/barUnits);
      if(!measures[barIndex]) measures[barIndex]=[];
      const room=barUnits-position%barUnits;
      const duration=DURATIONS.find(d=>d.units<=Math.min(room,remaining));
      measures[barIndex].push({...event,duration,units:duration.units,start:position,first:eventOffset===0,tieIn:!event.rest&&eventOffset>0,tieOut:!event.rest&&remaining>duration.units});
      remaining-=duration.units; eventOffset+=duration.units; position+=duration.units;
    }
  }
  const arrangement=validateArrangement(config.arrangement,measures.length);
  const score={...config,inputNotation,composerName,arrangement,barsPerLine,title:String(config.title||'Untitled etude').trim()||'Untitled etude',tempo,numerator,denominator,barUnits,events,hairpins,slurs,measures,totalUnits,padding,meter:`${numerator}/${denominator}`};
  score.performance=buildPerformance(score);
  return score;
}
export function transposeScore(config,key){
  if(!KEYS[config.key]||!KEYS[key])throw new Error('Choose a tonic from the list.');
  const input=config.inputNotation==='western'&&config.key!==key
    ?convertInputNotation(convertInputNotation(config.input,'western','swara',config.key),'swara','western',key)
    :config.input;
  return compileScore({...config,key,input});
}
export const xmlEscape = text => String(text).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export function toMusicXML(score) {
  const letters=rehearsalLabels(score.arrangement);
  const exportMeasures=score.performance?.measures||score.measures.map(notes=>({notes}));
  const measures=exportMeasures.map((entry,index)=>{
    const notes=entry.notes;
    const barsPerLine=score.barsPerLine??2;
    const lineBreak=index>0&&index%barsPerLine===0?`<print ${index%(barsPerLine*4)===0?'new-page':'new-system'}="yes"/>`:'';
    const attributes=index===0?`<attributes><divisions>8</divisions><key><fifths>${FIFTHS[score.key]}</fifths><mode>major</mode></key><time><beats>${score.numerator}</beats><beat-type>${score.denominator}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${score.tempo}</per-minute></metronome></direction-type><sound tempo="${score.tempo}"/></direction>`:'';
    const wedge=(n,type)=>`<direction placement="below"><direction-type><wedge type="${type}"/></direction-type></direction>`,
      wedgeStart=n=>{const h=n.first&&(score.hairpins||[]).find(item=>item.from===n.id);return h?wedge(n,h.type==='cresc'?'crescendo':'diminuendo'):'';},
      wedgeStop=n=>!n.tieOut&&(score.hairpins||[]).some(item=>item.to===n.id)?wedge(n,'stop'):'';
    const body=notes.map(n=>`${wedgeStart(n)}<note>${n.rest?'<rest/>':`<pitch><step>${n.pitch.step}</step>${n.pitch.alter?`<alter>${n.pitch.alter}</alter>`:''}<octave>${n.pitch.octave}</octave></pitch>`}<duration>${n.units*2}</duration>${n.tieIn?'<tie type="stop"/>':''}${n.tieOut?'<tie type="start"/>':''}<type>${n.duration.type}</type>${n.duration.dot?'<dot/>':''}${n.tieIn||n.tieOut?`<notations>${n.tieIn?'<tied type="stop"/>':''}${n.tieOut?'<tied type="start"/>':''}</notations>`:''}${!n.rest&&n.first&&score.labels!=='none'?`<lyric><syllabic>single</syllabic><text>${xmlEscape(dottedLabelText(n,score.labels))}</text></lyric>`:''}</note>${wedgeStop(n)}`).join('');
    const sectionLabel=entry.sectionStart?`<direction placement="above"><direction-type><rehearsal>${xmlEscape(letters.get(entry.sectionId)||'')}</rehearsal></direction-type></direction>`:'';
    return `<measure number="${index+1}">${lineBreak}${attributes}${sectionLabel}${body}${index===exportMeasures.length-1?'<barline location="right"><bar-style>light-heavy</bar-style></barline>':''}</measure>`;
  }).join('\n');
  const credit=score.composerName?`<identification><creator type="composer">${xmlEscape(score.composerName)}</creator></identification>`:'';
  return `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${xmlEscape(score.title)}</work-title></work>${credit}<part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
}
export function toMIDI(score) {
  const bytes=[], put=(...v)=>bytes.push(...v), variable=v=>{let a=[v&127];while((v>>=7))a.unshift((v&127)|128);return a;};
  const tempo=Math.round(60000000/score.tempo);
  put(0,255,81,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255);
  put(0,255,88,4,score.numerator,Math.log2(score.denominator),24,8);
  put(0,192,0);
  let silence=0;
  for(const n of score.performance?.events||score.events) {
    const ticks=n.units*120;
    if(n.rest){silence+=ticks;continue;}
    put(...variable(silence),144,n.pitch.midi,Math.max(30,Math.min(120,Math.round((n.vol??.8)*105))));silence=0;
    put(...variable(ticks),128,n.pitch.midi,0);
  }
  put(...variable(silence+(score.performance?0:score.padding*120)),255,47,0);
  const len=bytes.length;
  return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,(len>>>24)&255,(len>>>16)&255,(len>>>8)&255,len&255,...bytes]);
}

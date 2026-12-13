// Metronome and simple drum rhythm scheduled on the same audio clock as the notes.
let noise;
function noiseBuffer(context){
  if(noise&&noise.sampleRate===context.sampleRate)return noise;
  noise=context.createBuffer(1,Math.floor(context.sampleRate*.2),context.sampleRate);
  const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  return noise;
}
function tone(context,sources,{when,freq,end=freq,length,volume,type='sine'}){
  const osc=context.createOscillator(),gain=context.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,when);osc.frequency.exponentialRampToValueAtTime(end,when+length);
  gain.gain.setValueAtTime(volume,when);gain.gain.exponentialRampToValueAtTime(.0001,when+length);
  osc.connect(gain).connect(context.destination);osc.start(when);osc.stop(when+length+.02);sources.push(osc);
}
function hiss(context,sources,{when,length,volume,freq}){
  const src=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
  src.buffer=noiseBuffer(context);filter.type='highpass';filter.frequency.value=freq;
  gain.gain.setValueAtTime(volume,when);gain.gain.exponentialRampToValueAtTime(.0001,when+length);
  src.connect(filter).connect(gain).connect(context.destination);src.start(when);src.stop(when+length+.02);sources.push(src);
}
// beats: [{at, beat}] with beat 0 as the downbeat; beatSeconds is one beat's length.
export function scheduleBacking(context,{mode,beats,beatSeconds,beatsPerBar}){
  const sources=[];
  if(mode==='off')return sources;
  for(const {at,beat} of beats){
    const down=beat===0;
    if(mode==='click'){tone(context,sources,{when:at,freq:down?1500:1000,length:.05,volume:down?.25:.15,type:'square'});continue;}
    if(down||(beatsPerBar>=4&&beat===Math.floor(beatsPerBar/2)))tone(context,sources,{when:at,freq:140,end:45,length:.18,volume:down?.5:.35});
    else hiss(context,sources,{when:at,length:.12,volume:.22,freq:1800});
    hiss(context,sources,{when:at+beatSeconds/2,length:.05,volume:.1,freq:6000});
  }
  return sources;
}

const NATURAL_PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export function tonicPitchClass(name){return(NATURAL_PC[name[0]]+(name[1]==='#'?1:name[1]==='b'?-1:0)+12)%12;}
const SCALES={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
export const MOODS={
  none:{label:'No mood'},
  calm:{label:'Calm',scale:'major',style:'pad'},
  joyful:{label:'Joyful',scale:'major',style:'pulse'},
  wistful:{label:'Wistful',scale:'minor',style:'pad'},
  devotional:{label:'Devotional drone',style:'drone'}
};
// Pick the diatonic triad (relative to the tonic) that covers the most note-time in the bar.
export function chordForBar(notes,scaleName,tonicPc,{first=false,last=false}={}){
  const scale=SCALES[scaleName];let best=null;
  for(let degree=0;degree<7;degree++){
    const tones=[0,2,4].map(step=>scale[(degree+step)%7]);
    let score=0;
    for(const {pc,units} of notes){
      const rel=((pc-tonicPc)%12+12)%12,at=tones.indexOf(rel);
      if(at===0)score+=units*1.2;else if(at>0)score+=units;else score-=units*.5;
    }
    if(degree===0)score+=.3+(first||last?2:0);
    if(!best||score>best.score)best={score,degree,tones};
  }
  return best.tones.map(t=>(tonicPc+t)%12);
}
function pad(context,sources,{when,length,midis,volume}){
  const gain=context.createGain(),filter=context.createBiquadFilter(),end=when+length+.1;
  filter.type='lowpass';filter.frequency.value=1400;
  gain.gain.setValueAtTime(.0001,when);gain.gain.linearRampToValueAtTime(volume,when+Math.min(.25,length/3));
  gain.gain.setValueAtTime(volume,when+length*.7);gain.gain.exponentialRampToValueAtTime(.0001,when+length);
  filter.connect(gain).connect(context.destination);
  midis.forEach((midi,i)=>{
    const osc=context.createOscillator();osc.type='triangle';osc.frequency.value=440*2**((midi-69)/12);
    osc.connect(filter);osc.start(when+i*.03);osc.stop(Math.max(end,when+i*.03+.05));sources.push(osc);
  });
}
// bars: [{at,end,notes:[{pc,units}]}]; beats: [{at,bar,beat}]
export function scheduleMood(context,{mood,bars,beats,beatSeconds,tonicPc}){
  const sources=[],def=MOODS[mood];
  if(!def||mood==='none'||!bars.length)return sources;
  if(def.style==='drone'){
    const when=bars[0].at,end=bars.at(-1).end;
    for(const midi of[36+tonicPc,43+tonicPc,48+tonicPc]){
      const osc=context.createOscillator(),gain=context.createGain(),filter=context.createBiquadFilter();
      osc.type='sawtooth';osc.frequency.value=440*2**((midi-69)/12);filter.type='lowpass';filter.frequency.value=700;
      gain.gain.setValueAtTime(.0001,when);gain.gain.linearRampToValueAtTime(.05,when+.6);
      gain.gain.setValueAtTime(.05,Math.max(when+.6,end-.6));gain.gain.linearRampToValueAtTime(.0001,end);
      osc.connect(filter).connect(gain).connect(context.destination);osc.start(when);osc.stop(end+.05);sources.push(osc);
    }
    return sources;
  }
  const place=(pc,base)=>base+(((pc-base)%12)+12)%12,voicing=pcs=>[place(pcs[0],40),...pcs.map(pc=>place(pc,55))];
  const chords=bars.map((bar,i)=>voicing(chordForBar(bar.notes,def.scale,tonicPc,{first:i===0,last:i===bars.length-1})));
  if(def.style==='pad'){
    bars.forEach((bar,i)=>pad(context,sources,{when:bar.at,length:bar.end-bar.at,midis:chords[i],volume:.05}));
  }else{
    for(const {at,bar,beat} of beats)if(chords[bar])pad(context,sources,{when:at,length:beatSeconds*.9,midis:beat===0?chords[bar]:chords[bar].slice(1),volume:beat===0?.06:.04});
  }
  return sources;
}

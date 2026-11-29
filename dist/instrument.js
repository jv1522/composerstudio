// A bowed-string style voice built from Web Audio nodes; no sample downloads.
const HARMONICS=[0,1,.55,.38,.26,.16,.1,.06,.04];
let cache=new WeakMap();
function shared(context){
  let parts=cache.get(context);if(parts)return parts;
  const wave=context.createPeriodicWave(Float32Array.from(HARMONICS.map(()=>0)),Float32Array.from(HARMONICS));
  const length=Math.floor(context.sampleRate*1.4),impulse=context.createBuffer(2,length,context.sampleRate);
  for(let c=0;c<2;c++){const data=impulse.getChannelData(c);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length)**3;}
  const reverb=context.createConvolver();reverb.buffer=impulse;
  const wet=context.createGain();wet.gain.value=.22;const dry=context.createGain();dry.gain.value=.9;
  const master=context.createDynamicsCompressor();
  reverb.connect(wet);wet.connect(master);dry.connect(master);master.connect(context.destination);
  parts={wave,reverb,dry};cache.set(context,parts);return parts;
}
export function playNote(context,{midi,when,duration}){
  const {wave,reverb,dry}=shared(context),frequency=440*2**((midi-69)/12),end=when+duration;
  const oscillator=context.createOscillator(),filter=context.createBiquadFilter(),gain=context.createGain();
  oscillator.setPeriodicWave(wave);oscillator.frequency.value=frequency;
  filter.type='lowpass';filter.Q.value=.7;
  filter.frequency.setValueAtTime(Math.min(frequency*3,6000),when);
  filter.frequency.linearRampToValueAtTime(Math.min(frequency*6,8000),when+.12);
  gain.gain.setValueAtTime(0,when);
  gain.gain.linearRampToValueAtTime(.22,when+.035);
  gain.gain.setTargetAtTime(.15,when+.08,.15);
  gain.gain.setValueAtTime(.14,Math.max(when+.09,end-.06));
  gain.gain.linearRampToValueAtTime(0,end);
  let vibrato=null,depth=null;
  if(duration>.3){
    vibrato=context.createOscillator();depth=context.createGain();vibrato.frequency.value=5.5;
    depth.gain.setValueAtTime(0,when);depth.gain.linearRampToValueAtTime(frequency*.006,when+Math.min(.4,duration));
    vibrato.connect(depth);depth.connect(oscillator.frequency);vibrato.start(when);vibrato.stop(end+.02);
  }
  oscillator.connect(filter);filter.connect(gain);gain.connect(dry);gain.connect(reverb);
  oscillator.start(when);oscillator.stop(end+.02);
  oscillator.onended=()=>{oscillator.disconnect();filter.disconnect();gain.disconnect();vibrato?.disconnect();depth?.disconnect();};
  return oscillator;
}

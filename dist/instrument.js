// Sampled violin (FluidR3_GM, see samples/violin/LICENSE.txt) with a synthesized fallback.
const LOW=55,HIGH=96,buffers=new Map(),loading=new Map();
const sampleFor=midi=>Math.min(HIGH,Math.max(LOW,midi));
async function load(context,midi){
  if(buffers.has(midi))return;
  if(!loading.has(midi))loading.set(midi,fetch(new URL(`./samples/violin/${midi}.mp3`,import.meta.url)).then(r=>{if(!r.ok)throw new Error('missing sample');return r.arrayBuffer();}).then(data=>context.decodeAudioData(data)).then(b=>buffers.set(midi,b)).finally(()=>loading.delete(midi)));
  await loading.get(midi);
}
export async function preload(context,midis){
  await Promise.allSettled([...new Set(midis.map(sampleFor))].map(m=>load(context,m)));
}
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
function playSample(context,buffer,{midi,when,duration,volume=1}){
  const {reverb,dry}=shared(context),end=when+duration,source=context.createBufferSource(),gain=context.createGain();
  source.buffer=buffer;source.playbackRate.value=2**((midi-sampleFor(midi))/12);
  gain.gain.setValueAtTime(.9*volume,when);gain.gain.setValueAtTime(.9*volume,Math.max(when,end-.08));gain.gain.linearRampToValueAtTime(0,end);
  let vibrato=null,depth=null;
  if(duration>.45){
    vibrato=context.createOscillator();depth=context.createGain();vibrato.frequency.value=5.3;
    depth.gain.setValueAtTime(0,when+.25);depth.gain.linearRampToValueAtTime(14,when+.25+Math.min(.5,duration/2));
    vibrato.connect(depth);depth.connect(source.detune);vibrato.start(when);vibrato.stop(end+.02);
  }
  source.connect(gain);gain.connect(dry);gain.connect(reverb);
  source.start(when);source.stop(end+.02);
  source.onended=()=>{source.disconnect();gain.disconnect();vibrato?.disconnect();depth?.disconnect();};
  return source;
}
export function playNote(context,{midi,when,duration,volume=1}){
  const sample=buffers.get(sampleFor(midi));if(sample)return playSample(context,sample,{midi,when,duration,volume});
  const {wave,reverb,dry}=shared(context),frequency=440*2**((midi-69)/12),end=when+duration;
  const oscillator=context.createOscillator(),filter=context.createBiquadFilter(),gain=context.createGain();
  oscillator.setPeriodicWave(wave);oscillator.frequency.value=frequency;
  filter.type='lowpass';filter.Q.value=.7;
  filter.frequency.setValueAtTime(Math.min(frequency*3,6000),when);
  filter.frequency.linearRampToValueAtTime(Math.min(frequency*6,8000),when+.12);
  gain.gain.setValueAtTime(0,when);
  gain.gain.linearRampToValueAtTime(.22*volume,when+.035);
  gain.gain.setTargetAtTime(.15*volume,when+.08,.15);
  gain.gain.setValueAtTime(.14*volume,Math.max(when+.09,end-.06));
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

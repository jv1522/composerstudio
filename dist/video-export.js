// Records the score as a video: an animated sheet (reveal, glow, ripples, sparkles, piano) plus the audio.
const NS='http://www.w3.org/2000/svg',W=1920,H=1080,FPS=30,LEAD=2.4,OUTRO=2.6,STAGE_TOP=190,STAGE_BOTTOM=H-215;
const INK='#51351f',GOLD='#f0a830',EMBER='#c4601a',PAPER='#f4e4c5';
const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
const ease=t=>1-(1-clamp(t))**3;
const NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const BLACK=new Set([1,3,6,8,10]);

export function videoFormat(){
  if(canEncode())return {mime:'video/mp4',ext:'mp4'};
  const option=recorderType();
  return option&&HTMLCanvasElement.prototype.captureStream?option:null;
}

const SAMPLE_RATE=48000;
const canEncode=()=>typeof VideoEncoder!=='undefined'&&typeof AudioEncoder!=='undefined'&&typeof VideoFrame!=='undefined'&&typeof AudioData!=='undefined'&&typeof OfflineAudioContext!=='undefined';
function recorderType(){
  if(typeof MediaRecorder==='undefined')return null;
  return [['video/mp4;codecs=avc1.42E01E,mp4a.40.2','mp4'],['video/mp4','mp4'],['video/webm;codecs=vp9,opus','webm'],['video/webm;codecs=vp8,opus','webm'],['video/webm','webm']]
    .map(([mime,ext])=>({mime,ext})).find(option=>MediaRecorder.isTypeSupported(option.mime))||null;
}
const idle=()=>new Promise(resolve=>setTimeout(resolve,0));

// Frames and audio are rendered on one fixed timeline, so picture and sound cannot drift apart.
async function encodeOffline({drawFrame,scheduleAudio,total,onProgress,isCancelled}){
  const videoCodec=await (async()=>{for(const codec of ['avc1.640028','avc1.4d0028','avc1.42E028']){
    const config={codec,width:W,height:H,bitrate:6_000_000,framerate:FPS};
    if((await VideoEncoder.isConfigSupported(config)).supported)return config;}return null;})();
  const audioConfig={codec:'mp4a.40.2',sampleRate:SAMPLE_RATE,numberOfChannels:2,bitrate:192_000};
  if(!videoCodec||!(await AudioEncoder.isConfigSupported(audioConfig)).supported)return 'unsupported';
  const {Muxer,ArrayBufferTarget}=await import('./vendor/mp4-muxer.mjs');

  onProgress?.(0);
  const offline=new OfflineAudioContext(2,Math.ceil(total*SAMPLE_RATE),SAMPLE_RATE);
  await scheduleAudio(offline,LEAD);
  const rendered=await offline.startRendering();
  if(isCancelled?.())return null;
  onProgress?.(.1);

  const target=new ArrayBufferTarget(),muxer=new Muxer({target,fastStart:'in-memory',video:{codec:'avc',width:W,height:H},audio:{codec:'aac',numberOfChannels:2,sampleRate:SAMPLE_RATE}});
  let failure=null;
  const audioEncoder=new AudioEncoder({output:(chunk,meta)=>muxer.addAudioChunk(chunk,meta),error:error=>{failure=error;}});
  audioEncoder.configure(audioConfig);
  const left=rendered.getChannelData(0),right=rendered.getChannelData(1),block=4800;
  for(let at=0;at<rendered.length;at+=block){
    const frames=Math.min(block,rendered.length-at),data=new Float32Array(frames*2);
    data.set(left.subarray(at,at+frames),0);data.set(right.subarray(at,at+frames),frames);
    audioEncoder.encode(new AudioData({format:'f32-planar',sampleRate:SAMPLE_RATE,numberOfFrames:frames,numberOfChannels:2,timestamp:Math.round(at/SAMPLE_RATE*1e6),data}));
    if(audioEncoder.encodeQueueSize>40)await idle();
    if(failure)throw failure;
  }

  const videoEncoder=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:error=>{failure=error;}});
  videoEncoder.configure(videoCodec);
  const frames=Math.ceil(total*FPS),canvas=drawFrame.canvas;
  for(let n=0;n<frames;n++){
    if(isCancelled?.()){videoEncoder.close();audioEncoder.close();return null;}
    drawFrame(n/FPS-LEAD,1/FPS);
    const frame=new VideoFrame(canvas,{timestamp:Math.round(n*1e6/FPS),duration:Math.round(1e6/FPS)});
    videoEncoder.encode(frame,{keyFrame:n%(FPS*2)===0});frame.close();
    while(videoEncoder.encodeQueueSize>8){await idle();}
    if(n%6===0){onProgress?.(.1+.88*n/frames);await idle();}
    if(failure)throw failure;
  }
  await Promise.all([videoEncoder.flush(),audioEncoder.flush()]);
  if(failure)throw failure;
  muxer.finalize();videoEncoder.close();audioEncoder.close();
  onProgress?.(1);
  return {blob:new Blob([target.buffer],{type:'video/mp4'}),ext:'mp4'};
}

async function loadImage(url){const image=new Image();image.src=url;await image.decode();return image;}

// Paints one score page to a canvas: vector shapes from the live SVG, text redrawn with the page fonts.
const STRIP=1500;
async function rasterizePage(svg,scale){
  const view=svg.viewBox.baseVal,box=svg.getBoundingClientRect(),k=view.width/box.width;
  if(!box.width)throw new Error('Open the sheet music view, then export the video.');
  const clone=svg.cloneNode(true);
  clone.querySelectorAll('text,[data-sheet-paper],.bar-overlay,.playback-halo,defs').forEach(node=>node.remove());
  for(const [key,value]of Object.entries({xmlns:NS,stroke:INK,fill:INK}))clone.setAttribute(key,value);
  clone.removeAttribute('style');
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width*scale);canvas.height=Math.ceil(view.height*scale);
  const context=canvas.getContext('2d');
  // Tall pages are drawn in strips: browsers shrink very large SVG images, which shifts the lower systems out of place.
  for(let y=0;y<view.height;y+=STRIP){
    const h=Math.min(STRIP,view.height-y);
    clone.setAttribute('viewBox',`${view.x} ${view.y+y} ${view.width} ${h}`);clone.setAttribute('width',view.width*scale);clone.setAttribute('height',h*scale);
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml'}));
    try{context.drawImage(await loadImage(url),0,Math.round(y*scale),Math.ceil(view.width*scale),Math.ceil(h*scale));}finally{URL.revokeObjectURL(url);}
  }
  context.textAlign='center';context.textBaseline='middle';
  for(const text of svg.querySelectorAll('text')){
    if(text.closest('.bar-overlay')||!text.textContent.trim())continue;
    const style=getComputedStyle(text),rect=text.getBoundingClientRect();
    if(!rect.width||style.display==='none')continue;
    context.font=`${style.fontWeight} ${parseFloat(style.fontSize)*scale}px ${style.fontFamily}`;
    context.fillStyle=style.fill&&style.fill!=='none'?style.fill:INK;
    context.fillText(text.textContent,((rect.left+rect.width/2-box.left)*k)*scale,((rect.top+rect.height/2-box.top)*k)*scale+scale*.4);
  }
  return {canvas,box,k,scale};
}

function layoutRows(rows){
  const widest=Math.max(...rows.map(row=>row.sw));
  const draw=Math.min(1,(W*.9)/widest);
  let top=0;
  for(const row of rows){row.w=row.sw*draw;row.h=row.sh*draw;row.top=top;top+=row.h+36;}
}

function drawBackground(){
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const c=canvas.getContext('2d');
  const wash=c.createLinearGradient(0,0,W,0);
  for(const [at,color]of [[0,'#d7b680'],[.05,'#edd9b1'],[.2,'#f4e4c5'],[.55,'#f8ebd1'],[.85,'#f1dfbd'],[.97,'#e6cca0'],[1,'#d4ae74']])wash.addColorStop(at,color);
  c.fillStyle=wash;c.fillRect(0,0,W,H);
  c.strokeStyle='rgba(139,99,60,.07)';c.lineWidth=1;
  for(let i=0;i<260;i++){const x=(i*397)%W,y=(i*211)%H;c.beginPath();c.moveTo(x,y);c.lineTo(x+7+(i%5)*3,y);c.stroke();}
  const vignette=c.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,W*.62);vignette.addColorStop(0,'rgba(90,50,10,0)');vignette.addColorStop(1,'rgba(90,50,10,.28)');
  c.fillStyle=vignette;c.fillRect(0,0,W,H);
  return canvas;
}

function roundRect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}

export async function exportVideo({score,root,renderedNotes,barBoxes,scheduleAudio,logoUrl,onProgress,isCancelled}){
  const format=videoFormat();if(!format)throw new Error('This browser cannot record video. Use Chrome, Edge or Safari, or screen-record the Listen playback.');
  await document.fonts.ready;
  const scale=2,svgs=[...root.querySelectorAll('svg')];
  if(!svgs.length)throw new Error('Create your sheet music first.');
  const pages=[];for(const svg of svgs)pages.push({...await rasterizePage(svg,scale),svg});
  const rows=[];
  pages.forEach((page,pageIndex)=>{for(const group of page.svg.querySelectorAll('[data-score-system]')){
    const b=group.getBBox(),m=group.transform.baseVal.consolidate()?.matrix,pad=14,sx=Math.max(0,(b.x+(m?.e||0)-pad)*scale),sy=Math.max(0,(b.y+(m?.f||0)-pad)*scale);
    rows.push({page,group,sx,sy,sw:Math.min(page.canvas.width-sx,(b.width+pad*2)*scale),sh:Math.min(page.canvas.height-sy,(b.height+pad*2)*scale)});
  }});
  if(!rows.length)throw new Error('Create your sheet music first.');
  layoutRows(rows);
  const rowOf=node=>rows.findIndex(row=>row.group.contains(node));

  // Where every sounding note sits on the page, with its timing.
  const beatSeconds=60/score.tempo,perf=score.performance,keyframes=[];
  for(const event of perf.events){
    const match=renderedNotes.find(r=>r.part.id===event.id&&r.part.first&&(!r.visits||r.visits.includes(event.visit)));
    if(!match)continue;
    const node=match.note.getSVGElement(),head=node.querySelector('.vf-notehead')||node,rect=head.getBoundingClientRect(),page=pages.find(p=>p.svg===match.svg)||pages[0],row=rowOf(node);
    if(row<0)continue;
    keyframes.push({t:event.start/4*beatSeconds,dur:event.units/4*beatSeconds,row,rest:!!event.rest,midi:event.rest?null:event.pitch.midi,
      x:((rect.left+rect.width/2-page.box.left)*page.k)*scale,y:((rect.top+rect.height/2-page.box.top)*page.k)*scale});
  }
  if(!keyframes.length)throw new Error('There are no notes to record yet.');
  const musicEnd=perf.totalUnits/4*beatSeconds;

  const unitsPerBeat=score.denominator===8&&score.numerator%3===0?6:16/score.denominator;
  let position=0;
  const bars=perf.measures.map((measure,index)=>{
    const units=measure.notes.reduce((sum,note)=>sum+note.units,0),box=barBoxes[measure.sourceIndex],item={index,sheetBar:measure.sourceIndex+1,start:position/4*beatSeconds,end:(position+units)/4*beatSeconds,beat:unitsPerBeat/4*beatSeconds,row:-1,box:null,section:measure.section?.name||''};
    position+=units;
    if(box){const fill=box.fill,page=pages[0],x=+fill.getAttribute('x'),y=+fill.getAttribute('y'),w=+fill.getAttribute('width'),h=+fill.getAttribute('height');
      item.box={x:x*scale,y:y*scale,w:w*scale,h:h*scale,beats:box.beats.map(el=>({x:+el.getAttribute('x')*scale,y:+el.getAttribute('y')*scale,w:+el.getAttribute('width')*scale,h:+el.getAttribute('height')*scale}))};
      const cy=item.box.y+item.box.h/2;item.row=rows.findIndex(row=>cy>=row.sy&&cy<=row.sy+row.sh);}
    return item;
  });

  const midis=keyframes.filter(k=>!k.rest).map(k=>k.midi),low=Math.floor((Math.min(...midis)-1)/12)*12,high=Math.max(low+23,Math.ceil((Math.max(...midis)+1)/12)*12-1);
  const keys=[];for(let m=low;m<=high;m++)keys.push({midi:m,black:BLACK.has(m%12)});
  const whites=keys.filter(k=>!k.black),keyW=Math.min(52,(W*.78)/whites.length),pianoW=keyW*whites.length,pianoX=(W-pianoW)/2,pianoY=H-170,pianoH=Math.min(110,keyW*2.3);
  let whiteIndex=0;for(const key of keys){if(key.black)key.x=pianoX+whiteIndex*keyW-keyW*.3;else{key.x=pianoX+whiteIndex*keyW;whiteIndex++;}}

  const background=drawBackground(),logo=await loadImage(logoUrl).catch(()=>null);
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const c=canvas.getContext('2d');
  const stageMid=(STAGE_TOP+STAGE_BOTTOM)/2;
  let camera=rows[keyframes[0].row].top+rows[keyframes[0].row].h/2,lastClock=null;

  function currentFrame(t){
    let index=0;while(index+1<keyframes.length&&keyframes[index+1].t<=t)index++;
    const kf=keyframes[index],next=keyframes[index+1];
    if(t<keyframes[0].t)return {index:-1,x:keyframes[0].x-26,row:keyframes[0].row,done:false};
    const span=Math.max(.001,(next?next.t:kf.t+kf.dur)-kf.t),frac=clamp((t-kf.t)/span);
    const x=next&&next.row===kf.row?kf.x+(next.x-kf.x)*frac:kf.x+26*frac;
    return {index,x,row:kf.row,done:t>=musicEnd};
  }
  function glow(x,y,radius,alpha,color=GOLD){const g=c.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,color);g.addColorStop(1,'rgba(240,168,48,0)');c.globalAlpha=alpha;c.fillStyle=g;c.beginPath();c.arc(x,y,radius,0,7);c.fill();c.globalAlpha=1;}

  function drawFrame(t,dt){
    c.globalAlpha=1;c.drawImage(background,0,0);
    const frame=currentFrame(t),current=frame.row;
    const target=rows[current].top+rows[current].h/2;camera+=(target-camera)*(1-Math.exp(-dt*6));
    const place=row=>({x:(W-row.w)/2,y:stageMid+(row.top+row.h/2-camera)-row.h/2});
    c.save();c.beginPath();c.rect(0,STAGE_TOP-30,W,STAGE_BOTTOM-STAGE_TOP+60);c.clip();
    const spots=new Map();
    rows.forEach((row,i)=>{
      const {x,y}=place(row);if(y+row.h<STAGE_TOP-60||y>STAGE_BOTTOM+60)return;
      spots.set(i,{x,y,f:row.w/row.sw,row});
      const distance=Math.abs(y+row.h/2-stageMid),alpha=clamp(1-distance/520,.25,1)*(i===current?1:.8);
      const revealPx=i<current||frame.done?row.sw:i>current?0:clamp(frame.x-row.sx,0,row.sw);
      const f=row.w/row.sw;
      if(i===current&&!frame.done){ // soft warm panel behind the active line
        c.globalAlpha=.5;c.fillStyle='rgba(255,246,222,.55)';roundRect(c,x-18,y-12,row.w+36,row.h+24,18);c.fill();
      }
      c.globalAlpha=alpha*.3;if(revealPx<row.sw)c.drawImage(row.page.canvas,row.sx+revealPx,row.sy,row.sw-revealPx,row.sh,x+revealPx*f,y,(row.sw-revealPx)*f,row.h);
      c.globalAlpha=alpha;if(revealPx>0)c.drawImage(row.page.canvas,row.sx,row.sy,revealPx,row.sh,x,y,revealPx*f,row.h);
    });
    c.globalAlpha=1;
    const at=(kf,spot)=>({x:spot.x+(kf.x-spot.row.sx)*spot.f,y:spot.y+(kf.y-spot.row.sy)*spot.f});
    // Current bar: tinted band and beat pills.
    const bar=bars.find(item=>t>=item.start&&t<item.end);
    if(bar?.box&&spots.has(bar.row)){
      const s=spots.get(bar.row),b=bar.box,bx=s.x+(b.x-s.row.sx)*s.f,by=s.y+(b.y-s.row.sy)*s.f,bw=b.w*s.f,bh=b.h*s.f;
      const pulse=.5+.5*Math.cos(2*Math.PI*((t-bar.start)/bar.beat%1));
      c.fillStyle=`rgba(240,168,48,${.1+.05*pulse})`;roundRect(c,bx,by,bw,bh,10);c.fill();
      const beat=Math.min(b.beats.length-1,Math.floor((t-bar.start)/bar.beat));
      b.beats.forEach((p,i)=>{const px=s.x+(p.x-s.row.sx)*s.f,py=s.y+(p.y-s.row.sy)*s.f,pw=p.w*s.f,ph=Math.max(5,p.h*s.f);
        c.fillStyle=i===beat?EMBER:'rgba(81,53,31,.22)';roundRect(c,px,py,pw,ph*(i===beat?1.5:1),ph/2);c.fill();});
    }
    // Playhead with a comet tail.
    if(!frame.done&&spots.has(current)){
      const s=spots.get(current),px=s.x+(frame.x-s.row.sx)*s.f,tail=c.createLinearGradient(px-130,0,px,0);
      tail.addColorStop(0,'rgba(240,168,48,0)');tail.addColorStop(1,'rgba(240,168,48,.3)');
      c.fillStyle=tail;c.fillRect(px-130,s.y,130,s.row.h);
      const line=c.createLinearGradient(0,s.y,0,s.y+s.row.h);line.addColorStop(0,'rgba(196,96,26,0)');line.addColorStop(.5,'rgba(196,96,26,.9)');line.addColorStop(1,'rgba(196,96,26,0)');
      c.fillStyle=line;c.fillRect(px-1.5,s.y,3,s.row.h);
    }
    // Note bursts: glow, ripples and sparkles; sounding notes keep a pulsing halo.
    keyframes.forEach((kf,i)=>{
      const age=t-kf.t;if(age<0||age>1.3&&age>kf.dur+.2||kf.rest||kf.row!==current||!spots.has(kf.row))return;
      const p=at(kf,spots.get(kf.row)),a=clamp(age/1.1),sounding=age<kf.dur;
      glow(p.x,p.y,34+48*ease(a),(1-a)*.75);
      for(const [delay,size] of [[0,95],[.18,65]]){const r=clamp((age-delay)/.9);if(r>0&&r<1){c.globalAlpha=(1-r)*.8;c.strokeStyle=EMBER;c.lineWidth=1+3*(1-r);c.beginPath();c.arc(p.x,p.y,10+size*ease(r),0,7);c.stroke();}}
      for(let s=0;s<7;s++){const angle=(i*2.399+s*0.9)%(2*Math.PI),speed=40+((i*37+s*53)%50),r=ease(a),px=p.x+Math.cos(angle)*speed*r,py=p.y+Math.sin(angle)*speed*r-30*r+55*a*a;
        c.globalAlpha=(1-a)*.9;c.fillStyle=s%2?GOLD:'#fff4c9';c.beginPath();c.arc(px,py,2.6*(1-a)+.6,0,7);c.fill();}
      if(sounding){c.globalAlpha=.55+.25*Math.sin(age*18);c.strokeStyle=GOLD;c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,19,0,7);c.stroke();}
      c.globalAlpha=1;
    });
    c.restore();c.globalAlpha=1;

    // Header and footer fade the stage edges.
    const top=c.createLinearGradient(0,STAGE_TOP-60,0,STAGE_TOP);top.addColorStop(0,'rgba(237,217,177,.97)');top.addColorStop(1,'rgba(237,217,177,0)');
    c.fillStyle='rgba(237,217,177,.97)';c.fillRect(0,0,W,STAGE_TOP-60);c.fillStyle=top;c.fillRect(0,STAGE_TOP-60,W,60);
    const bottom=c.createLinearGradient(0,STAGE_BOTTOM,0,STAGE_BOTTOM+50);bottom.addColorStop(0,'rgba(237,217,177,0)');bottom.addColorStop(1,'rgba(237,217,177,.97)');
    c.fillStyle=bottom;c.fillRect(0,STAGE_BOTTOM,W,50);c.fillStyle='rgba(237,217,177,.97)';c.fillRect(0,STAGE_BOTTOM+50,W,H-STAGE_BOTTOM-50);
    c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle=INK;
    c.font='500 54px Lora, Georgia, serif';c.fillText(score.title,W/2,84);
    c.fillStyle='#876746';c.font='400 24px "DM Sans", sans-serif';
    c.fillText(`${score.key.replace('#','♯').replace('b','♭')} major  ·  ${score.meter}  ·  ♩ = ${score.tempo}`,W/2,126);
    if(score.composerName){c.textAlign='right';c.fillStyle='#785333';c.font='italic 24px Lora, Georgia, serif';c.fillText(score.composerName,W-70,84);}
    if(logo){c.textAlign='left';c.drawImage(logo,60,36,76,76);}
    const section=bar?.section;
    if(section){c.textAlign='left';c.fillStyle=EMBER;c.font='600 22px "DM Sans", sans-serif';c.fillText(section.toUpperCase(),60,162);}

    // Piano with lit keys.
    const sounding=new Set();for(const kf of keyframes)if(!kf.rest&&t>=kf.t&&t<kf.t+kf.dur)sounding.add(kf.midi);
    const press=midi=>{const kf=keyframes.findLast(k=>k.midi===midi&&k.t<=t);return kf?clamp((t-kf.t)/.12):1;};
    c.fillStyle='rgba(81,53,31,.9)';roundRect(c,pianoX-10,pianoY-8,pianoW+20,pianoH+16,8);c.fill();
    for(const key of keys.filter(k=>!k.black)){const on=sounding.has(key.midi),dip=on?3*(1-press(key.midi)):0;
      c.fillStyle=on?GOLD:'#fbf3e0';c.fillRect(key.x+1,pianoY+dip,keyW-2,pianoH-dip);
      if(on)glow(key.x+keyW/2,pianoY+pianoH/2,keyW*1.6,.55);
      if(key.midi%12===0){c.fillStyle='rgba(81,53,31,.45)';c.font='500 13px "DM Sans", sans-serif';c.textAlign='center';c.fillText(`C${Math.floor(key.midi/12)-1}`,key.x+keyW/2,pianoY+pianoH-8);}}
    for(const key of keys.filter(k=>k.black)){const on=sounding.has(key.midi);c.fillStyle=on?EMBER:'#2d1c0f';c.fillRect(key.x,pianoY,keyW*.6,pianoH*.62);}
    // Progress.
    const progress=clamp(t/musicEnd),barX=pianoX,barW=pianoW;
    c.fillStyle='rgba(81,53,31,.18)';roundRect(c,barX,H-64,barW,8,4);c.fill();
    const fill=c.createLinearGradient(barX,0,barX+barW,0);fill.addColorStop(0,GOLD);fill.addColorStop(1,EMBER);c.fillStyle=fill;roundRect(c,barX,H-64,Math.max(8,barW*progress),8,4);c.fill();
    c.textAlign='left';c.fillStyle='#785333';c.font='500 20px "DM Sans", sans-serif';c.fillText(bar?(bar.sheetBar===bar.index+1?`Bar ${bar.sheetBar} of ${bars.length}`:`Bar ${bar.sheetBar}  ·  played ${bar.index+1} of ${bars.length}`):'',barX,H-28);
    c.textAlign='right';c.fillText('Composer Studio  ·  composerstudio.net',barX+barW,H-28);

    // Title card and closing card.
    const introAlpha=t<-.5?1:clamp(-t/.5);
    if(t<0){
      c.globalAlpha=introAlpha*.97;c.fillStyle=PAPER;c.fillRect(0,0,W,H);
      const pop=ease((t+LEAD)/1.1),y=H/2;
      c.globalAlpha=introAlpha*pop;
      if(logo)c.drawImage(logo,W/2-70,y-230+(1-pop)*30,140,140);
      c.fillStyle=INK;c.textAlign='center';c.font='500 84px Lora, Georgia, serif';c.fillText(score.title,W/2,y-20+(1-pop)*30);
      c.fillStyle='#876746';c.font='400 32px "DM Sans", sans-serif';c.fillText(`${score.key.replace('#','♯').replace('b','♭')} major  ·  ${score.meter}`,W/2,y+40);
      if(score.composerName){c.font='italic 34px Lora, Georgia, serif';c.fillStyle='#785333';c.fillText(score.composerName,W/2,y+100);}
      glow(W/2,y-160,200,.25*pop);
      c.globalAlpha=1;
    }
    if(t>musicEnd){
      const o=ease((t-musicEnd)/1.2);
      c.globalAlpha=o*.96;c.fillStyle=PAPER;c.fillRect(0,0,W,H);c.globalAlpha=o;
      if(logo)c.drawImage(logo,W/2-70,H/2-190,140,140);
      c.fillStyle=INK;c.textAlign='center';c.font='500 70px Lora, Georgia, serif';c.fillText('Composer Studio',W/2,H/2+10);
      c.fillStyle='#876746';c.font='400 30px "DM Sans", sans-serif';c.fillText('Carnatic · Solfège · Western notation, side by side',W/2,H/2+66);
      c.fillStyle=EMBER;c.font='600 30px "DM Sans", sans-serif';c.fillText('composerstudio.net',W/2,H/2+130);
      c.globalAlpha=1;
    }
  }

  drawFrame.canvas=canvas;if(globalThis.__videoDebug)Object.assign(globalThis.__videoDebug,{drawFrame,rows,bars,keyframes});
  const total=LEAD+musicEnd+OUTRO;
  if(canEncode()){
    const result=await encodeOffline({drawFrame,scheduleAudio,total,onProgress,isCancelled});
    if(result!=='unsupported')return result;
  }
  if(typeof MediaRecorder==='undefined'||!canvas.captureStream)throw new Error('This browser cannot create the video. Try Chrome, Edge or Safari.');
  const recorderFormat=recorderType();
  // Audio goes to the recording instead of the speakers.
  const context=new (window.AudioContext||window.webkitAudioContext)(),destination=context.createMediaStreamDestination();
  Object.defineProperty(context,'destination',{value:destination});
  await context.resume();
  const stream=canvas.captureStream(FPS);destination.stream.getAudioTracks().forEach(track=>stream.addTrack(track));
  const chunks=[],recorder=new MediaRecorder(stream,{mimeType:recorderFormat.mime,videoBitsPerSecond:6_000_000,audioBitsPerSecond:192_000});
  recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
  const finished=new Promise(resolve=>{recorder.onstop=resolve;});
  let cancelled=false,failed=null;
  try{
    const musicStart=context.currentTime+LEAD;
    await scheduleAudio(context,musicStart);
    drawFrame(-LEAD,1/FPS);recorder.start(1000);
    await new Promise(resolve=>{
      const step=()=>{
        if(isCancelled?.()){cancelled=true;resolve();return;}
        const t=context.currentTime-musicStart;
        const dt=lastClock===null?1/FPS:Math.min(.1,Math.max(0,t-lastClock));lastClock=t;
        try{drawFrame(t,dt);}catch(error){failed=error;resolve();return;}
        onProgress?.(clamp((t+LEAD)/(LEAD+musicEnd+OUTRO)));
        if(t>=musicEnd+OUTRO){resolve();return;}
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }finally{
    if(recorder.state!=='inactive'){recorder.stop();await finished;}stream.getTracks().forEach(track=>track.stop());context.close().catch(()=>{});
  }
  if(failed)throw failed;
  if(cancelled)return null;
  return {blob:new Blob(chunks,{type:recorderFormat.mime}),ext:recorderFormat.ext};
}

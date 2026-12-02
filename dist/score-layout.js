import {appendPrintBrand} from './print-brand.js?v=24';

export function stackSystems(bounds,{top=128,gap=20,bottom=36}={}){
  let cursor=top;
  const systems=bounds.map((box,index)=>{
    if(!Number.isFinite(box.y)||!Number.isFinite(box.height)||box.height<0)throw new Error('Unable to measure a staff line.');
    const placement={index,top:cursor,height:box.height,translateY:cursor-box.y};
    cursor+=box.height+gap;return placement;
  });
  return {systems,height:(systems.length?cursor-gap:top)+bottom};
}
export function flowPrintSystems(bounds,{padding=4}={}){
  return bounds.map((box,index)=>{
    if(!Number.isFinite(box.y)||!Number.isFinite(box.height)||box.height<0)throw new Error('Unable to measure a staff line.');
    return {index,height:box.height+padding*2,translateY:padding-box.y};
  });
}
export function fitScoreSize(width,height,availableWidth,availableHeight){
  if([width,height,availableWidth,availableHeight].some(value=>!Number.isFinite(value)||value<=0))return {width:0,height:0,scale:0,scrollX:false,scrollY:false};
  const widthScale=Math.max(.56,Math.min(1.5,availableWidth/width));
  const wholeScale=Math.min(widthScale,availableHeight/height);
  // Fit short scores into the view; let longer scores use the wider workspace.
  const scale=wholeScale>=Math.min(1,widthScale)*.85?wholeScale:widthScale;
  return {width:width*scale,height:height*scale,scale,scrollX:width*scale>availableWidth+1,scrollY:height*scale>availableHeight+1};
}
export function scoreViewportHeight(windowHeight,top,summaryHeight=0){
  return Math.max(320,Math.floor(windowHeight-Math.max(16,top)-summaryHeight-12));
}
function setTranslation(element,amount){element.setAttribute('transform',`translate(0 ${amount.toFixed(3)})`);}
function uniquePrintIds(element,prefix){
  const ids=new Map();for(const node of [element,...element.querySelectorAll('[id]')])if(node.id){ids.set(node.id,prefix+node.id);node.id=prefix+node.id;}
  for(const node of [element,...element.querySelectorAll('*')])for(const attribute of [...node.attributes]){
    let value=attribute.value.replace(/url\(#([^)]*)\)/g,(reference,id)=>ids.has(id)?`url(#${ids.get(id)})`:reference);
    if(value.startsWith('#')&&ids.has(value.slice(1)))value=`#${ids.get(value.slice(1))}`;
    if(value!==attribute.value)node.setAttribute(attribute.name,value);
  }
}
export function createScoreView({viewport,content,printRoot}){
  let current=null,lastWidth=0,frame=0,lastSystem=null,glideFrame=0;
  function glide(toTop,toLeft){
    cancelAnimationFrame(glideFrame);
    const fromTop=viewport.scrollTop,fromLeft=viewport.scrollLeft,reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches,start=performance.now(),span=450;
    if(reduce){viewport.scrollTop=toTop;viewport.scrollLeft=toLeft;return;}
    const step=now=>{const t=Math.min(1,(now-start)/span),e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;viewport.scrollTop=fromTop+(toTop-fromTop)*e;viewport.scrollLeft=fromLeft+(toLeft-fromLeft)*e;if(t<1)glideFrame=requestAnimationFrame(step);};
    glideFrame=requestAnimationFrame(step);
  }
  function fit(){
    if(!viewport.isConnected||!viewport.getClientRects().length)return;
    const summary=viewport.closest('.preview-section')?.querySelector('.score-summary');
    const style=summary?getComputedStyle(summary):null;
    const summaryHeight=summary?summary.getBoundingClientRect().height+parseFloat(style.marginTop||0)+parseFloat(style.marginBottom||0):0;
    const piano=viewport.closest('.preview-section')?.querySelector('.piano'),pianoHeight=piano&&piano.getClientRects().length?piano.getBoundingClientRect().height+parseFloat(getComputedStyle(piano).marginTop||0)+parseFloat(getComputedStyle(piano).marginBottom||0):0;
    const room=scoreViewportHeight(window.innerHeight,viewport.getBoundingClientRect().top,summaryHeight+pianoHeight);
    if(viewport.style.height!==`${room}px`){viewport.style.height=`${room}px`;viewport.style.maxHeight=`${room}px`;viewport.style.setProperty('--score-view-height',`${room}px`);}
    if(!current||!current.isConnected)return;
    const width=Number(current.dataset.scoreWidth),height=Number(current.dataset.compactHeight);
    const fitted=fitScoreSize(width,height,Math.max(1,viewport.clientWidth-2),room-2);
    content.style.width=`${fitted.width.toFixed(2)}px`;
    viewport.dataset.scrollable=fitted.scrollX||fitted.scrollY?'true':'false';
  }
  function scheduleFit(){cancelAnimationFrame(frame);frame=requestAnimationFrame(fit);}
  function refresh(){
    if(!current||!current.isConnected)return;
    const svg=current,width=Number(svg.dataset.scoreWidth),top=Number(svg.dataset.headerBottom);
    const groups=[...svg.querySelectorAll('[data-score-system]')];
    const bounds=groups.map(group=>{const box=group.getBBox();return {y:box.y,height:box.height};});
    const compact=stackSystems(bounds,{top});
    compact.systems.forEach(placement=>{setTranslation(groups[placement.index],placement.translateY);groups[placement.index].dataset.layoutTop=placement.top;groups[placement.index].dataset.layoutHeight=placement.height;});
    svg.setAttribute('viewBox',`0 0 ${width} ${compact.height}`);svg.dataset.compactHeight=compact.height;
    const footers=[...svg.querySelectorAll('[data-score-footer]')];footers.forEach(footer=>footer.setAttribute('y',compact.height-16));
    const fragment=document.createDocumentFragment();
    const definitions=[...svg.children].filter(child=>child.tagName.toLowerCase()==='defs');
    const headers=[...svg.children].filter(child=>!child.hasAttribute('data-score-system')&&!child.hasAttribute('data-score-footer')&&!child.hasAttribute('data-sheet-paper')&&child.tagName.toLowerCase()!=='defs');
    const frame=(height,label)=>{
      const copy=svg.cloneNode(false);copy.removeAttribute('style');copy.removeAttribute('data-sheet-theme');copy.setAttribute('viewBox',`0 0 ${width} ${height}`);copy.setAttribute('aria-label',label);
      definitions.forEach(definition=>copy.append(definition.cloneNode(true)));return copy;
    };
    const heading=document.createElement('div');heading.className='print-score-heading';const headingSvg=frame(top+24,'Composer logo, score title, and tempo');
    const headerContent=document.createElementNS('http://www.w3.org/2000/svg','g');setTranslation(headerContent,24);headers.forEach(header=>headerContent.append(header.cloneNode(true)));headingSvg.append(headerContent);appendPrintBrand(headingSvg);
    uniquePrintIds(headingSvg,'print-heading-');heading.append(headingSvg);fragment.append(heading);
    flowPrintSystems(bounds).forEach(placement=>{
      const container=document.createElement('div');container.className='print-score-system';container.dataset.systemIndex=placement.index;
      const copy=frame(placement.height,`Staff line ${placement.index+1}`),group=groups[placement.index].cloneNode(true);setTranslation(group,placement.translateY);copy.append(group);
      uniquePrintIds(copy,`print-system-${placement.index}-`);container.append(copy);fragment.append(container);
    });
    printRoot.replaceChildren(fragment);fit();
  }
  const observer=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width&&Math.abs(width-lastWidth)>1){lastWidth=width;scheduleFit();}});observer.observe(viewport);
  window.addEventListener('resize',scheduleFit);
  window.addEventListener('scroll',scheduleFit,{passive:true});
  return {
    set(svg){current=svg;refresh();document.fonts.ready.then(()=>{if(current===svg)refresh();});},
    fit:scheduleFit,
    scrollToEnd(){const top=Math.max(0,viewport.scrollHeight-viewport.clientHeight);if(top-viewport.scrollTop>1)glide(top,viewport.scrollLeft);},
    clear(){current=null;content.style.width='';viewport.scrollTop=0;viewport.scrollLeft=0;printRoot.replaceChildren();scheduleFit();},
    follow(element){if(!element)return;
      // One eased move per staff system, driven by our own frame loop: nothing is re-aimed mid-flight, so the view cannot oscillate.
      const system=element.closest('[data-score-system]')||element;
      const view=viewport.getBoundingClientRect(),abs=node=>{const r=node.getBoundingClientRect();return {top:r.top-view.top+viewport.scrollTop,bottom:r.bottom-view.top+viewport.scrollTop,left:r.left-view.left+viewport.scrollLeft,right:r.right-view.left+viewport.scrollLeft};};
      const note=abs(element);
      if(note.left<viewport.scrollLeft+12||note.right>viewport.scrollLeft+view.width-12)glide(viewport.scrollTop,Math.max(0,note.left-view.width*.2));
      if(system===lastSystem)return;lastSystem=system;
      content.style.paddingBottom=`${Math.round(view.height)}px`;
      const box=abs(system),top=viewport.scrollTop;
      const h=box.bottom-box.top,target=Math.max(0,box.top-Math.min(h*2,Math.max(0,view.height-h*1.6)));
      if(Math.abs(target-top)<8)return;
      glide(target,viewport.scrollLeft);
    },
    resetFollow(){lastSystem=null;content.style.paddingBottom='';cancelAnimationFrame(glideFrame);}
  };
}

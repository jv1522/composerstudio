const NS='http://www.w3.org/2000/svg';
let paperId=0;
function element(name,attributes={}){const node=document.createElementNS(NS,name);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,value);return node;}
export const SCORE_INK='#51351f';
export function applySheetTheme(svg){
  const colors={'#273b30':'#51351f','#8b9a8d':'#876746','#617566':'#785333','#304d39':'#5c3d24','#28684b':'#6d4529','#223d2b':'#51351f','#577260':'#815d38','#526e59':'#76502d','#abb5ac':'#997b55','#b1bbb1':'#977952','#a1aea2':'#977952'};
  svg.setAttribute('fill',SCORE_INK);svg.setAttribute('stroke',SCORE_INK);svg.dataset.sheetTheme='antique';
  for(const node of svg.querySelectorAll('*'))for(const attribute of ['fill','stroke']){
    const value=node.getAttribute(attribute)?.toLowerCase();
    if(value&&colors[value])node.setAttribute(attribute,colors[value]);
    else if(value&&['black','#000','#000000'].includes(value))node.setAttribute(attribute,SCORE_INK);
  }
  const id=`antique-paper-${++paperId}`,defs=element('defs');
  const wash=element('linearGradient',{id:`${id}-wash`,x1:'0%',y1:'0%',x2:'100%',y2:'0%'});
  for(const [offset,color]of [['0%','#d7b680'],['4%','#edd9b1'],['18%','#f4e4c5'],['55%','#f8ebd1'],['84%','#f1dfbd'],['97%','#e6cca0'],['100%','#d4ae74']])wash.append(element('stop',{offset,'stop-color':color}));
  const grain=element('pattern',{id:`${id}-grain`,width:18,height:18,patternUnits:'userSpaceOnUse'});
  grain.append(element('path',{d:'M1 3h2m7 5h1M4 14h2m9 2h1',stroke:'#8b633c','stroke-width':'.6',opacity:'.12'}));
  defs.append(wash,grain);
  const paper=element('g',{'data-sheet-paper':'','aria-hidden':'true','pointer-events':'none'});
  paper.append(element('rect',{width:'100%',height:'100%',fill:`url(#${id}-wash)`,stroke:'none'}),element('rect',{width:'100%',height:'100%',fill:`url(#${id}-grain)`,stroke:'none'}));
  svg.prepend(defs,paper);
}
export function highlightPlayedNote(node,active){
  if(!node)return;
  node.classList.toggle('playing-note',active);
  const previous=node.querySelector('.playback-halo');
  if(!active){previous?.remove();return;}
  if(previous)return;
  const head=node.querySelector('.vf-notehead > path')||node.querySelector('.vf-notehead')||node,box=head.getBBox();
  const halo=element('ellipse',{cx:box.x+box.width/2,cy:box.y+box.height/2,rx:Math.max(17,box.width/2+9),ry:Math.max(16,box.height/2+8),fill:'#fff296',stroke:'#0878ee','stroke-width':2.2,class:'playback-halo','aria-hidden':'true','pointer-events':'none'});
  node.prepend(halo);
}

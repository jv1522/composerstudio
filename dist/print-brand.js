const NS='http://www.w3.org/2000/svg';
function element(name,attributes={},text){const node=document.createElementNS(NS,name);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,value);if(text!==undefined)node.textContent=text;return node;}

export function appendPrintBrand(svg){
  const defs=element('defs'),gradient=element('linearGradient',{id:'print-brand-gold',x1:'0%',y1:'0%',x2:'100%',y2:'100%'});
  gradient.append(element('stop',{offset:'0%','stop-color':'#e5c58a'}),element('stop',{offset:'100%','stop-color':'#b78442'}));defs.append(gradient);svg.append(defs);
  const logo=element('g',{'data-print-logo':'',role:'img','aria-label':'Composer Notation Studio logo',transform:'translate(43 8)'});
  logo.append(element('rect',{width:36,height:36,rx:7,fill:'url(#print-brand-gold)',stroke:'#b78e52','stroke-width':1}));
  const icon=element('g',{transform:'translate(5 5) scale(1.05)',fill:'none',stroke:'#412b19','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round'});
  for(const child of document.getElementById('i-music').children)icon.append(child.cloneNode(true));logo.append(icon);
  logo.append(element('text',{x:45,y:22,fill:'#51351f',stroke:'none','font-family':'Lora, Georgia, serif','font-size':23},'Composer'));
  logo.append(element('text',{x:46,y:35,fill:'#876746',stroke:'none','font-family':'DM Sans, sans-serif','font-size':7,'font-weight':600,'letter-spacing':1.7},'NOTATION STUDIO'));
  svg.append(logo);
}

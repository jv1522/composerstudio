import test from 'node:test';
import assert from 'node:assert/strict';
import {compileScore} from '../dist/core.js';
import {scoreNotation,scoreNavigation,rehearsalLabels} from '../dist/arrangement.js';
const base={title:'Navigation',key:'D',meter:'4/4',duration:1,octave:4,tempo:90,labels:'swara',barsPerLine:4,input:Array(24).fill('sa:4').join(' ')};
const section=(id,name,startBar,endBar=startBar,plays=1)=>({id,name,startBar,endBar,plays});
const sections=[section('section-p','Pallavi',1,8),section('section-a','Anupallavi',9,16),section('section-c','Charanam 1',17,24)];
const compile=(route,extra={})=>compileScore({...base,...extra,arrangement:{enabled:true,sections,order:route.map(index=>sections[index].id)}});
// Read the engraved instructions as a performer: markers take effect only
// during their matching al Fine/al Coda return, and each jump is taken once.
function performNotation(plan){
  const result=[],used=new Set();let position=0,mode=null;
  for(let guard=0;position<plan.blocks.length&&guard<1000;guard++){
    const block=plan.blocks[position];
    result.push(...Array(block.section.plays).fill(block.section.id));
    const exits=plan.markers.filter(marker=>marker.bar===block.endBar);
    if(mode==='fine'&&exits.some(marker=>marker.kind==='fine'))return result;
    if(mode==='coda'&&exits.some(marker=>marker.kind==='to-coda')){
      position=plan.blocks.findIndex(item=>item.startBar===plan.signs.find(sign=>sign.kind==='coda').bar);mode=null;continue;
    }
    const jump=exits.find(marker=>marker.mode&&!used.has(marker));
    if(jump){used.add(jump);mode=jump.mode;position=plan.blocks.findIndex(item=>item.startBar===jump.targetBar);}
    else position++;
  }
  assert.ok(position>=plan.blocks.length,'notation must terminate');return result;
}
function verifyRoute(score){
  const plan=scoreNotation(score),byId=new Map(score.arrangement.sections.map(section=>[section.id,section]));
  assert.deepEqual(performNotation(plan),score.arrangement.order.flatMap(id=>Array(byId.get(id).plays).fill(id)));
  assert.doesNotMatch(JSON.stringify({markers:plan.markers,signs:plan.signs}),/Pallavi|Anupallavi|Charanam|Visit|Go to|Continue to|On return only/i);
  return plan;
}
test('a final return uses D.C. al Fine without editor names or visit captions',()=>{
  const score=compile([0,1,0]),before=JSON.stringify(score.performance),plan=verifyRoute(score);
  assert.deepEqual(plan.markers.map(marker=>[marker.bar,marker.kind,marker.text]),[[8,'fine','Fine'],[16,'dc','D.C. al Fine']]);
  assert.ok(plan.markers.every(marker=>marker.caption===''));
  assert.equal(plan.measures.length,16);assert.equal(JSON.stringify(score.performance),before);
});
test('Pallavi–Anupallavi–Pallavi–Charanam–Pallavi uses Coda and a final D.C. al Fine',()=>{
  const plan=verifyRoute(compile([0,1,0,2,0]));
  assert.equal(plan.measures.length,24);
  assert.ok(plan.markers.some(marker=>marker.bar===16&&marker.text==='D.C. al Coda'));
  assert.ok(plan.markers.some(marker=>marker.bar===8&&marker.text==='To Coda'));
  assert.ok(plan.markers.some(marker=>marker.bar===24&&marker.text==='D.C. al Fine'));
  assert.deepEqual(plan.signs,[{bar:17,kind:'coda',text:'Coda'}]);
});
test('a return to an interior section uses D.S. and a segno at its destination',()=>{
  const plan=verifyRoute(compile([0,1,2,1]));
  assert.ok(plan.markers.some(marker=>marker.bar===24&&marker.text==='D.S. al Fine'));
  assert.deepEqual(plan.signs,[{bar:9,kind:'segno',text:'Segno'}]);
});
test('additional returns are written out without conditional visit prose',()=>{
  const plan=verifyRoute(compile([0,1,0,2,0,1,0]));
  assert.deepEqual(plan.blocks.map(block=>block.section.id),['section-p','section-a','section-c','section-p','section-a']);
  assert.deepEqual(plan.blocks[0].visits,[1,3,7]);assert.deepEqual(plan.blocks[3].visits,[5]);
});
test('local repeats remain explicit after D.C. and D.S.',()=>{
  const score=compile([0,1,0]);score.arrangement.sections[0].plays=2;
  const plan=verifyRoute(score);assert.match(plan.markers.find(marker=>marker.mode==='fine').caption,/with repeats/);
});
test('sequential and disabled arrangements have no jump instructions',()=>{
  assert.deepEqual(scoreNavigation(compile([0,1,2])),{markers:[],signs:[]});
  const score=compile([0,1,0]);score.arrangement.enabled=false;
  assert.deepEqual(scoreNavigation(score),{markers:[],signs:[]});
  assert.deepEqual(scoreNotation(score).measures.map(measure=>measure.notes),score.measures);
});
test('rehearsal marks are stable source-order letters, including AA after Z',()=>{
  assert.deepEqual([...rehearsalLabels({sections:[sections[2],sections[0],sections[1]]}).values()],['A','B','C']);
  const many=Array.from({length:28},(_,index)=>section(`section-${index}`,'Hidden editor name',index+1));
  assert.equal(rehearsalLabels({sections:many}).get('section-26'),'AA');
});
test('notation preserves every route of up to six steps across three sections',()=>{
  for(let length=1;length<=6;length++)for(let encoded=0;encoded<3**length;encoded++){
    let value=encoded;const route=Array.from({length},()=>{const next=value%3;value=Math.floor(value/3);return next;});
    verifyRoute(compile(route));
  }
});
test('copied sections clip boundary ties without changing the original score',()=>{
  const score=compileScore({...base,input:'sa:8 ri:4',arrangement:{enabled:true,sections:[section('section-a','Pallavi',2),section('section-b','Charanam',3)],order:['section-a','section-b','section-a']}});
  const plan=scoreNotation(score);
  assert.equal(plan.measures[0].notes[0].tieIn,false);assert.equal(plan.measures[0].notes[0].first,true);
  assert.equal(score.measures[1][0].tieIn,true);
});

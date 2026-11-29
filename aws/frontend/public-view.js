const NAME=/^[a-z][a-z0-9-]{2,29}$/,ID=/^[a-zA-Z0-9_-]{1,150}$/;
export function publicRoute(pathname){
  const [username,id,...rest]=pathname.split('/').filter(Boolean);
  if(!username||rest.length||!NAME.test(username)||(id!==undefined&&!ID.test(id)))return null;
  return {username,id};
}
export function validCopy(state){const copy=state?.copy;return copy&&NAME.test(copy.username)&&ID.test(copy.id)?{username:copy.username,id:copy.id}:null;}
export function memoryStorage(){const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key),eventKey:key=>key};}
export async function fetchPublic(apiUrl,username,id,cursor){
  let result;
  try{result=await fetch(`${apiUrl}/public/${encodeURIComponent(username)}${id?'/'+encodeURIComponent(id):''}${cursor?'?cursor='+encodeURIComponent(cursor):''}`,{signal:AbortSignal.timeout(20000)});}catch{throw new Error('Cannot reach Composer. Check your connection.');}
  const data=await result.json().catch(()=>({}));
  if(!result.ok)throw new Error(result.status===404?'This page does not exist.':data.error??'The page could not be loaded.');
  return data;
}
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
// viewer: {signIn(copy)} for visitors, {saveCopy(score)} for signed-in users.
export function createPublicView({apiUrl,route,viewer}){
  return {
    mount({show,notify}){
      document.body.dataset.publicView='true';document.getElementById('projects-view').hidden=true;document.getElementById('editor-view').hidden=true;
      const run=route.id?composition:listing;
      return run().catch(error=>{showMessage(error.message);});
      function showMessage(text){document.querySelector('.public-banner,.public-list')?.remove();const box=el('main','public-list');box.append(el('h1','','Composer'),el('p','error',text));const home=el('a','button primary','Open Composer');home.href='/';box.append(home);document.body.append(box);}
      async function composition(){
        const banner=el('div','public-banner');banner.setAttribute('role','region');banner.setAttribute('aria-label','Shared composition');
        banner.append(el('span','','Loading composition…'));document.querySelector('.topbar').after(banner);
        const {owner,composition:item}=await fetchPublic(apiUrl,route.username,route.id);
        show(item.score);document.title=`${item.score.title} · Composer`;
        const by=el('span','public-banner-text'),link=el('a','',owner.username);link.href=`/${owner.username}`;by.append('Shared by ',link,' · view and play only');
        const action=el('button','button primary');action.type='button';
        if(viewer.saveCopy){
          action.textContent='Save a copy to my library';
          action.addEventListener('click',async()=>{action.disabled=true;try{await viewer.saveCopy(item.score);action.textContent='Saved to your library';notify?.('A copy was saved to your library.');}catch(error){action.disabled=false;notify?.(error.message);}});
        }else{
          action.textContent='Sign in to save a copy';
          action.addEventListener('click',async()=>{action.disabled=true;try{await viewer.signIn({username:owner.username,id:item.id});}catch(error){action.disabled=false;notify?.(error.message);}});
        }
        banner.replaceChildren(by,action);
      }
      async function listing(){
        const box=el('main','public-list');box.setAttribute('aria-label','Shared compositions');box.append(el('p','','Loading…'));document.querySelector('.topbar').after(box);
        const {owner,compositions:items,cursor}=await fetchPublic(apiUrl,route.username);
        document.title=`${owner.username} · Composer`;
        const heading=el('h1','',`${owner.username}'s compositions`),note=el('p','public-note','Anyone with these links can view and play them.'),list=el('div','public-cards');
        const add=records=>{for(const item of [...records].sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))){const card=el('a','public-card');card.href=`/${owner.username}/${item.id}`;card.append(el('strong','',item.title),el('span','',[item.composerName,`${item.key} major`,item.meter].filter(Boolean).join(' · ')));list.append(card);}};
        add(items);if(!items.length)list.append(el('p','','Nothing has been shared yet.'));
        box.replaceChildren(heading,note,list);
        let next=cursor;
        if(next){
          const more=el('button','button subtle','Show more');more.type='button';box.append(more);
          more.addEventListener('click',async()=>{more.disabled=true;try{const page=await fetchPublic(apiUrl,route.username,null,next);add(page.compositions);next=page.cursor;if(!next)more.remove();else more.disabled=false;}catch(error){notify?.(error.message);more.disabled=false;}});
        }
      }
    }
  };
}

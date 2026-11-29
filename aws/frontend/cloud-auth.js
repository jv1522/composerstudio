import {UserManager,WebStorageStateStore} from 'oidc-client-ts';
import {RemoteLibrary,scopedStorage} from './remote-library.js';
function gate(){
  document.body.dataset.cloudGate='true';
  const root=document.createElement('section');root.className='cloud-gate';root.setAttribute('aria-label','Composer account');
  root.innerHTML='<div class="cloud-card"><div class="cloud-brand"></div><h1 id="cloud-title">Your music, wherever you are.</h1><p id="cloud-detail">Sign in with Google to save your projects and compositions.</p><p id="cloud-error" class="error" role="alert" hidden></p><div id="cloud-controls"></div><p class="cloud-privacy">Your compositions are private. Usage analytics record features used, without your music, name, or email.</p></div>';
  root.querySelector('.cloud-brand').append(document.querySelector('.brand').cloneNode(true));document.body.append(root);
  const controls=root.querySelector('#cloud-controls');
  const message=text=>{const el=root.querySelector('#cloud-error');el.textContent=text;el.hidden=!text;};
  return {root,controls,message,detail:text=>{root.querySelector('#cloud-detail').textContent=text;},title:text=>{root.querySelector('#cloud-title').textContent=text;},close(){root.remove();delete document.body.dataset.cloudGate;}};
}
export async function startCloud(config){
  const screen=gate(),origin=location.origin,redirect=origin+'/',manager=new UserManager({
    authority:config.issuer,client_id:config.clientId,redirect_uri:redirect,response_type:'code',scope:'openid email profile composer/api',
    automaticSilentRenew:false,loadUserInfo:false,userStore:new WebStorageStateStore({store:sessionStorage}),stateStore:new WebStorageStateStore({store:sessionStorage}),
    metadata:{issuer:config.issuer,authorization_endpoint:config.authDomain+'/oauth2/authorize',token_endpoint:config.authDomain+'/oauth2/token',jwks_uri:config.issuer+'/.well-known/jwks.json',revocation_endpoint:config.authDomain+'/oauth2/revoke'},
    extraQueryParams:{identity_provider:'Google'}
  });
  let user,refreshing;
  async function token(){if(!user||user.expired){refreshing??=manager.signinSilent().finally(()=>{refreshing=null;});user=await refreshing;}return user.access_token;}
  async function request(path,method='GET',body){
    const access=await token();let result;
    try{result=await fetch(config.apiUrl+path,{method,headers:{Authorization:`Bearer ${access}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});}catch{throw new Error('Cannot reach cloud saving. Check your connection. Your draft stays on this device.');}
    const data=await result.json();if(!result.ok){const error=new Error(result.status===401?'Your session expired. Reload and sign in again.':data.error??'The request could not be completed.');error.status=result.status;throw error;}return data;
  }
  const button=(label,action)=>{const b=document.createElement('button');b.type='button';b.className='button primary';b.textContent=label;b.addEventListener('click',async()=>{b.disabled=true;screen.message('');try{await action();}catch(error){screen.message(error.message);b.disabled=false;}});return b;};
  try{
    if(new URLSearchParams(location.search).has('code')||new URLSearchParams(location.search).has('error')){
      try{user=await manager.signinRedirectCallback();}finally{history.replaceState({},'',redirect);}
    }else user=await manager.getUser();
    if(user?.expired){try{await token();}catch{user=null;await manager.removeUser();}}
    if(!user){screen.controls.append(button('Continue with Google',()=>manager.signinRedirect()));await new Promise(()=>{});}
    screen.detail('Loading your projects…');
    let {profile}=await request('/profile');
    if(!profile){
      screen.title('Choose your workspace name');screen.detail('Your private library will be at composer.studio/your-name. This name does not make your compositions public.');
      profile=await new Promise(resolve=>{
        const form=document.createElement('form');form.innerHTML='<label class="field">Username<input name="username" required minlength="3" maxlength="30" pattern="[a-z][a-z0-9-]{2,29}" autocomplete="username" placeholder="e.g. jnaneswar"></label><button class="button primary" type="submit">Create my workspace</button>';
        form.addEventListener('submit',async event=>{event.preventDefault();const b=form.querySelector('button');b.disabled=true;screen.message('');try{const result=await request('/profile','PUT',{username:form.elements.username.value.trim()});resolve(result.profile);}catch(error){screen.message(error.message);b.disabled=false;}});screen.controls.replaceChildren(form);
      });
    }
    const library=new RemoteLibrary(request);await library.refresh();
    const expectedPath=`/${profile.username}`,legacyPath=`/u/${profile.username}`,path=location.pathname.replace(/\/$/,'');if(path&&path!==expectedPath&&path!==legacyPath)throw new Error('This workspace belongs to another user. Open your own workspace from the home page.');
    history.replaceState({},'',expectedPath);screen.close();
    const account=document.getElementById('cloud-account');account.hidden=false;document.getElementById('cloud-username').textContent=profile.username;
    document.getElementById('cloud-signout').addEventListener('click',async()=>{
      document.getElementById('cloud-signout').disabled=true;
      try{await manager.revokeTokens(['refresh_token']);}catch{}await manager.removeUser();
      localStorage.setItem('composer-cloud-signout',String(Date.now()));
      location.assign(`${config.authDomain}/logout?client_id=${encodeURIComponent(config.clientId)}&logout_uri=${encodeURIComponent(redirect)}`);
    });
    window.addEventListener('storage',event=>{if(event.key==='composer-cloud-signout'){manager.removeUser().finally(()=>location.replace('/'));}});
    document.querySelectorAll('.library-storage-note').forEach(el=>el.textContent='Projects and saved compositions sync to your private cloud library. Unsaved drafts stay on this device. Download backups for an extra copy.');
    const track=(type,properties={})=>{void request('/events','POST',{type,properties}).catch(()=>{});};
    let busy=false;window.addEventListener('focus',async()=>{if(busy)return;busy=true;try{await library.refresh();window.dispatchEvent(new Event('composer-library-refreshed'));}catch{}finally{busy=false;}});
    return {repository:library,storage:scopedStorage(localStorage,user.profile.sub),track};
  }catch(error){
    screen.message(error.message||'Sign-in could not complete.');screen.controls.replaceChildren(button('Try again',async()=>{await manager.removeUser();location.assign('/');}));
    await new Promise(()=>{});
  }
}

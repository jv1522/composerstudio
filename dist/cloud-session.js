import {CLOUD_CONFIG} from './cloud-config.js';
export async function openCloudSession(){
  if(!CLOUD_CONFIG.enabled)return {storage:localStorage,repository:null,track:()=>{}};
  const {startCloud}=await import('./cloud-auth.js');
  return startCloud(CLOUD_CONFIG);
}

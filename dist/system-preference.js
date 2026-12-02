export const SYSTEMS=Object.freeze(['swara','solfege','western']);
export const SYSTEM_STORAGE_KEY='composer-system-v1';
export const isSystem=value=>SYSTEMS.includes(value);
export function loadSystem(storage){
  try{const value=storage.getItem(SYSTEM_STORAGE_KEY);return isSystem(value)?value:null;}catch{return null;}
}
export function saveSystem(storage,system){
  if(!isSystem(system))throw new Error('Unknown notation system.');
  try{storage.setItem(SYSTEM_STORAGE_KEY,system);return true;}catch{return false;}
}
export function applySystemTheme(root,system){
  if(isSystem(system))root.dataset.system=system;else delete root.dataset.system;
}

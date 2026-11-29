import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const DEFAULT_BASE='/carnatic/etudes';
export function validateBasePath(path=DEFAULT_BASE){if(!/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(path))throw new Error('Use a base path such as /carnatic/etudes without a trailing slash.');return path;}
export function withBase(html,basePath=DEFAULT_BASE){
  const prefix=validateBasePath(basePath)+'/';
  // Absolute asset URLs keep the slashless entry point working without changing
  // how local SVG fragment references (icons, paper patterns) resolve.
  return html.replace(/\b(src|href)="(?![a-z]+:|\/|#)([^"]+)"/gi,(_,attribute,value)=>`${attribute}="${prefix}${value.replace(/^\.\//,'')}"`);
}
export async function packageSelfHost(destination=resolve('self-host'),basePath=DEFAULT_BASE){
  validateBasePath(basePath);const target=join(destination,'site',basePath.slice(1)),dist=fileURLToPath(new URL('../dist/',import.meta.url));
  await mkdir(target,{recursive:true});await cp(dist,target,{recursive:true});await writeFile(join(target,'index.html'),withBase(await readFile(join(dist,'index.html'),'utf8'),basePath));
  const firebase={hosting:{public:'site',ignore:['firebase.json','**/.*'],rewrites:[{source:basePath,destination:`${basePath}/index.html`},{source:`${basePath}/`,destination:`${basePath}/index.html`}],headers:[{source:`${basePath}/**`,headers:[{key:'Cache-Control',value:'no-cache'},{key:'X-Content-Type-Options',value:'nosniff'}]}]}};
  await writeFile(join(destination,'firebase.json'),JSON.stringify(firebase,null,2)+'\n');return target;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(await packageSelfHost());

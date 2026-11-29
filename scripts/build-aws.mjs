import {build} from 'esbuild';
import {cp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {template} from '../aws/stack.mjs';
export async function buildAws(outputs=null){
  const root=fileURLToPath(new URL('../',import.meta.url));
  await rm(root+'.aws-build/site',{recursive:true,force:true});await mkdir(root+'.aws-build/lambda',{recursive:true});
  await build({entryPoints:[root+'aws/backend/index.mjs'],bundle:true,platform:'node',target:'node22',format:'esm',outfile:root+'.aws-build/lambda/index.mjs',banner:{js:"import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"}});
  await cp(root+'dist',root+'.aws-build/site',{recursive:true,filter:source=>!source.split('/').includes('.openai')});
  await build({entryPoints:[root+'aws/frontend/cloud-auth.js'],bundle:true,platform:'browser',target:['es2022'],format:'esm',minify:true,outfile:root+'.aws-build/site/cloud-auth.js'});
  let html=await readFile(root+'.aws-build/site/index.html','utf8');
  // Root-relative assets keep /u/username workspaces and OAuth callbacks working.
  html=html.replace(/\b(src|href)="(?![a-z]+:|\/|#)([^"]+)"/gi,(_,attr,url)=>`${attr}="/${url}"`);
  await writeFile(root+'.aws-build/site/index.html',html);
  if(outputs){const config={enabled:true,apiUrl:outputs.ApiUrl,issuer:outputs.Issuer,clientId:outputs.ClientId,authDomain:outputs.AuthDomain};for(const field of ['apiUrl','issuer','clientId','authDomain'])if(!config[field])throw new Error(`Missing cloud output ${field}`);await writeFile(root+'.aws-build/site/cloud-config.js',`export const CLOUD_CONFIG=Object.freeze(${JSON.stringify(config)});\n`);}
  await writeFile(root+'.aws-build/template.json',JSON.stringify(template(),null,2));
  for(const name of ['backend.zip','site.zip'])await rm(root+'.aws-build/'+name,{force:true});
  execFileSync('zip',['-q','-r',root+'.aws-build/backend.zip','.'],{cwd:root+'.aws-build/lambda'});
  execFileSync('zip',['-q','-r',root+'.aws-build/site.zip','.'],{cwd:root+'.aws-build/site'});
  console.log(`AWS artifacts built. Cloud sign-in ${outputs?'enabled':'awaits stack outputs (local mode only)'}.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const path=process.argv[2];await buildAws(path?JSON.parse(await readFile(path,'utf8')):null);}

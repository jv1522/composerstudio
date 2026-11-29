import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DEFAULT_BASE,validateBasePath,withBase} from './package-self-host.mjs';
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
export function createAppServer({root=fileURLToPath(new URL('../dist/',import.meta.url)),basePath=DEFAULT_BASE}={}){
  root=resolve(root);validateBasePath(basePath);
  return createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
    let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end('Invalid path');return;}
    if(pathname==='/healthz'){res.writeHead(200,{'Content-Type':'text/plain'});res.end(req.method==='HEAD'?undefined:'ok');return;}
    if(pathname!==basePath&&!pathname.startsWith(basePath+'/')){res.writeHead(404);res.end('Not found');return;}
    const relative=pathname.slice(basePath.length).replace(/^\//,'')||'index.html';
    if(relative.split('/').some(segment=>segment==='..'||segment.startsWith('.'))||relative.includes('\\')){res.writeHead(403);res.end('Forbidden');return;}
    const filename=resolve(root,relative);
    if(!filename.startsWith(root+sep)){res.writeHead(403);res.end('Forbidden');return;}
    try{if(!(await stat(filename)).isFile())throw new Error('Not a file');let body=await readFile(filename);if(relative==='index.html')body=Buffer.from(withBase(body.toString('utf8'),basePath));res.writeHead(200,{'Content-Type':MIME[extname(filename)]||'application/octet-stream','Cache-Control':'no-cache','Content-Length':body.length});res.end(req.method==='HEAD'?undefined:body);}catch{res.writeHead(404);res.end('Not found');}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT||8080);createAppServer({basePath:process.env.BASE_PATH||DEFAULT_BASE}).listen(port,'0.0.0.0',()=>console.log(`Carnatic Etudes listening on port ${port}`));}

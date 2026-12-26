// Zero-dependency static server for local development (Windows, macOS, Linux).
// PORT and HOST can be overridden; HOST=0.0.0.0 exposes it to phones on the same network.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,normalize,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const port=Number(process.env.PORT)||8000,host=process.env.HOST||'localhost';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};

createServer(async(req,res)=>{
 try{
  let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(path.endsWith('/'))path+='index.html';
  const file=normalize(join(root,path));
  if(!file.startsWith(root.endsWith(sep)?root:root+sep))throw Error('Outside root');
  const body=await readFile(file);
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
 }catch{res.writeHead(404,{'Content-Type':'text/plain'}).end('Not found')}
}).on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${port} je zauzet. Postavi drugi, npr. PORT=8080 (PowerShell: $env:PORT=8080; npm start).`:e.message);process.exit(1)}).listen(port,host,()=>console.log(`SoundEra: http://${host==='0.0.0.0'?'localhost':host}:${port}`));

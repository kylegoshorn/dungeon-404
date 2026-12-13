import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.js':'text/javascript','.webp':'image/webp','.ttf':'font/ttf'};
http.createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;if(['/api/login','/api/game'].includes(path)){let data='';for await(const c of req){data+=c;if(data.length>18000){res.writeHead(413).end();return}}req.body=data;res.status=n=>{res.statusCode=n;return res};res.json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))};const fn=await import('../api/'+path.split('/').at(-1)+'.js');await fn.default(req,res);return}
 const f=resolve(root,'.'+(path==='/'||path==='/account'?'/index.html':decodeURIComponent(path)));if(!f.startsWith(resolve(root)+sep))throw Error();const d=await readFile(f);res.setHeader('Content-Type',mime[extname(f)]||'application/octet-stream');res.end(d)}catch{res.writeHead(404).end('Unavailable')}}).listen(Number(process.env.PORT||4040),'127.0.0.1');

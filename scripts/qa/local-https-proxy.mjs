/** Test-only TLS terminator for secure cookies. Listens exclusively on loopback. */
import {createServer} from 'node:https'
import {request} from 'node:http'
import {readFileSync} from 'node:fs'
const options={key:readFileSync(process.env.QA_TLS_KEY),cert:readFileSync(process.env.QA_TLS_CERT)}
createServer(options,(req,res)=>{
 const upstream=request({hostname:'127.0.0.1',port:3097,path:req.url,method:req.method,headers:req.headers},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res)})
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
 req.pipe(upstream)
}).listen(3443,'127.0.0.1')

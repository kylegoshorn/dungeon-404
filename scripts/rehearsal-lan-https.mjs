/** Local rehearsal sandbox only (scripts/rehearsal-sandbox.sh with LAN=1): an HTTPS front door so a physical iPad on
 *  the same Wi-Fi can sign in to the FICTIONAL sandbox. The app keeps secure (HTTPS-only) cookies in production mode,
 *  so a plain http://<Mac address> would not keep a sign-in. The sandbox itself still listens on 127.0.0.1 only; this
 *  forwards to it and nothing else. It refuses to start when a hosted database is configured in the shell. */
import {createServer} from 'node:https'
import {request} from 'node:http'
import {readFileSync} from 'node:fs'
if(process.env.DATABASE_URL||process.env.VERCEL)throw Error('Refusing: a hosted database is configured in this shell')
const port=Number(process.env.SANDBOX_HTTPS_PORT??3443),upstreamPort=Number(process.env.SANDBOX_PORT??3098)
const options={key:readFileSync(process.env.SANDBOX_TLS_KEY),cert:readFileSync(process.env.SANDBOX_TLS_CERT)}
createServer(options,(req,res)=>{
 const upstream=request({hostname:'127.0.0.1',port:upstreamPort,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-proto':'https'}},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res)})
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
 req.pipe(upstream)
}).listen(port,'0.0.0.0',()=>console.log(`HTTPS front door for the fictional sandbox on port ${port} (all interfaces) -> 127.0.0.1:${upstreamPort}`))

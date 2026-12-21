// Local-only TLS front for the acceptance run: https://localhost:3416 -> http://localhost:3415.
// Needed because the production session cookie is Secure and WebKit (unlike Chromium) does not treat
// http://localhost as a secure origin. Generates a throwaway self-signed certificate in the OS temp dir.
const https = require('https'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path')
const { execFileSync } = require('child_process')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd404-tls-'))
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
  '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' })
const [listen, target] = [Number(process.env.TLS_PORT ?? 3416), Number(process.env.TARGET_PORT ?? 3415)]
https.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (req, res) => {
  const up = http.request({ host: '127.0.0.1', port: target, method: req.method, path: req.url,
    headers: { ...req.headers, 'x-forwarded-proto': 'https' } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
  up.on('error', e => { res.writeHead(502); res.end(String(e)) }); req.pipe(up)
}).listen(listen, '127.0.0.1', () => console.log(`tls proxy https://localhost:${listen} -> http://localhost:${target}`))

import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname,resolve} from 'node:path'
import {gzipSync} from 'node:zlib'

export function serve(root = '.', port = 8080, review = false) {
  const mime = {'.bin':'application/octet-stream','.webmanifest':'application/manifest+json','.hdr':'image/vnd.radiance','.md':'text/plain','.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.mp3':'audio/mpeg','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.wasm':'application/wasm'}
  const server = createServer(async (req,res) => {
    const url = new URL(req.url,'http://localhost')
    const path = decodeURI(url.pathname).replace(/^\/infiniteride\//,'') || 'index.html'
    try {
      if (!url.pathname.startsWith('/infiniteride/') || (!['index.html','manifest.webmanifest','sw.js'].includes(path) && !path.startsWith('web/')) || path.includes('..')) throw Error()
      let bytes = await readFile(resolve(root,path))
      if(review&&path==='web/main.js')bytes=Buffer.concat([bytes,Buffer.from('\nwindow.rideQA={s,user,b,w,app,log,persist,mode,hud,physics,here,access,photo};\n')])
      const zip = /gzip/.test(req.headers['accept-encoding']) && /\.(js|css|svg|html|glb)$/.test(path)
      res.writeHead(200, {'Content-Type':mime[extname(path)] || 'application/octet-stream', 'Cache-Control':'no-store',...zip && {'Content-Encoding':'gzip'}})
      res.end(zip ? gzipSync(bytes) : bytes)
    } catch {res.writeHead(404).end()}
  })
  return server.listen(port,'127.0.0.1')
}
if (process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  serve()
  console.log('http://127.0.0.1:8080/infiniteride/')
}

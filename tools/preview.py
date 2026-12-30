"""Serve only digest-checked UI files from locally built Fungi Apps."""
import hashlib, json, mimetypes, re, sys
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
BASE=Path(__file__).resolve().parent.parent
def index(base):
    assets={}
    titles={}
    for pkg in sorted(base.glob('*/package.json')):
        path=pkg.parent
        if not (path/'dist/release.json').exists():continue
        info=json.loads(pkg.read_text())
        if not info.get('fungi'):continue
        slug=path.name
        if not re.fullmatch('[a-z0-9-]+',slug):raise ValueError(slug)
        release=json.loads((path/'dist/release.json').read_text())
        if release['appId']!=info['fungi']['appId']:raise ValueError(slug+' identity mismatch')
        def read(o):
            key=o['artifactRef'].split(':')[-1]
            if not re.fullmatch('[a-z0-9.-]+',key) or key.startswith('.'):raise ValueError('Invalid artifact')
            f=path/'dist/artifacts'/key
            if f.is_symlink() or f.resolve().parent!=(path/'dist/artifacts').resolve():raise ValueError('Unexpected path')
            data=f.read_bytes()
            if 'sha256:'+hashlib.sha256(data).hexdigest()!=o.get('digest',o.get('artifactDigest')):raise ValueError(key)
            return data
        release_ui=json.loads(read(release['artifact']))['ui']
        manifest=json.loads(read(release_ui))
        for a in manifest['assets']:
            data=read(a)
            if len(data)!=a['byteLength'] or 'sha256:'+hashlib.sha256(data).hexdigest()!=a['digest']:raise ValueError(a['path'])
            url='/'+slug+'/'+a['path'].lstrip('/')
            if '..' in url or url in assets:raise ValueError(url)
            assets[url]=(a.get('contentType') or mimetypes.guess_type(url)[0] or 'application/octet-stream',data)
        assets['/'+slug+'/']=assets['/'+slug+'/index.html']
        titles[slug]=info['fungi']['app']['displayName']
    return assets,titles
def serve(port):
    assets,titles=index(BASE)
    if not titles:sys.exit('Build at least one App first.')
    if __package__:
        from .launcher import launcher
    else:
        from launcher import launcher
    page=launcher(titles)
    assets['/']=('text/html; charset=utf-8',page.encode())
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.headers.get('Host')!=f'127.0.0.1:{port}':return self.send_error(403)
            pair=assets.get(urlsplit(self.path).path)
            if not pair:return self.send_error(404)
            mime,data=pair
            self.send_response(200)
            self.send_header('Content-Type',mime)
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Length',str(len(data)))
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            self.wfile.write(data)
        def log_message(self,*args):pass
    with ThreadingHTTPServer(('127.0.0.1',port),Handler) as http:
        print(f'{len(titles)} Apps at http://127.0.0.1:{port}/',flush=True)
        http.serve_forever()
if __name__=='__main__':serve(19476)

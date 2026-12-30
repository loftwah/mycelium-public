"""Check a local Launch Kit download without extracting or uploading files."""
import argparse,hashlib,io,json,pathlib,tempfile,zipfile
from PIL import Image

EXPECTED={"favicon-16.png":16,"favicon-32.png":32,"favicon-48.png":48,"apple-touch-icon.png":180,"icon-192.png":192,"icon-512.png":512,"maskable-192.png":192,"maskable-512.png":512,"social-1200x630.png":1200}
def inspect(path):
    if not path.is_file() or path.stat().st_size>32*1024**2: raise ValueError("Choose a local ZIP no larger than 32 MiB.")
    with zipfile.ZipFile(path) as items:
        names=items.namelist()
        if len(names)>32 or len(set(names))!=len(names) or sum(f.file_size for f in items.infolist())>32*1024**2: raise ValueError("Check package size, count or duplicate entries.")
        absent=sorted((set(EXPECTED)|{'launch-kit.json'})-set(names))
        if absent:return {'ok':False,'missing':absent}
        if items.getinfo("launch-kit.json").file_size>65536:raise ValueError("Oversized manifest")
        meta=json.loads(items.read("launch-kit.json"))
        if meta['format']!='app-composer.launch-kit' or meta['version']!=1:raise ValueError("Unrecognised Launch Kit manifest.")
        assets={a['name']:a for a in meta['assets']}
        if len(assets)!=len(meta['assets']):raise ValueError('Repeated asset in manifest.')
        measured={}
        for name,w in EXPECTED.items():
            h=630 if name.startswith('social-') else w
            data=items.read(name)
            entry=assets[name]
            if (entry['width'],entry['height'])!=(w,h) or hashlib.sha256(data).hexdigest()!=entry['sha256']:raise ValueError('Manifest mismatch for '+name)
            with Image.open(io.BytesIO(data),formats=['PNG']) as img:
                if img.size!=(w,h) or img.is_animated:raise ValueError('Wrong image dimensions or animation in '+name)
                img.load()
                if img.getexif() or img.text:raise ValueError('Inspect metadata in '+name)
                measured[name]=img.size
        return {'ok':True,'dimensions':measured}
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file',type=pathlib.Path)
    parser.add_argument('--test-missing',action='store_true',help='Verify that a temporary fixture missing icon-512.png is refused.')
    opts=parser.parse_args()
    try:
        result=inspect(opts.file)
        if opts.test_missing and result['ok']:
            with tempfile.TemporaryDirectory() as d:
                path=pathlib.Path(d)/'missing.zip'
                with zipfile.ZipFile(opts.file) as src,zipfile.ZipFile(path,'w') as out:
                    for item in list(EXPECTED)+['launch-kit.json']:
                        if item!='icon-512.png':out.writestr(item,src.read(item))
                result['negative']=inspect(path)
                if result['negative']!={'ok':False,'missing':['icon-512.png']}:raise ValueError('Missed invalid package')
    except (ValueError,KeyError,IndexError,TypeError,RuntimeError,RecursionError,zipfile.BadZipFile,Image.DecompressionBombError,OSError,EOFError) as e:
        result={'ok':False,'reason':'Check archive and its generated PNGs. '+type(e).__name__}
    print(json.dumps(result))
    raise SystemExit(0 if result['ok'] else 1)

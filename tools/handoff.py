"""Compare Asset Smith input metadata and a locally selected PNG with a Launch Kit source digest."""
import hashlib, json, sys
from pathlib import Path
from PIL import Image
from io import BytesIO

def check(metadata, artwork, kit):
    if not isinstance(kit,dict) or kit.get('format')!='app-composer.launch-kit' or kit.get('version')!=1:
        raise ValueError('Select Launch Kit v1 settings.')
    if not isinstance(metadata,dict) or metadata.get('format')!='PNG' or metadata.get('size_bytes')!=len(artwork):
        raise ValueError('Select the original PNG described by Asset Smith.')
    stamp=hashlib.sha256(artwork).hexdigest()
    if not isinstance(kit.get('source'),dict) or kit['source'].get('sha256')!=stamp:
        raise ValueError('The artwork bytes differ from the Launch Kit source.')
    with Image.open(BytesIO(artwork), formats=['PNG']) as im:
        if im.size!=(metadata.get('width'),metadata.get('height')) or im.width*im.height>16_000_000 or im.is_animated:
            raise ValueError('Check the source dimensions or animation.')
        im.load()
        return dict(sha256=stamp,width=im.width,height=im.height,format=im.format,size_bytes=len(artwork))

def read(name,limit):
    with Path(name).open('rb') as f:
        b=f.read(limit+1)
        if len(b)>limit:raise ValueError('Input exceeds the size limit.')
        return b

if __name__=='__main__':
    if len(sys.argv)!=4:sys.exit('python3 handoff.py original-info.json artwork.png kit.json')
    try:
        print(json.dumps(check(json.loads(read(sys.argv[1],65536)),read(sys.argv[2],10*1024*1024),json.loads(read(sys.argv[3],65536)))))
    except (ValueError,OSError,Image.DecompressionBombError):
        sys.exit('Check the PNG, Asset Smith dimensions, byte size and Launch Kit source digest. No files were changed.')

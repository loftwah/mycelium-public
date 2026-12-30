"""Inspect the actual browser downloads without using the application parser."""
import hashlib, json, struct, sys, zipfile
from pathlib import Path
for root in map(Path,sys.argv[1:]):
    seed=json.loads((root/'profile-snapshot.json').read_bytes())
    assert seed['format']=='linkarooie.profile-snapshot'
    assert set(seed['text'])=={'name','handle','description','alt'}
    assert seed['text']['name']=='Poster Club'
    assert seed['profile']['revision']==hashlib.sha256((json.dumps(seed['text'],indent=2,ensure_ascii=False)+'\n').encode()).hexdigest()
    for mode in ['typography','portrait','editorial','music','artwork']:
        png=(root/(mode+'.png')).read_bytes()
        assert png.startswith(b'\x89PNG\r\n\x1a\n') and struct.unpack('>II',png[16:24])==(1200,630)
        h=hashlib.sha256(png).hexdigest()
        name='profile-'+h+'.png'
        with zipfile.ZipFile(root/(mode+'.zip')) as archive:
            assert sorted(archive.namelist())==sorted([name,'profile-card.json','share-card.json'])
            assert archive.read(name)==png
            recipe=json.loads(archive.read('profile-card.json'))
            receipt=json.loads(archive.read('share-card.json'))
            assert recipe['preset']==receipt['preset']=={'id':mode,'version':1}
            assert recipe['profile']==receipt['profile']==seed['profile']
            assert recipe['text']==seed['text']
            assert receipt['format']=='linkarooie.share-card'
            assert receipt['image']['sha256']==h and receipt['image']['path']=='/brand/generated/'+name
            assert receipt['image']['alt']==seed['text']['alt']
            assert set(recipe['assets'])==({'banner','portrait'} if mode!='typography' else set())
            assert all(v['included'] is False for v in recipe['assets'].values())
    print('PASS',root,'five PNGs, exact ZIPs, profile revision, recipes, receipts, no source files')

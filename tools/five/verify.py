"""Recover the five private clients without a live session."""
import hashlib,json,os,shutil,subprocess,sys,zipfile
from pathlib import Path
os.umask(0o077)
here=Path(__file__).resolve().parent
if not os.environ.get('APP_COMPOSER'):
    raise ValueError('Set APP_COMPOSER to the Maestro checkout in tools/five/README.md before recovery')
archive,out=map(lambda x:Path(x).resolve(),sys.argv[1:])
expected=json.loads((here/'expected.json').read_bytes())
if hashlib.sha256(archive.read_bytes()).hexdigest()!=expected['archive']:
    raise ValueError('Private asset archive mismatch')
out.mkdir()
src=out/'input'
shutil.copytree(here/'input/projects',src/'projects')
with zipfile.ZipFile(archive) as z:
    for member in z.infolist():
        path=Path(member.filename)
        if path.is_absolute() or '..' in path.parts or not (member.filename=='list.json' or path.parts[0] in expected['packages'] and path.parts[1]=='bundle'):
            raise ValueError('Unexpected asset')
        dest=src/path if member.filename=='list.json' else src/'projects'/path
        dest.parent.mkdir(exist_ok=True,parents=True)
        with dest.open('xb') as target:
            target.write(z.read(member))
def node(cwd,*args):
    extra={'MAESTRO_INVITATIONS':str(Path(os.environ['APP_COMPOSER']).resolve())} if args[-1]=='paired' and args[0]=='build.mjs' else {}
    subprocess.run(['node',*args],cwd=cwd,env={**extra,'PATH':os.environ['PATH'],'HOME':str(out),'ORIGINALS':str(src),'WRANGLER_SEND_METRICS':'false'},check=True)
node(here/'spin','spin-build.cjs',src/'projects/spin/bundle')
node(here/'share','build.cjs')
for name,pins in expected['packages'].items():
    node(here,'rebuild.mjs',name,src/'projects'/name,out/name,here/'legacy',here.parents[1]/'spin-draw')
    for mode,digest in pins.items():
        data=json.loads((out/name/mode/'receipt.json').read_bytes())
        if data['digest']!=digest:
            raise ValueError(f'{name} {mode} root mismatch')
    print('Verified both packages for',name,flush=True)

# Keep the original offline-only packages reproducible as well as the member edition.
node(here/'authority','test.mjs')
node(here/'authority','build.mjs',src/'projects/spin',out/'member')
pins=json.loads((here/'authority/pins.json').read_bytes())
for mode,expected_root in pins.items():
    receipt=json.loads((out/'member'/mode/'receipt.json').read_bytes())
    if receipt['releaseDigest']!=expected_root or receipt['capabilities']!=[]:
        raise ValueError(f'Member edition mismatch for {mode}')
    print('Verified Spin member edition',mode,expected_root,flush=True)

node(here/'live','test.mjs',here/'share/src/lib/share-catalogue-asset.ts',src/'list.json',src/'projects/share/bundle')
node(here/'live','build.mjs',src,out/'library')
pins=json.loads((here/'live/pins.json').read_bytes())
for mode,expected_root in pins.items():
    receipt=json.loads((out/'library'/mode/'receipt.json').read_bytes())
    if receipt['releaseDigest']!=expected_root or receipt['capabilities']!=[]:
        raise ValueError(f'Share library mismatch for {mode}')
    print('Verified Share library',mode,expected_root,flush=True)

node(here/'keeps','test.mjs')
node(here/'wheels','member-test.mjs')
node(here/'boards','test.mjs',src)
node(here/'boards','build.mjs',src,out/'boards')
pins=json.loads((here/'boards/pins.json').read_bytes())
for app,previous in [('spin','member'),('share','library')]:
    for mode in ['legacy','modern']:
        receipt=json.loads((out/'boards'/app/mode/'receipt.json').read_bytes())
        baseline=json.loads((out/previous/mode/'receipt.json').read_bytes())
        if app=='spin':
            baseline['api'].update({'readBeats':'read','writeBeats':'write','keptDraws':'read','bookmarkDraw':'write','myWheels':'read','openWheel':'read','storeWheel':'write','removeWheel':'write','getRecovery':'read','saveRecovery':'write','clearRecovery':'write'})
            baseline['backend']=json.loads((here/'keeps/backend.json').read_bytes())[mode]
            dist=out/'boards'/app/mode/'dist'
            ref=json.loads((dist/'release.json').read_bytes())['artifact']['artifactRef']
            methods=json.loads((dist/'artifacts'/ref.split(':')[1]).read_bytes())['declaration']['api']['methods']
            if {name for name,method in methods.items() if not method.get('hidden')}!={'receipt'}:
                raise ValueError('Only receipt may be advertised to agents')
        for key in ('appId','deps','api','capabilities','backend','bridge'):
            if receipt[key]!=baseline[key]:
                raise ValueError(f'{app} {mode} changed {key}')
        if receipt['releaseDigest']!=pins[app][mode]:
            raise ValueError(f'Board edition mismatch for {app} {mode}')
        print('Verified board edition',app,mode,receipt['releaseDigest'],flush=True)

studio=here/'profiles'
node(studio,'db-tests/test.mjs')
node(studio,'db-tests/compare.mjs')
node(studio,'db-tests/images.mjs')
node(studio,'db-tests/large.mjs')
node(studio,'db-tests/sdk.mjs',here/'legacy',here.parents[1]/'spin-draw')
node(studio,'build.mjs',src,out/'collection')
pins=json.loads((studio/'pins.json').read_bytes())
for mode in ['legacy','modern']:
    receipt=json.loads((out/'collection'/mode/'receipt.json').read_bytes())
    if receipt['releaseDigest']!=pins[mode] or receipt['capabilities']!=[]:
        raise ValueError(f'Linkarooie edition mismatch for {mode}')
    print('Verified Linkarooie member collection',mode,receipt['releaseDigest'],flush=True)

forms=here/'forms'
subprocess.run([sys.executable,forms/'build.py',src,out/'paperwork-fonts'],check=True)
for mode,expected_digest in json.loads((forms/'pins.json').read_bytes()).items():
    result=json.loads((out/'paperwork-fonts'/mode/'receipt.json').read_bytes())
    original=json.loads((out/'paperwork'/mode/'receipt.json').read_bytes())
    if result['digest']!=expected_digest or any(result[k]!=original[k] for k in ['appId','bridge','declaration','assets']):
        raise ValueError(f'Paperwork {mode} font package mismatch')
    print('Verified Paperwork font package',mode,result['digest'],flush=True)

drawings=here/'drawings'
node(drawings,'test.mjs')
node(drawings,'build.mjs',src,out/'drawings')
for mode,digest in json.loads((drawings/'pins.json').read_bytes()).items():
    receipt=json.loads((out/'drawings'/mode/'receipt.json').read_bytes())
    if receipt['appId']!=json.loads((src/'projects/ldraw/package.json').read_bytes())['fungi']['appId'] or receipt['releaseDigest']!=digest or receipt['capabilities']!=[]:
        raise ValueError(f'LDraw draft edition mismatch for {mode}')
    if receipt['api']!={'openDrawing':'read','saveDrawing':'write','clearDrawing':'write'}:
        raise ValueError(f'LDraw methods changed for {mode}')
    print('Verified LDraw member drafts',mode,digest,flush=True)

reviews=here/'reviews'
node(here/'boards','build.mjs',src,out/'reviews','reviews')
node(reviews,'test.mjs',out/'reviews/share/backend')
for mode,digest in json.loads((reviews/'pins.json').read_bytes()).items():
    result=json.loads((out/'reviews/share'/mode/'receipt.json').read_bytes())
    base=json.loads((out/'boards/share'/mode/'receipt.json').read_bytes())
    if result['releaseDigest']!=digest or any(result[k]!=base[k] for k in ('appId','deps','capabilities','bridge')):
        raise ValueError(f'Share reviews mismatch for {mode}')
    if result['api']!={**base['api'],'loadReviews':'read','addReviews':'write','removeReview':'write'}:
        raise ValueError(f'Share methods changed for {mode}')
    print('Verified Share named lists',mode,digest,flush=True)

node(here/'boards','build.mjs',src,out/'sheets','sheets')
node(here/'catalogue','test.mjs',out/'sheets/share/backend')
node(here/'sheets','reaction-test.mjs',out/'sheets/share/backend')
node(here/'sheets','curation-test.mjs',out/'sheets/share/backend')
for mode,digest in json.loads((here/'sheets/pins.json').read_bytes()).items():
    result=json.loads((out/'sheets/share'/mode/'receipt.json').read_bytes())
    base=json.loads((out/'reviews/share'/mode/'receipt.json').read_bytes())
    base['bridge']=json.loads((here/'sheets/bridge.json').read_bytes())[mode]
    dist=out/'sheets/share'/mode/'dist'
    ref=json.loads((dist/'release.json').read_bytes())['artifact']['artifactRef']
    declaration=json.loads((dist/'artifacts'/ref.split(':')[1]).read_bytes())['declaration']
    if declaration.get('storage')!=[{'key':'archive-view','scopes':['member'],'maxBytes':4096}]:
        raise ValueError('Share must declare only one member view key')
    # The campaign panel ships one verified original per campaign in addition to the previews.
    originals=json.loads((here/'campaigns/images.json').read_bytes())
    if len(originals)!=6:
        raise ValueError('Expected six original campaign images')
    for method in ('readDetailPart','installDetailPart','readReactions','saveReaction','readCuration','saveCuration'):
        if not declaration['api']['methods'][method].get('hidden'):
            raise ValueError('Private artwork reactions must stay hidden')
    base['api'].update(readDetailPart='read',installDetailPart='write',readCuration='read',saveCuration='write',readReactions='read',saveReaction='write',archiveImages='read',archivePart='read',installArchivePart='write')
    base['backend']=json.loads((here/'catalogue/backend.json').read_bytes())[mode]
    base['assets']+=len(originals)+1  # Separate, revision-checked workshop preview
    if result['releaseDigest']!=digest or set(result)!=set(base) or any(
            result[k]!=base[k] for k in base if k not in ('releaseId','releaseDigest','sourceRevision')):
        raise ValueError(f'Share archive sheet mismatch for {mode}')
    print('Verified Share contact sheets',mode,digest,flush=True)

# Build the two App releases that use the host's cross-App navigation contract.
# Keep the existing file-only releases reproducible without new grants.
node(here/'boards','build.mjs',src,out/'paired','paired')
node(here/'catalogue','test.mjs',out/'paired/share/backend','paired')
routes=json.loads((here/'boards/paired/pins.json').read_bytes())
for app,baseline in [('spin','boards'),('share','sheets')]:
    for mode in ['legacy','modern']:
        directory=out/'paired'/app/mode
        receipt=json.loads((directory/'receipt.json').read_bytes())
        base=json.loads((out/baseline/app/mode/'receipt.json').read_bytes())
        dist=directory/'dist'
        ref=json.loads((dist/'release.json').read_bytes())['artifact']['artifactRef']
        declaration=json.loads((dist/'artifacts'/ref.split(':')[1]).read_bytes())['declaration']
        if app=='spin':
            # 180 new originals and one index containing 135 original thumbnails.
            base['assets']+=180+1-135
            expected_calls=[{'appId':'app_0a20b0e02de92b5c7f78b','methods':['boardPreview']}]
            if receipt['backend']!=base['backend']:
                raise ValueError('Paired Spin backend changed')
        else:
            expected_calls=[]
            base['api']['boardPreview']='read'
            if not declaration['api']['methods']['boardPreview'].get('hidden'):
                raise ValueError('Thumbnail method must stay hidden')
        if receipt['capabilities']!=(['apps.call','apps.open'] if app=='spin' else ['apps.open']) or declaration.get('calls',[])!=expected_calls:
            raise ValueError('Unexpected App permissions')
        if receipt['releaseDigest']!=routes[app][mode] or any(receipt[k]!=base[k] for k in ['appId','deps','assets','api']):
            raise ValueError(f'Paired build changed for {app} {mode}')
        print('Verified paired App',app,mode,receipt['releaseDigest'],flush=True)

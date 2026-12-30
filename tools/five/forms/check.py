from pypdf import PdfReader
from pathlib import Path as P
import json,sys
folder=P(sys.argv[1])
expected=json.loads((folder/'expected-fields-example.json').read_text())
src=PdfReader(folder/'paperwork-lab-interactive-mixed.pdf')
if not __debug__ or len(sys.argv)<3: raise ValueError("Use normal Python with the fixture directory and saved PDF paths")
for name in sys.argv[2:]:
 doc=PdfReader(name)
 assert len(doc.pages)==len(src.pages)
 fields=doc.get_fields()
 assert fields.keys()==src.get_fields().keys()
 for k,v in expected.items():
  x=fields[k].get('/V')
  if isinstance(x,list) and len(x)==1:x=x[0]
  assert str(x).replace('\r\n','\n').replace('\r','\n')==v,(k,x,v)
 assert fields['immutable_id']['/Ff']&1
 widgets=[a.get_object() for page in doc.pages for a in page.get('/Annots',[]) if a.get_object().get('/Subtype')=='/Widget']
 assert all('/N' in w.get('/AP',{}) for w in widgets)
 print('PASS',name,len(doc.pages),'pages',len(expected),'values, locked field and',len(widgets),'native widget appearances')

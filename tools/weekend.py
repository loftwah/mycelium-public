"""Isolated weekend fixture. No network, shell calls, third-party modules or uploaded code."""
import json,sqlite3,statistics,tempfile,platform,resource,time,hashlib,math
from collections import Counter
from pathlib import Path as P
from time import perf_counter as clock

def digest(b):
 return hashlib.sha256(b).hexdigest()

def summary(items):
 return {p:round(sorted(items)[math.ceil(len(items)*q)-1],5) for p,q in [('p50',.5),('p95',.95),('max',1)]}

def reason(i,parent):
 if i%53==0:return 'missing metadata'
 if i%47==0:return 'invalid package'
 if i%43==0:return 'incompatible'
 if i%41==0:return 'permission expansion'
 if i%37==0:return 'build failure'
 if i%31==0:return 'suspended'
 if i%29==0:return 'untrusted support URL'
 if parent and parent>1000:return 'missing credit'
 if i%17==0:return 'withdrawn'
 if i%23==0:return 'no icon description'
 return 'listed'

def walk(parents,i):
 seen=set()
 while i is not None:
  if i in seen:return 'cycle'
  if i not in parents:return 'broken'
  seen.add(i)
  i=parents[i]
 return 'ok'

def insert(c,i,v,title,parent):
 b=json.dumps({'title':title,'id':i,'version':v},ensure_ascii=False).encode()
 return c.execute('insert or ignore into releases values(?,?,?,?,?,?)',(i,v,digest(b),b,parent,1 if parent else None)).rowcount

def size(c):
 return c.execute('pragma page_size').fetchone()[0]*c.execute('pragma page_count').fetchone()[0]

def run(d):
 assert __debug__
 path=d/'weekend.db'
 c=sqlite3.connect(path)
 c.executescript('''
 pragma journal_mode=wal;
 create table apps(id integer primary key, title text, creator integer, tag text, lang text, icon integer, state text, version integer, support text, permission text, cost_units integer, rights text);
 create table releases(app integer, version integer, digest text unique, payload blob, parent integer, originVersion integer, primary key(app,version));
 create table reviews(app, before, after, reviewer, arrived, finished);
 create table installations(app primary key, version, payload, digest);
 create table chunks(app, part, content, primary key(app,part));
 ''')
 m={'utc':time.strftime('%FT%TZ',time.gmtime()),'machine':[platform.system(),platform.release(),platform.machine(),platform.python_version(),sqlite3.sqlite_version],'empty_bytes':size(c)}
 labels=['Draw','Dessin','Dibujo','絵','رسم','Desenho']
 langs=['en','fr','es','ja','ar','pt']
 tags=['music','games','writing','studio','education']
 parents={}
 start=clock()
 for i in range(1,1001):
  parent=9999 if i%19==0 else (i-1 if i%3==0 else None)
  parents[i]=parent
  title=labels[i%6]+' '+str(i%13)
  state=reason(i,parent)
  if i%53==0:title=None
  c.execute('insert into apps values(?,?,?,?,?,?,?,?,?,?,?,?)',(i,title,i%71,tags[i%5],langs[i%6],i%9,state,1,'http://bad.invalid' if i%29==0 else 'https://help.example.invalid/'+str(i),'files' if i%41==0 else 'none',10 if i%41==0 else 0,'synthetic'))
  assert insert(c,i,1,title,parent)
 c.commit()
 m.update(seed_ms=round((clock()-start)*1000,3),seed_bytes=size(c),initial=dict(c.execute('select state,count(*) from apps group by 1')),credit_graph=dict(Counter(walk(parents,i) for i in parents)))
 assert walk({1:2,2:1},1)=='cycle'
 # Reject all descendants with unresolved ancestry even when direct IDs resolve.
 for i in parents:
  if walk(parents,i)!='ok':c.execute("update apps set state='broken lineage' where id=? and state='listed'",(i,))
 # Two-part interrupted transfer. Reopen SQLite, resume twice, promote once.
 c.execute('insert into chunks values(1,0,?)',(b'Draw ',))
 c.commit();c.close()
 start=clock();c=sqlite3.connect(path)
 for _ in range(2):
  c.execute('insert or ignore into chunks values(1,1,?)',(b'1',))
  title=b''.join(x[0] for x in c.execute('select content from chunks where app=1 order by part')).decode()
  assert title=='Draw 1'
  insert(c,1,2,title,None)
  c.execute('update apps set version=2,title=? where id=1',(title,))
  c.commit()
 assert c.execute('select count(*) from releases where app=1').fetchone()[0]==2
 m['resume_ms']=round(1000*(clock()-start),4)
 # Service times in seconds are inputs, not observations. Two reviewers covering 8 hours each.
 starts=[0,0];waits=[];start=clock();appeals=0
 for i,state in c.execute("select id,state from apps where state in ('permission expansion','suspended','no icon description','untrusted support URL','broken lineage','missing credit') order by id").fetchall():
  arrived=i*8
  worker=starts.index(min(starts))
  waits.append(max(starts[worker]-arrived,0))
  outcome='hold'
  if state=='suspended' and i%2==0:
   appeals+=1
   if walk(parents,i)=='ok' and all(i%k for k in (17,23,29)):
    outcome='listed'
    c.execute("update apps set state='listed' where id=?",(i,))
  starts[worker]=max(arrived,starts[worker])+(480 if state=='suspended' and i%2==0 else 180)
  c.execute('insert into reviews values(?,?,?,?,?,?)',(i,state,outcome,worker,arrived,starts[worker]))
 c.commit()
 m.update(queue_db_items_per_second=round(len(waits)/(clock()-start)),reviews=len(waits),appeals=appeals,appeals_granted=c.execute("select count(*) from reviews where after='listed'").fetchone()[0],queue_wait_s=summary(waits),shift_overrun_s=[max(0,t-28800) for t in starts])
 query="select id from apps where state='listed' and title=? and tag=? order by id"
 gold=c.execute("select id,title,tag,creator from apps where state='listed' order by id").fetchall()
 for mode in ('baseline','indexed'):
  if mode=='indexed':
   start=clock()
   c.execute("create index search on apps(title,tag,id) where state='listed'")
   c.commit()
   m.update(index_ms=round((clock()-start)*1000,4),indexed_bytes=size(c))
  lat=[];exact=[];broad=[]
  for id,title,tag,author in gold:
   start=clock()
   results=[row[0] for row in c.execute(query,(title,tag))]
   lat.append(1000*(clock()-start))
   assert results==[i for i,t,g,a in gold if t==title and tag==g]
   exact.append(results[0]==id)
   broad.append(next(i for i,t,g,a in gold if t==title)==id)
   assert c.execute(query.replace('order by','and creator=? order by'),(title,tag,author)).fetchall()==[(id,)]
  m[mode]={'plan':c.execute('explain query plan '+query,('Draw 1','music')).fetchone()[-1],'latency_ms':summary(lat),'queries':len(lat),'title_hit1':round(statistics.mean(broad),4),'title_tag_hit1':round(statistics.mean(exact),4),'title_tag_author_hit1':1}
 # Hold a read snapshot. Concurrent writer updates 100 rows while the old reader paginates.
 c.execute('begin')
 expected=c.execute("select id,version from apps where state='listed' order by id").fetchall()
 w=sqlite3.connect(path)
 seen=[];total=0
 while True:
  page=c.execute("select id,version from apps where state='listed' and id>? order by id limit 25",(seen[-1][0] if seen else 0,)).fetchall()
  if not page:break
  seen.extend(page)
  with w:
   for i,v in expected[-100:][total:total+5]:
    title='Revised '+str(i)
    assert insert(w,i,v+1,title,parents[i])
    assert w.execute('update apps set title=?,version=? where id=? and version=?',(title,v+1,i,v)).rowcount==1
    assert w.execute('update apps set version=? where id=? and version=?',(v+2,i,v)).rowcount==0
    total+=1
 assert total==100 and seen==expected and len(set(seen))==len(seen)
 c.commit()
 assert c.execute('select id,version from apps where version>1 and id<>1 order by id').fetchall()==[(i,v+1) for i,v in expected[-100:]]
 w.close()
 m.update(page_size=25,pages=math.ceil(len(seen)/25),eligible=len(seen),updates=total,stale_writes_rejected=total,after_edits_bytes=size(c))
 # Install while listed, fail one in 47, then withdraw a parent before the next browse.
 failed=[]
 for i,v in seen:
  if i%47==1 and i!=2:failed.append(i);continue
  c.execute("insert into installations select app,r.version,payload,digest from releases r join apps a on a.id=r.app and a.version=r.version where a.state='listed' and a.id=?",(i,))
 c.execute("update apps set state='withdrawn' where id=2")
 c.commit()
 installed=c.execute('select payload,digest from installations where app=2').fetchone()
 assert digest(installed[0])==installed[1] and json.loads(installed[0])['id']==2
 assert not c.execute("select title from apps where state='listed' and id=2").fetchall()
 # Project only visible titles. Keep immutable parent IDs even if parent is hidden.
 rows=c.execute("""select id,title,creator,tag,lang,icon,a.version,parent,originVersion
 from apps a join releases r on a.id=r.app and a.version=r.version where a.state='listed' order by id""").fetchall()
 assert (3,2,1) in [(r[0],r[-2],r[-1]) for r in rows] and len(rows)==len(seen)-1
 assert all(walk(parents,r[0])=='ok' and (not r[-2] or c.execute('select 1 from releases where app=? and version=?',r[-2:]).fetchone()) for r in rows)
 m.update(install_failures=len(failed),support_tickets=len(failed),escalations=len([i for i in failed if i%2]),prior_package_open=True,final_counts=dict(c.execute('select state,count(*) from apps group by 1')),final_bytes=size(c),cost_inputs={'permission_holds_units':c.execute("select sum(cost_units) from apps where state='permission expansion'").fetchone()[0],'payload_2MiB_per_release_MiB':c.execute("select count(*)*2 from releases").fetchone()[0],'assumed_60s_build_runner_minutes':c.execute('select count(*) from releases').fetchone()[0]})
 start=clock()
 c.execute('begin');c.execute("update apps set state='withdrawn'");c.rollback()
 assert c.execute("select count(*) from apps where state='listed'").fetchone()==(len(rows),)
 m['rollback_ms']=round((clock()-start)*1000,4)
 backup=sqlite3.connect(d/'backup.db')
 c.backup(backup);c.close()
 start=clock()
 dest=sqlite3.connect(d/'restored.db');backup.backup(dest)
 assert dest.execute('pragma integrity_check').fetchone()==('ok',)
 assert list(dest.iterdump())==list(backup.iterdump())
 m['restore_verify_ms']=round((clock()-start)*1000,3)
 dest.close();backup.close()
 m['process_peak_rss_bytes']=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss*(1 if platform.system()=='Darwin' else 1024)
 return m,rows
if __name__=='__main__':
 with tempfile.TemporaryDirectory() as d:
  m,rows=run(P(d))
  P('weekend.json').write_text(json.dumps(m,indent=2))
  P('visible.json').write_text(json.dumps(rows))
  print(json.dumps(m,indent=2))

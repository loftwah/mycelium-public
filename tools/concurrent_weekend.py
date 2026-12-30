"""Local simulation. Run with Python 3.9+ alongside weekend.py."""
import concurrent.futures as futures
import json
from pathlib import Path
import sqlite3
import tempfile
from threading import Barrier
from time import perf_counter
from unicodedata import normalize
from weekend import run, digest, insert, size, summary

def folded(text):
    return normalize('NFKC', text).casefold()

def play(directory):
    if not __debug__:
        raise RuntimeError('Enable assertions for this exercise')
    baseline, rows = run(directory)
    path = directory / 'weekend.db'
    db = sqlite3.connect(path)
    target = rows[:100]
    barrier = Barrier(8, timeout=30)
    batch=Barrier(4,timeout=30)
    def actor(slot):
        c = sqlite3.connect(path, timeout=12)
        reader = slot < 4
        if reader:
            c.execute('begin')
            assert c.execute("select count(*) from apps where state='listed'").fetchone()[0]==len(rows)
        barrier.wait()
        t0 = perf_counter()
        n = 0
        if reader:
            # Stagger page sizes to exercise several boundaries on one snapshot.
            seen = []
            while True:
                page = c.execute("""select id,version from apps where state='listed'
                  and id>? order by id limit ?""",(seen[-1][0] if seen else 0,7+slot)).fetchall()
                if not page: break
                seen.extend(page)
                n+=1
            assert seen==[(r[0],r[6]) for r in rows]
        else:
            start = 25 * (slot - 4)
            for offset,(ident,title,_,_,_,_,version,parent,_) in enumerate(target[start:] + target[:start]):
                if offset%25==0: batch.wait()
                with c:
                    won = c.execute("""update apps set version=version+1 where
                    id=? and version=? and state='listed'""",(ident,version)).rowcount
                    if won:
                        assert insert(c,ident,version+1,title,parent)==1
                        n+=1
        duration = round((perf_counter()-t0)*1000,3)
        # All four readers must still see the old version even after writers commit.
        barrier.wait()
        if reader:
            first = target[0]
            assert c.execute('select version from apps where id=?',(first[0],)).fetchone()==(first[6],)
            c.commit()
            assert c.execute('select version from apps where id=?',(first[0],)).fetchone()==(first[6]+1,)
        c.close()
        return [n,duration]
    with futures.ThreadPoolExecutor(8) as workers:
        results=list(workers.map(actor, range(8)))
    assert [row[0] for row in results[4:]]==[25]*4
    assert db.execute('select count(*) from releases').fetchone()[0]==1201
    failed=db.execute("""select id from apps left join installations on id=app
                           where state='listed' and app is null""").fetchall()
    assert len(failed)==baseline['install_failures']
    # Corrupt one payload. Validate before committing. Retry twice with pinned bytes.
    recovered=refused=0
    t0=perf_counter()
    for (ident,) in failed:
        v,payload,h=db.execute("""select r.version,payload,digest from releases r join apps a
              on r.app=a.id and r.version=a.version where a.id=? and a.state='listed'""",(ident,)).fetchone()
        for b in [payload+b'!',payload,payload]:
            if digest(b)!=h:
                refused+=1
                continue
            with db:
                recovered+=db.execute("""insert or ignore into installations select id,version,?,?
                         from apps where id=? and state='listed' and version=?""",(b,h,ident,v)).rowcount
    recovery_ms=round((perf_counter()-t0)*1000,3)
    assert recovered==refused==len(failed)
    assert db.execute("""select count(*) from installations i join releases r on
        i.app=r.app and i.version=r.version and i.digest=r.digest and i.payload=r.payload""").fetchone()[0]==len(rows)+1
    assert db.execute('select parent,originVersion from releases where app=3 order by version desc limit 1').fetchone()==(2,1)
    db.execute('create table browse(id integer primary key, title text, creator integer, tag text)')
    db.executemany('insert into browse values (?,?,?,?)',[(i,folded(t),a,g) for i,t,a,g,*_ in rows])
    query="""select id from browse where title>=? and title<? and (? is null or creator=?)
              and (? is null or tag=?) order by title,id"""
    searches={}
    corpus={i:(folded(t),a,g) for i,t,a,g,*_ in rows}
    for mode in ['scan','index']:
        if mode=='index':
            db.execute('create index by_title on browse(title,id,creator,tag)')
        outcomes={}
        for label in ('prefix','prefix_creator','prefix_creator_tag'):
            times=[]
            ranks=[]
            for ident,t,a,g,lang,*_ in rows:
                prefix=folded(t.split()[0][:2].upper())
                end=prefix[:-1]+chr(ord(prefix[-1])+1)
                who=a if 'creator' in label else None
                tag=g if 'tag' in label else None
                args=(prefix,end,who,who,tag,tag)
                start=perf_counter()
                hits=[i for i, in db.execute(query,args)]
                times.append((perf_counter()-start)*1000)
                assert ident in hits and 2 not in hits
                assert hits==sorted([i for i,(title,author,kind) in corpus.items() if title.startswith(prefix)
                       and (who is None or author==who) and (tag is None or kind==tag)],key=lambda i:(corpus[i][0],i))
                ranks.append(hits.index(ident)+1)
            outcomes[label]=dict(latency_ms=summary(times),hit1=ranks.count(1),hit5=sum(i<=5 for i in ranks),queries=len(ranks))
        searches[mode]=dict(results=outcomes,plan=db.execute('explain query plan '+query,args).fetchone()[-1],bytes=size(db))
    assert folded('DÉMO')==folded('de\u0301mo') and folded('ＤＲＡＷ')==folded('Draw')
    assert db.execute(query,('zz','z{',None,None,None,None)).fetchall()==[]
    charges=db.execute("""select creator,count(*) from releases join apps on app=id group by creator""").fetchall()
    assert sum(v for k,v in charges)==1201
    db.commit()
    db.close()
    return dict(baseline=baseline,readers_pages_ms=results[:4],writer_wins_ms=results[4:],stale=300,
           restored=recovered,corrupt_rejected=refused,recovery_ms=recovery_ms,searches=searches,
           illustrative_cost=dict(unit='runner minutes at 60 seconds per release, excluding retries',per_creator=dict(charges),
           total=1201,MiB_if_2_per_release=2402))
if __name__=='__main__':
    with tempfile.TemporaryDirectory() as path:
        print(json.dumps(play(Path(path)),indent=2))

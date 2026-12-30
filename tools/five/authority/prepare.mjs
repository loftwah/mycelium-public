import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
const here=import.meta.dirname,dest=resolve(process.argv[2])
mkdirSync(dest)
for(const f of ['methods.ts','index.ts','database.mjs'])copyFileSync(join(here,f),join(dest,f))
for(const f of ['spin-session.ts','spin-protocol.mjs','spin-history.mjs'])copyFileSync(join(here,'../spin/upstream/src/lib',f),join(dest,f))
const sql=['0045_spin_sessions.sql','0046_spin_open_rounds.sql'].map(f=>readFileSync(join(here,f),'utf8')).join('\n')
const statements=sql.replace(/CREATE (TABLE|INDEX|TRIGGER) /g,'CREATE $1 IF NOT EXISTS ').replace('expires_at INTEGER NOT NULL','expires_at INTEGER NOT NULL, slots INTEGER NOT NULL DEFAULT 0, result_hash TEXT, result_until INTEGER').trim().split(/;\s*(?=CREATE)/)
statements.push('CREATE UNIQUE INDEX IF NOT EXISTS receipt_index ON composer_spin_sessions(result_hash) WHERE result_hash IS NOT NULL')
writeFileSync(join(dest,'schema.mjs'),'export const schema='+JSON.stringify(statements,null,2)+'\n')

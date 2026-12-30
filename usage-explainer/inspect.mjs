import {readFileSync,statSync} from 'node:fs'
import {compare,demo} from './src/backend/compare.mjs'
const files=process.argv.slice(2)
try{
 if(files.length!==0&&files.length!==2)throw Error('Use node inspect.mjs earlier.txt later.txt or no arguments for the example.')
 const text=files.length?files.map(f=>{const info=statSync(f);if(!info.isFile()||info.size>8192)throw Error('Use a text file up to 8 KiB.');return readFileSync(f,'utf8')}):demo
 console.log(JSON.stringify(compare(...text),null,2))
}catch(e){console.error(e.code?'Could not read the input file.':e.message);process.exitCode=1}

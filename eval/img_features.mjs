import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');import {readFileSync,writeFileSync,readdirSync} from 'fs';import {createServer} from 'http';import {join,extname} from 'path';
const root=new URL('..',import.meta.url).pathname,M={'.js':'text/javascript','.html':'text/html','.jpg':'image/jpeg'};
const srv=createServer((q,r)=>{try{const b=readFileSync(join(root,decodeURIComponent(q.url.split('?')[0])));r.writeHead(200,{'Content-Type':M[extname(q.url)]||'text/plain'});r.end(b)}catch{r.writeHead(404);r.end()}}).listen(8765);
const b=await chromium.launch(),p=await b.newPage();await p.goto('http://localhost:8765/eval/imgs/labels.json');
const files=readdirSync(join(root,'eval/imgs')).filter(f=>f.endsWith('.jpg'));
const out=await p.evaluate(async fs=>{const {features}=await import('/quality.js'),o={};for(const f of fs)o[f]=features(await createImageBitmap(await (await fetch('/eval/imgs/'+f)).blob()));return o},files);
writeFileSync(join(root,'eval/imgs/features.json'),JSON.stringify(out));console.log(Object.keys(out).length,'images scored');await b.close();srv.close();

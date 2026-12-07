import {build} from 'vite';
import {readFile, writeFile, mkdir, cp, readdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve(import.meta.dirname,'..');
const output=resolve(root,'../../docs');
process.chdir(root);
await build();
const base='/porovnu_app/';
await mkdir(join(output,'personal'),{recursive:true});
const html=await readFile(join(output,'index.html'),'utf8');
await writeFile(join(output,'personal/index.html'),html.replace(/^[\t ]*<!-- public-share:start -->[\s\S]*?<!-- public-share:end -->\r?\n/m,'').replace('href="'+base+'manifest.webmanifest"','href="'+base+'personal/manifest.webmanifest"').replace('Поровну — расходы вашей компании','Поровну — моя компания'));
await cp(resolve(root,'../bill/dist'),join(output,'bill'),{recursive:true});
const billFile=join(output,'bill/index.html');
await writeFile(billFile,(await readFile(billFile,'utf8')).replaceAll('https://porovnu-trips.konica.chatgpt.site',base));
for(const personal of [false,true]){
  const start=base+(personal?'personal/':'');
  const manifest={id:start,name:personal?'Поровну — моя компания':'Поровну',short_name:personal?'Моя компания':'Поровну',lang:'ru',start_url:start,scope:start,display:'standalone',background_color:'#f2f5ee',theme_color:'#285c45',icons:[192,512].map(size=>({src:base+`icon-${size}.png`,sizes:`${size}x${size}`,type:'image/png',purpose:'any maskable'}))};
  await writeFile(join(output,personal?'personal/manifest.webmanifest':'manifest.webmanifest'),JSON.stringify(manifest,null,2)+'\n');
}
await writeFile(join(output,'.nojekyll'),'');
async function files(dir,prefix=''){
  const result=[];
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const name=prefix+entry.name;
    if(entry.isDirectory())result.push(...await files(join(dir,entry.name),name+'/'));
    else if(name!=='.nojekyll'&&name!=='sw.js'&&name!=='share-cover.jpg')result.push(name);
  }
  return result.sort();
}
const entries=await files(output);
const digest=createHash('sha256');
for(const name of entries)digest.update(await readFile(join(output,name)));
const cacheName='porovnu-pages-'+digest.digest('hex').slice(0,16);
const paths=[base,base+'personal/',base+'bill/',...entries.map(name=>base+name)];
const worker=`const CACHE=${JSON.stringify(cacheName)};
const BASE=${JSON.stringify(base)};
const FILES=${JSON.stringify(paths)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('porovnu-pages-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE))return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request).then(response=>{if(!response.ok)throw new Error('offline');return response;}).catch(async()=>{
      const path=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
      return await caches.match(path)||await caches.match(BASE+'index.html')||Response.error();
    }));
  }else if(FILES.includes(url.pathname)){
    event.respondWith(caches.match(url.pathname).then(cached=>cached||fetch(event.request)));
  }
});
`;
await writeFile(join(output,'sw.js'),worker);
console.log('GitHub Pages ready:',output);

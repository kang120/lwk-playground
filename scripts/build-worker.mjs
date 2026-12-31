import { copyFile, readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { extname } from 'node:path';
const root = 'dist/client';
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.gif':'image/gif' };
async function files(directory) {
  const result=[];
  for (const entry of await readdir(directory,{withFileTypes:true})) {
    const path=`${directory}/${entry.name}`;
    if(entry.isDirectory()) result.push(...await files(path)); else result.push(path);
  }
  return result;
}
const assets={};
for (const path of await files(root)) assets[path.slice(root.length)]={type:types[extname(path)]||'application/octet-stream',data:(await readFile(path)).toString('base64')};
const source=(await readFile('server/worker.js','utf8')).replace(/^\uFEFF/,'').replace('/* ICELAND_ASSETS */ {}',JSON.stringify(assets));
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',source);
await copyFile('server/auth.js', 'dist/server/auth.js');
await writeFile('dist/.openai/hosting.json',await readFile('.openai/hosting.json'));
await writeFile('dist/server/wrangler.json',JSON.stringify({name:'iceland-map',main:'index.js',compatibility_date:'2026-11-19',d1_databases:[{binding:'DB',database_name:'iceland-map',database_id:'00000000-0000-4000-8000-000000000000'}]},null,2));
console.log(`Worker built with ${Object.keys(assets).length} app assets.`);

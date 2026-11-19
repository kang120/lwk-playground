import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
import { localDatabase } from '../server/local-db.mjs';
const env={DB:localDatabase(),OWNTRACKS_SERVICE_TOKEN:'test-built-artifact-only'};
const request=path=>new Request('https://iceland.test'+path,{headers:{'oai-authenticated-user-id':'built-artifact-test'}});
try {
 const response=await worker.fetch(request('/'),env);
 assert.equal(response.status,200);
 const html=await response.text();
 assert.match(html,/Iceland/);
 const assets=[...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(match=>match[1]);
 for(const path of assets){if(!path.startsWith('/'))continue;const asset=await worker.fetch(request(path),env);assert.equal(asset.status,200,`Missing asset ${path}`);assert.ok((await asset.arrayBuffer()).byteLength>0);}
 const bundled=await readdir('dist/client/assets');
 const mapWorker=bundled.find(name=>name.startsWith('maplibre-gl-worker-') && name.endsWith('.js'));
 assert.ok(mapWorker,'Missing MapLibre worker bundle');
 const workerAsset=await worker.fetch(request('/assets/'+mapWorker),env);
 assert.equal(workerAsset.status,200);
 assert.match(workerAsset.headers.get('content-type'),/javascript/);
 new vm.Script(await workerAsset.text());
 assert.equal((await worker.fetch(new Request('https://iceland.test/assets/'+mapWorker),env)).status,401);
 const sw=await worker.fetch(request('/sw.js'),env);assert.equal(sw.status,200);assert.ok(!(await sw.text()).includes('/api/tracker/config'));
 assert.equal((await worker.fetch(new Request('https://iceland.test/'),env)).status,401);
 const configResponse=await worker.fetch(request('/api/tracker/config'),env);assert.equal(configResponse.status,200);const config=await configResponse.json();
 const manualResponse=await worker.fetch(request('/api/tracker/settings'),env);assert.equal(manualResponse.status,200);assert.equal(manualResponse.headers.get('content-disposition'),null);assert.equal((await manualResponse.json()).password,config.password);
 const ack=await worker.fetch(new Request(config.url,{method:'POST',headers:{Authorization:'Basic '+btoa(config.username+':'+config.password)},body:JSON.stringify({_type:'status'})}),env);
 assert.equal(ack.status,200);assert.deepEqual(await ack.json(),[]);
 assert.equal((await (await worker.fetch(request('/api/tracker/status'),env)).json()).count,0);
 console.log('Built Worker verified: app assets, MapLibre worker delivery, private access, configuration download, and tracker acknowledgement. No GPS records were created.');
}finally{env.DB.close();}

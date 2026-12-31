import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
import { itineraryImages, itineraryDayImages } from '../src/itinerary-images.js';
import { localDatabase } from '../server/local-db.mjs';
import { isPrivateAsset } from '../server/auth.js';
const env={DB:localDatabase(),OWNTRACKS_SERVICE_TOKEN:'test-built-artifact-only',TRACKER_OWNER_ID:'built-artifact-test',GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test'};
const token='a'.repeat(43);
await env.DB.prepare('INSERT INTO google_sessions VALUES (?, ?, ?)').bind(
 createHash('sha256').update(token).digest('base64url'), 'owner@example.test', Math.floor(Date.now()/1000)+60,
).run();
const request=path=>new Request('https://iceland.test'+path,{headers:{'oai-authenticated-user-id':'built-artifact-test',Cookie:'__Host-lwk-session='+token}});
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
 const sw=await worker.fetch(request('/sw.js'),env);
 assert.equal(sw.status,200);
 const swScript=await sw.text();
 const trip=bundled.filter(name=>name.startsWith('TripPage-'));
 const finance=bundled.filter(name=>name.startsWith('Finance-'));
 assert.ok(trip.some(name=>name.endsWith('.js')),'Missing Trip bundle');
 assert.ok(finance.some(name=>name.endsWith('.js')),'Missing private Finance bundle');
 for (const name of [...trip,...finance,mapWorker]) {
  assert.ok(!swScript.includes(name));
  const path='/assets/'+name;
  assert.equal((await worker.fetch(new Request('https://iceland.test'+path),env)).status,401);
  const signedInAsset = await worker.fetch(request(path),env);
  assert.equal(signedInAsset.status, 200);
  assert.match(signedInAsset.headers.get('cache-control'),/no-store/);
 }
 const financeJs = await readFile('dist/client/assets/' + finance.find(name => name.endsWith('.js')), 'utf8');
 assert.match(financeJs, /China Skating Cost -SGD1312/);
 for (const name of bundled.filter(name => name.endsWith('.js') && !isPrivateAsset('/assets/' + name))) {
  const source = await readFile('dist/client/assets/' + name, 'utf8');
  assert.doesNotMatch(source, /China Skating Cost -SGD1312|117929\.8757|Nov \+ Dec 2026|Savings \+ Investment \+ CPF/, 'Finance data in public bundle ' + name);
 }
 assert.ok(!swScript.includes('/assets/itinerary/'));
 for(const scene of new Map([...Object.values(itineraryImages),...Object.values(itineraryDayImages)].map(scene=>[scene.src,scene])).values()) {
  const image=await worker.fetch(request(scene.src),env);
  assert.equal(image.status,200,'Missing itinerary image '+scene.src);
  assert.match(image.headers.get('content-type'),/^image\/(jpeg|png|webp|avif|gif)/,'Wrong itinerary image MIME');
  assert.ok((await image.arrayBuffer()).byteLength>0);
  assert.equal((await worker.fetch(new Request('https://iceland.test'+scene.src),env)).status,401);
 }
 assert.equal((await worker.fetch(new Request('https://iceland.test/'),env)).status,200);
 const configResponse=await worker.fetch(request('/api/tracker/config'),env);assert.equal(configResponse.status,200);const config=await configResponse.json();
 const manualResponse=await worker.fetch(request('/api/tracker/settings'),env);assert.equal(manualResponse.status,200);assert.equal(manualResponse.headers.get('content-disposition'),null);assert.equal((await manualResponse.json()).password,config.password);
 const ack=await worker.fetch(new Request(config.url,{method:'POST',headers:{Authorization:'Basic '+btoa(config.username+':'+config.password)},body:JSON.stringify({_type:'status'})}),env);
 assert.equal(ack.status,200);assert.deepEqual(await ack.json(),[]);
 assert.equal((await (await worker.fetch(request('/api/tracker/status'),env)).json()).count,0);
 console.log('Built Worker verified: app assets, MapLibre worker delivery, private access, configuration download, and tracker acknowledgement. No GPS records were created.');
}finally{env.DB.close();}

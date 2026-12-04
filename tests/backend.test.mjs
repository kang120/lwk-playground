import test from 'node:test';
import assert from 'node:assert/strict';
import { localDatabase } from '../server/local-db.mjs';
import worker, { ownTracksConfig, trackerPassword } from '../server/worker.js';
import { trackerSessions } from '../src/tracker.js';

const publicDevice='99DEF30C-4EFE-4A46-8123-1CE805739070';
const origin='https://iceland.test';
function fixture(t) {
  const env={DB:localDatabase(),OWNTRACKS_SERVICE_TOKEN:'test-only-service-secret-not-a-real-token',TRACKER_OWNER_ID:'test-owner'};
  t.after(()=>env.DB.close());
  return env;
}
const point=(tst,lat=64.1,lon=-21.8)=>({_type:'location',lat,lon,tst,acc:8,tid:'IS'});
async function publish(env,payload,headers={}) {
  const password=await trackerPassword(env.OWNTRACKS_SERVICE_TOKEN);
  return worker.fetch(new Request(origin+'/api/owntracks',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Basic '+btoa('iceland:'+password),'X-Limit-D':publicDevice,...headers},body:typeof payload==='string'?payload:JSON.stringify(payload)}),env);
}
const read=(env,path,headers={'oai-authenticated-user-id':'test-owner'})=>worker.fetch(new Request(origin+path,{headers}),env);
const now=Math.floor(Date.now()/1000)-60;

test('public routes and status exclude other devices and tracker credentials stay private',async t=>{
  const env=fixture(t);
  assert.equal((await publish(env,point(now),{'X-Limit-D':'other-device'})).status,200);
  assert.equal((await publish(env,point(now+1))).status,200);
  const page=await (await read(env,'/api/tracker/points?device=other-device',{})).json();
  assert.deepEqual(page.points.map(p=>p.timestamp),[new Date((now+1)*1000).toISOString()]);
  assert.equal((await (await read(env,'/api/tracker/status',{})).json()).count,1);
  for(const path of ['/api/tracker/config','/api/tracker/settings']){
    assert.equal((await read(env,path,{'oai-authenticated-user-id':'other-user'})).status,401);
    assert.equal((await read(env,path,{})).status,401);
    assert.equal((await read(env,path,{'OAI-Sites-Authorization':'Bearer test-only'})).status,401);
  }
  const response=await worker.fetch(new Request(origin+'/api/owntracks',{method:'POST',body:JSON.stringify(point(now))}),env);
  assert.equal(response.status,401);
});
test('iPhone configuration is private, compatible with OwnTracks, and starts in manual mode',async t=>{
  const env=fixture(t);
  const response=await read(env,'/api/tracker/config');
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.match(response.headers.get('content-disposition'),/attachment/);
  const config=await response.json();
  assert.equal(config.mode,3);assert.equal(config.monitoring,0);
  assert.equal(config.url,origin+'/api/owntracks');
  assert.equal(config.deviceId,'iphone');assert.equal(config.cmd,false);
  assert.equal(config.password,await trackerPassword(env.OWNTRACKS_SERVICE_TOKEN));
  assert.ok(config.httpHeaders.startsWith('OAI-Sites-Authorization: Bearer '));
  assert.notEqual(await trackerPassword('other-test-secret'),config.password);
});
test('manual settings stay private and work without configuration imports',async t=>{
  const env=fixture(t);
  const response=await read(env,'/api/tracker/settings');
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.equal(response.headers.get('content-disposition'),null);
  const settings=await response.json();
  assert.equal(settings.url,origin+'/api/owntracks');
  assert.equal(settings.username,'iceland');
  assert.equal(settings.password,await trackerPassword(env.OWNTRACKS_SERVICE_TOKEN));
  assert.equal(settings.auth,true);
  assert.equal(settings.httpHeaders,'OAI-Sites-Authorization: Bearer '+env.OWNTRACKS_SERVICE_TOKEN);
  assert.equal(settings.remoteConfiguration,false);
  const acknowledgement=await publish(env,{_type:'status'},AuthorizationHeader(settings.password));
  assert.equal(acknowledgement.status,200);
});
test('authenticated uploads persist after the request, deduplicate retries, and keep original GPS timestamps',async t=>{
  const env=fixture(t),payload=point(now);
  assert.equal((await publish(env,payload)).status,200);
  assert.equal((await publish(env,payload)).status,200);
  const page=await (await read(env,'/api/tracker/points')).json();
  assert.equal(page.points.length,1);assert.equal(page.points[0].timestamp,new Date(now*1000).toISOString());
  assert.equal(page.points[0].lat,64.1);assert.equal(page.points[0].lng,-21.8);
  assert.equal((await (await read(env,'/api/tracker/status')).json()).count,1);
  assert.equal((await (await read(env,'/api/tracker/points?after='+page.next)).json()).points.length,0);
});
test('invalid locations and malformed batches cannot partially change storage',async t=>{
  const env=fixture(t);
  for(const payload of [{...point(now),lat:91},{...point(now),lon:'-21'},{...point(now),tst:now*1000},{...point(now),acc:-2},{...point(now),acc:'149000'},JSON.stringify(point(now)).replace('"acc":8','"acc":1e999'),'{bad json',[point(now),{...point(now+1),lat:Infinity}]]){
    assert.equal((await publish(env,payload)).status,400);
  }
  assert.equal((await (await read(env,'/api/tracker/status')).json()).count,0);
  assert.equal((await publish(env,point(now),AuthorizationHeader('wrong'))).status,401);
});
function AuthorizationHeader(password){return {Authorization:'Basic '+btoa('iceland:'+password)};}

test('coarse iPhone fixes are acknowledged and preserved without blocking later precise fixes or drawing false paths',async t=>{
  const env=fixture(t), device=publicDevice;
  const headers={'X-Limit-D':device};
  const coarse={...point(now-10,64.2),acc:149000,created_at:now-5,m:2,motionactivities:['stationary']};
  assert.equal((await publish(env,point(now-20,64.1),headers)).status,200);
  const response=await publish(env,coarse,headers);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),[]);
  assert.equal((await publish(env,coarse,headers)).status,200);
  assert.equal((await publish(env,point(now,64.3),headers)).status,200);
  const page=await (await read(env,'/api/tracker/points')).json();
  assert.equal(page.points.length,3);
  assert.equal(page.points[1].accuracy,149000);assert.equal(page.points[1].device,'iPhone 14 Pro Max');
  assert.deepEqual(trackerSessions(page.points).map(session=>session.points.map(point=>point.lat)),[[64.1],[64.3]]);
  assert.equal((await publish(env,[{...point(now+1),acc:500000},{...point(now+2),acc:149000.5}],headers)).status,200);
});
test('empty and status messages are acknowledged without storing sensitive metadata',async t=>{
  const env=fixture(t);
  assert.equal((await publish(env,'')).status,200);
  assert.equal((await publish(env,{_type:'status',password:'never-store-this'})).status,200);
  assert.equal((await publish(env,{_type:'encrypted',data:'opaque'})).status,400);
  assert.equal((await (await read(env,'/api/tracker/status')).json()).count,0);
});
test('a failed durable write is not acknowledged to OwnTracks',async()=>{
  const env={OWNTRACKS_SERVICE_TOKEN:'test-secret',DB:{prepare(){return{bind(){return {}}}},batch(){throw new Error('database unavailable')}}};
  const response=await publish(env,point(now));
  assert.equal(response.status,503);
  assert.ok(!(await response.text()).includes('test-secret'));
});
test('queued offline points received late still reach the map in recorded time order',async t=>{
  const env=fixture(t);
  await publish(env,point(now,64.3));
  const first=await (await read(env,'/api/tracker/points')).json();
  await publish(env,point(now-120,64.1));
  const next=await (await read(env,'/api/tracker/points?after='+first.next)).json();
  assert.equal(next.points.length,1);
  const routes=trackerSessions([...first.points,...next.points]);
  assert.equal(routes.length,1);assert.deepEqual(routes[0].points.map(p=>p.lat),[64.1,64.3]);
});
test('route pagination does not drop records beyond one page',async t=>{
  const env=fixture(t);
  const statement='INSERT INTO tracker_points(id,device,observed_at,latitude,longitude,accuracy,received_at) VALUES (?,?,?,?,?,?,?)';
  await env.DB.batch(Array.from({length:2005},(_,i)=>env.DB.prepare(statement).bind('point-'+i,publicDevice,now-i,64,-21,5,now)));
  const page1=await (await read(env,'/api/tracker/points')).json();
  const page2=await (await read(env,'/api/tracker/points?after='+page1.next)).json();
  assert.equal(page1.points.length,2000);assert.equal(page1.hasMore,true);
  assert.equal(page2.points.length,5);assert.equal(page2.hasMore,false);
  assert.equal(new Set([...page1.points,...page2.points].map(p=>p.id)).size,2005);
  assert.equal((await read(env,'/api/tracker/points?after=nan')).status,400);
});
test('route segments break across devices, midnight, bad fixes, and long GPS gaps',()=>{
  const p=(id,device,time,accuracy=5)=>({id,sequence:Number(id),device,lat:64,lng:-21,timestamp:time,accuracy});
  const points=[p('1','a','2026-07-01T12:00:00Z'),p('2','a','2026-07-01T12:01:00Z'),p('3','a','2026-07-01T12:02:00Z',300),p('4','a','2026-07-01T12:03:00Z'),p('5','a','2026-07-01T14:00:00Z'),p('6','b','2026-07-01T14:01:00Z'),p('7','a','2026-07-02T01:00:00Z')];
  const sessions=trackerSessions(points);
  assert.equal(sessions.length,5);
  assert.deepEqual(sessions[0].points.map(p=>p.id),['1','2']);
  assert.ok(sessions.every(s=>!s.points.some(p=>p.accuracy>100)));
});

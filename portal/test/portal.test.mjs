import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker,{available,projectInfo,verifiedInvoice,verifiedCharge} from '../worker.mjs';
import {makeZip} from '../zip.mjs';
import {script} from '../ui.mjs';
const CLIENT='https://clients.easternlightphoto.com',ADMIN='https://admin.easternlightphoto.com';
const ADDR='example-client@example.com',OTHER='other@example.com',OWNER='studio@example.com';
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
function fixture(){
 const db=new DatabaseSync(':memory:');for(const m of ['0001_portal.sql','0002_admin_pin.sql','0003_gallery_management.sql','0004_preparation_and_proofing.sql','0005_discount_codes.sql','0006_access_override.sql','0007_gallery_link_cleanup.sql','0008_delivery_audit.sql'])db.exec(readFileSync(new URL('../migrations/'+m,import.meta.url),'utf8'));const bucket=new Map();
 const env={DB:{async batch(stmts){db.exec('BEGIN');try{const results=[];for(const st of stmts)results.push(await st.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}},prepare(q){return {bind(...args){const st=db.prepare(q);return {async first(){return st.get(...args)||null},async all(){return {results:st.all(...args)}},async run(){return {meta:{changes:st.run(...args).changes}}}}}}}},GALLERIES:{async get(k){const blob=bucket.get(k);return blob?{size:blob.size,body:blob.stream()}:null},async put(k,b){bucket.set(k,b)},async delete(k){for(const key of Array.isArray(k)?k:[k])bucket.delete(key)},async list({prefix}){const keys=[...bucket.keys()].filter(k=>k.startsWith(prefix));return {objects:keys.slice(0,1000).map(key=>({key})),truncated:keys.length>1000}}},AUTH_LIMIT:{async limit(){return {success:true}}},PORTAL_AUTH_SECRET:'x'.repeat(64),PORTAL_ADMIN_EMAIL:OWNER,PORTAL_TEST_EMAIL:ADDR,PORTAL_TEST_MODE:'yes',RESEND_API_KEY:'mock',PORTAL_DELIVERY_ENABLED:'no'};
 const gid=crypto.randomUUID(),other=crypto.randomUUID(),pid=crypto.randomUUID(),now=Date.now(),file=new Blob([new Uint8Array([255,216,255,217])],{type:'image/jpeg'});
 db.prepare('INSERT INTO galleries(id,client_email,client_name,title,test,state,created_at,released_at,expires_at,verified_at) VALUES(?,?,?,?,1,?,?,?,?,?)').run(gid,ADDR,'Client','TEST gallery','released',now,now,now+86400000,now);
 db.prepare('INSERT INTO galleries(id,client_email,client_name,title,test,state,created_at,released_at,expires_at,verified_at) VALUES(?,?,?,?,1,?,?,?,?,?)').run(other,OTHER,'Other','TEST other','released',now,now,now+86400000,now);
 db.prepare('INSERT INTO photos(id,gallery_id,filename,original_key,web_key,original_size,web_size,original_crc,web_crc,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(pid,gid,'sample.jpg','original','web',4,4,0x10f02a67,0x10f02a67,now);bucket.set('original',file);bucket.set('web',file);
 async function session(addr,role){const secret=crypto.randomUUID().replaceAll('-','').repeat(2);db.prepare('INSERT INTO sessions(digest,email,role,expires_at) VALUES(?,?,?,?)').run(await digest(secret),addr,role,Date.now()+86400000);return '__Host-lipc_session='+secret}
 return {db,bucket,env,gid,other,pid,session};
}
async function req(f,host,path,cookie,method='GET',data,origin=host){return worker.fetch(new Request(host+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method!=='GET'?{Origin:origin,'Content-Type':'application/json'}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})}),f.env)}
test('private / host / setup guards and JS syntax',async()=>{const f=fixture();assert.doesNotThrow(()=>new Function(script));assert.equal((await req(f,'https://example.net','/')).status,404);assert.equal((await req(f,CLIENT,'/api/galleries')).status,401);assert.equal((await req(f,CLIENT,'/api/session')).status,200);delete f.env.PORTAL_AUTH_SECRET;assert.equal((await req(f,CLIENT,'/api/session')).status,503);f.db.close()});
test('cross-client and cross-role access rejected; paid gallery downloads',async()=>{const f=fixture(),client=await f.session(ADDR,'client'),admin=await f.session(OWNER,'admin'),url='/api/galleries/'+f.gid+'/photos/'+f.pid+'/web';
 assert.equal((await req(f,CLIENT,url,client)).status,200);
 assert.equal((await req(f,CLIENT,url,await f.session(OTHER,'client'))).status,404);
 assert.equal((await req(f,ADMIN,'/api/galleries',client)).status,401);
 assert.equal((await req(f,CLIENT,'/api/galleries',admin)).status,401);
 assert.equal((await req(f,CLIENT,'/api/galleries/'+f.other,client)).status,404);
 const z=await req(f,CLIENT,'/api/galleries/'+f.gid+'/download/original/1',client);assert.equal(z.status,200);const ab=await z.arrayBuffer();assert.equal(new DataView(ab).getUint32(0,true),0x04034b50);
 assert.equal((await req(f,CLIENT,'/api/galleries/'+f.gid+'/photos/'+f.pid+'/favorite',client,'POST',{favorite:true},'https://evil.example')).status,403);
 const fav=await req(f,CLIENT,'/api/galleries/'+f.gid+'/photos/'+f.pid+'/favorite',client,'POST',{favorite:true});assert.equal(fav.status,200);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM favorites').get().n,1);
 f.db.prepare('UPDATE galleries SET state=? WHERE id=?').run('ready',f.gid);assert.equal((await req(f,CLIENT,url,client)).status,403);
 f.db.prepare('UPDATE galleries SET state=?,expires_at=? WHERE id=?').run('released',Date.now()-1,f.gid);assert.equal((await req(f,CLIENT,url,client)).status,403);f.db.close()});
test('OTP delivered only to eligible email, challenge single use, session scoped',async()=>{const f=fixture();let sent=[];const prior=globalThis.fetch;globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');sent.push(JSON.parse(opts.body));return Response.json({id:'mock-delivery'})};
 try{
 const bad=await (await req(f,CLIENT,'/api/sign-in',null,'POST',{email:'stranger@example.com'})).json();assert.ok(bad.challenge);assert.equal(sent.length,0);
 const {challenge}=await(await req(f,CLIENT,'/api/sign-in',null,'POST',{email:ADDR})).json();assert.equal(sent[0].to[0],ADDR);const code=sent[0].text.match(/Your sign-in code: (\d{6})/)[1];
 assert.equal((await req(f,ADMIN,'/api/verify',null,'POST',{challenge,code})).status,400);
 const ok=await req(f,CLIENT,'/api/verify',null,'POST',{challenge,code});assert.equal(ok.status,200);assert.match(ok.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Strict/);
 assert.equal((await req(f,CLIENT,'/api/verify',null,'POST',{challenge,code})).status,400);
 const active=ok.headers.get('Set-Cookie').split(';')[0];assert.equal((await req(f,CLIENT,'/api/galleries',active)).status,200);
 assert.equal((await req(f,ADMIN,'/api/galleries',active)).status,401);
 await req(f,CLIENT,'/api/sign-out',active,'POST',{});assert.equal((await req(f,CLIENT,'/api/galleries',active)).status,401);
 }finally{globalThis.fetch=prior;f.db.close()}});
test('test delivery is isolated, emails only test address and releases once',async()=>{const f=fixture(),owner=await f.session(OWNER,'admin');let sent=[];const prev=globalThis.fetch;globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');sent.push(JSON.parse(opts.body));return new Response(JSON.stringify({id:'test-email-ack'}),{status:200})};
 try{let r=await req(f,ADMIN,'/api/galleries',owner,'POST',{test:true});assert.equal(r.status,201);const {id}=await r.json();assert.equal(f.db.prepare('SELECT project_id FROM galleries WHERE id=?').get(id).project_id,null);
 assert.equal((await req(f,ADMIN,'/api/galleries/'+id+'/ready',owner,'POST',{})).status,400);
 f.db.prepare('UPDATE galleries SET state=?,notified_at=NULL,expires_at=NULL,released_at=NULL,verified_at=NULL WHERE id=?').run('draft',f.gid);
 r=await req(f,ADMIN,'/api/galleries/'+f.gid+'/ready',owner,'POST',{});assert.equal(r.status,200);assert.equal(sent.length,1);assert.equal(sent[0].to[0],ADDR);assert.match(sent[0].subject,/^TEST/);assert.match(sent[0].text,/Your reusable client access code: [A-F0-9-]{19}/);const accessCode=sent[0].text.match(/Your reusable client access code: ([A-F0-9-]{19})/)[1];assert.ok(sent[0].html.includes('YOUR PRIVATE ACCESS CODE'));assert.ok(sent[0].html.indexOf(accessCode)<sent[0].html.indexOf('Open your gallery'));assert.ok(sent[0].html.includes('No email address required.'));assert.ok(!sent[0].html.includes('Enter your booking email:'));assert.ok(!sent[0].text.includes('Enter your booking email:'));assert.ok(sent[0].html.includes('Save this email. Your code is reusable'));assert.ok(!sent[0].subject.includes(accessCode));assert.ok(!sent[0].html.includes('accessCode='));
 await req(f,ADMIN,'/api/galleries/'+f.gid+'/recheck',owner,'POST',{});assert.equal(sent.length,1);
 }finally{globalThis.fetch=prev;f.db.close()}});
test('Stripe verification requires exact signed, paid, matched, unrefunded invoice and charge',()=>{const id=crypto.randomUUID(),p={'Client email':{email:ADDR},'Contract status':{select:{name:'Signed'}},'Booking status':{select:{name:'Confirmed'}},'Payment status':{select:{name:'Paid in full'}},'Final project price':{number:200},'Total received':{number:200},'Invoice base received':{number:50},'Balance invoiced':{number:150},'Contract document ID':{rich_text:[{plain_text:'document-abc'}]},'Digital-only delivery confirmed':{checkbox:true},'Gallery ready':{checkbox:true},'Booking UID':{rich_text:[{plain_text:'booking-abc'}]},'Stripe invoice ID':{rich_text:[{plain_text:'in_abc'}]}};
 const info=projectInfo({id,parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:p}),g={project_id:id,client_email:ADDR};
 const inv={livemode:true,id:'in_abc',customer_email:ADDR,currency:'usd',status:'paid',amount_paid:15000,total:15000,amount_remaining:0,amount_paid_out_of_band:0,pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,metadata:{workflow:'lipc_balance_v1',notion_page_id:id,booking_uid:'booking-abc',balance_cents:'15000',base_cents:'5000',final_cents:'20000'}};
 assert.ok(verifiedInvoice(g,info,inv));for(const mod of [{livemode:false},{customer_email:OTHER},{amount_paid:14999},{status:'open'},{amount_paid_out_of_band:15000},{post_payment_credit_notes_amount:1}])assert.equal(verifiedInvoice(g,info,{...inv,...mod}),false);
 assert.equal(verifiedInvoice({...g,client_email:OTHER},info,inv),false);
 assert.equal(verifiedInvoice(g,{...info,contract:'Not sent'},inv),false);
 const pi={livemode:true,status:'succeeded',currency:'usd',amount_received:15000,latest_charge:{livemode:true,paid:true,status:'succeeded',captured:true,amount:15000,amount_refunded:0,refunded:false,disputed:false}};
 assert.ok(verifiedCharge(inv,pi));assert.equal(verifiedCharge(inv,{...pi,latest_charge:{...pi.latest_charge,amount_refunded:1}}),false);assert.equal(verifiedCharge(inv,{...pi,latest_charge:{...pi.latest_charge,disputed:true}}),false);
});
test('gallery available only before expiry and with recent verification',()=>{const now=Date.now(),g={state:'released',expires_at:now+1000,verified_at:now};assert.ok(available(g,now));assert.equal(available({...g,verified_at:now-3600001},now),false);assert.equal(available({...g,state:'revoked'},now),false)});

test('Notion project query diagnostics are scoped to the authenticated administrator',async()=>{const f=fixture(),admin=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),previous=globalThis.fetch;
 try{
  assert.equal((await req(f,ADMIN,'/api/projects',admin)).status,503);
  f.env.NOTION_TOKEN=' mock-token ';
  for(const status of [400,401,403,404,429,500]){
   globalThis.fetch=async(url,opts)=>{assert.match(url,/data_sources\/426985ec-6c41-81a6-906a-000b5934bc6c\/query$/);assert.equal(opts.headers.Authorization,'Bearer mock-token');return new Response('sensitive provider details',{status});};
   assert.equal((await req(f,ADMIN,'/api/projects')).status,401);
   assert.equal((await req(f,ADMIN,'/api/projects',client)).status,401);
   const r=await req(f,ADMIN,'/api/projects',admin);assert.equal(r.status,502);const {error}=await r.json();assert.match(error,new RegExp('HTTP '+status));assert.doesNotMatch(error,/sensitive provider details|mock-token/);
  }
  const id=crypto.randomUUID(),row={id,parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:{Project:{title:[{plain_text:'Portrait session'}]},'Client name':{rich_text:[{plain_text:'Client'}]},'Client email':{email:ADDR},'Booking status':{select:{name:'Confirmed'}}}};
  globalThis.fetch=async()=>new Response(JSON.stringify({results:[row]}),{status:200});
  const ok=await req(f,ADMIN,'/api/projects',admin);assert.equal(ok.status,200);const {projects}=await ok.json();assert.equal(projects[0].id,id);assert.equal(projects[0].properties,undefined);
 }finally{globalThis.fetch=previous;f.db.close()}});


test('admin project dropdown renders real selectable options from Notion results',async()=>{
 class DOMNode{
  constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.attrs={};this.events={}}
  setAttribute(k,v){this.attrs[k]=v}
  addEventListener(k,v){this.events[k]=v}
  append(...nodes){this.children.push(...nodes.map(n=>n instanceof DOMNode?n:new DOMNode('#text',String(n))))}
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  find(pred){return pred(this)?this:this.children.map(c=>c.find(pred)).find(Boolean)}
 }
 const main=new DOMNode('main'),logout=new DOMNode('button'),doc={body:{dataset:{role:'admin'}},getElementById:id=>id==='main'?main:logout,createElement:tag=>new DOMNode(tag),createTextNode:text=>new DOMNode('#text',text)};
 const records=[{id:'project-one',title:'Portraits',client_name:'Client One'},{id:'project-two',title:'Event',client_name:'Client Two'}];
 const apiFetch=async path=>new Response(JSON.stringify(path==='/api/projects'?{projects:records}:{galleries:[]}),{status:200});
 const source=script.slice(0,script.lastIndexOf('\n(async()=>'))+'\nreturn adminHome;';
 const adminHome=new Function('document','Node','history','window','fetch',source)(doc,DOMNode,{replaceState(){}},{scrollTo(){}},apiFetch);
 await adminHome();const load=main.find(n=>n.tag==='button'&&n.children.some(c=>c.textContent==='Load Notion projects'));
 assert.ok(load);await load.events.click();
 const select=main.find(n=>n.attrs.id==='project');
 assert.deepEqual(select.children.map(n=>[n.tag,n.attrs.value,n.children[0]?.textContent]),[['option','','Select a confirmed Notion project'],['option','project-one','Portraits — Client One'],['option','project-two','Event — Client Two']]);
});
test('real project ready sync writes only gallery fields, leaves release blocked and never sends payment or email',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),previous=globalThis.fetch;
 const project=crypto.randomUUID(),row={id:project,parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:{Project:{title:[{plain_text:'Synthetic booking'}]},'Client name':{rich_text:[{plain_text:'QA Client'}]},'Client email':{email:ADDR},'Booking status':{select:{name:'Confirmed'}},'Payment status':{select:{name:'Not requested'}},'Contract status':{select:{name:'Not sent'}},'Gallery ready':{checkbox:false},Gallery:{url:null}}};
 let patches=[];f.env.NOTION_TOKEN='mock-token';
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.notion.com/v1/pages/'+project);if(opts.method==='PATCH'){const patch=JSON.parse(opts.body);patches.push(patch);Object.assign(row.properties,patch.properties)}return new Response(JSON.stringify(row),{status:200})};
 try{
  const create=await req(f,ADMIN,'/api/galleries',owner,'POST',{project_id:project});assert.equal(create.status,201);const {id}=await create.json();
  const draft=f.db.prepare('SELECT * FROM galleries WHERE id=?').get(id);assert.equal(draft.project_id,project);assert.equal(draft.test,0);
  const file=new File([new Uint8Array([255,216,255,217])],'synthetic.jpg',{type:'image/jpeg'}),form=new FormData();form.set('original',file);form.set('web',file);form.set('original_crc','0');form.set('web_crc','0');
  const uploaded=await worker.fetch(new Request(ADMIN+'/api/galleries/'+id+'/upload',{method:'POST',headers:{Cookie:owner,Origin:ADMIN,'Content-Length':'500'},body:form}),f.env);assert.equal(uploaded.status,201);const photo=(await uploaded.json()).id;
  const ready=await req(f,ADMIN,'/api/galleries/'+id+'/ready',owner,'POST',{});assert.equal(ready.status,200);
  assert.deepEqual(patches[0],{properties:{'Gallery ready':{checkbox:true},'Digital-only delivery confirmed':{checkbox:true},Gallery:{url:CLIENT+'/?gallery='+id}}});assert.match(patches[1].properties['Gallery automation note'].rich_text[0].text.content,/Awaiting verified payment/);
  const g=f.db.prepare('SELECT * FROM galleries WHERE id=?').get(id);assert.equal(g.state,'ready');assert.equal(g.notified_at,null);assert.equal(g.verified_at,null);assert.ok(g.synced_at);
  assert.equal((await req(f,CLIENT,'/api/galleries/'+id+'/photos/'+photo+'/web',client)).status,403);
  await req(f,ADMIN,'/api/galleries/'+id+'/recheck',owner,'POST',{});assert.equal(patches.length,2);
  await req(f,ADMIN,'/api/galleries/'+id+'/revoke',owner,'POST',{});assert.equal(f.db.prepare('SELECT state FROM galleries WHERE id=?').get(id).state,'revoked');
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('admin permanent PIN: fresh email proof, trusted browser, throttling, scoped cookies and recovery',async()=>{
 const f=fixture(),previous=globalThis.fetch,attempts=[],samplePin='012345',changedPin='654321';
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');attempts.push(JSON.parse(opts.body));return new Response('{}',{status:200})};
 const cookieFrom=(r,name)=>r.headers.getSetCookie().find(x=>x.startsWith(name+'='))?.split(';')[0];
 const signIn=async(trust=false)=>{const {challenge}=await(await req(f,ADMIN,'/api/sign-in',null,'POST',{email:OWNER})).json();const code=attempts.at(-1).text.match(/Your sign-in code: (\d{6})/)[1];return req(f,ADMIN,'/api/verify',null,'POST',{challenge,code,trust})};
 const pinLogin=(pin,device,host=ADMIN,addr=OWNER)=>req(f,host,'/api/admin-pin/login',device,'POST',{email:addr,pin});
 try{
  const legacy=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client');
  assert.equal((await req(f,ADMIN,'/api/admin-pin/setup',legacy,'POST',{pin:samplePin,confirm_pin:samplePin})).status,403);
  assert.equal((await req(f,ADMIN,'/api/admin-pin/setup',null,'POST',{pin:samplePin,confirm_pin:samplePin})).status,401);
  assert.equal((await req(f,CLIENT,'/api/admin-pin/setup',client,'POST',{pin:samplePin,confirm_pin:samplePin})).status,404);
  assert.equal((await pinLogin(samplePin,null)).status,403);
  const otp=await signIn();assert.equal(otp.status,200);assert.equal(otp.headers.getSetCookie().length,1);
  const owner=cookieFrom(otp,'__Host-lipc_session');assert.ok(owner);
  assert.equal((await(await req(f,ADMIN,'/api/session',owner)).json()).pin_setup_allowed,true);
  assert.equal((await req(f,ADMIN,'/api/admin-pin/setup',owner,'POST',{pin:samplePin,confirm_pin:'999999'})).status,400);
  assert.equal((await req(f,ADMIN,'/api/admin-pin/setup',owner,'POST',{pin:samplePin,confirm_pin:samplePin},'https://evil.example')).status,403);
  const setup=await req(f,ADMIN,'/api/admin-pin/setup',owner,'POST',{pin:samplePin,confirm_pin:samplePin});assert.equal(setup.status,200);
  const device=cookieFrom(setup,'__Host-lipc_admin_device');assert.ok(device);assert.match(setup.headers.getSetCookie()[0],/Max-Age=2592000/);
  const stored=f.db.prepare('SELECT * FROM admin_pin').get();assert.equal(stored.digest.length,64);assert.equal(stored.salt.length,64);assert.notEqual(stored.digest,samplePin);
  assert.equal((await req(f,ADMIN,'/api/admin-pin/setup',owner,'POST',{pin:changedPin,confirm_pin:changedPin})).status,403);
  assert.equal((await(await req(f,ADMIN,'/api/session',device)).json()).pin_available,true);
  assert.equal((await(await req(f,ADMIN,'/api/session')).json()).pin_available,false);
  assert.equal((await pinLogin(samplePin,null)).status,403);
  assert.equal((await pinLogin(samplePin,device,CLIENT)).status,401);
  assert.equal((await pinLogin(samplePin,device,ADMIN,OTHER)).status,403);
  const before=attempts.length,ok=await pinLogin(samplePin,device);assert.equal(ok.status,200);assert.equal(attempts.length,before);
  const pinSession=cookieFrom(ok,'__Host-lipc_session');assert.equal((await req(f,ADMIN,'/api/galleries',pinSession)).status,200);
  assert.equal((await req(f,CLIENT,'/api/galleries',pinSession)).status,401);
  assert.equal((await req(f,ADMIN,'/api/admin-pin/setup',pinSession,'POST',{pin:changedPin,confirm_pin:changedPin})).status,403);
  for(let i=0;i<5;i++)assert.equal((await pinLogin('999999',device)).status,400);
  assert.equal((await pinLogin(samplePin,device)).status,429);
  // Recovery stays available after PIN lockout, and the opt-in creates a separate trusted cookie.
  const recovery=await signIn(true);assert.equal(recovery.status,200);assert.equal(recovery.headers.getSetCookie().length,2);
  assert.ok(cookieFrom(recovery,'__Host-lipc_admin_device'));
  const fresh=cookieFrom(recovery,'__Host-lipc_session'),reset=await req(f,ADMIN,'/api/admin-pin/setup',fresh,'POST',{pin:changedPin,confirm_pin:changedPin});
  assert.equal(reset.status,200);const newDevice=cookieFrom(reset,'__Host-lipc_admin_device');
  assert.equal((await pinLogin(changedPin,device)).status,403);assert.equal((await req(f,ADMIN,'/api/galleries',pinSession)).status,401);
  assert.equal((await pinLogin(samplePin,newDevice)).status,400);assert.equal((await pinLogin(changedPin,newDevice)).status,200);
  f.db.prepare('UPDATE trusted_admin_devices SET expires_at=?').run(Date.now()-1);assert.equal((await pinLogin(changedPin,newDevice)).status,403);
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('both portal roles dispatch verification immediately; resend rotates only the successful browser challenge',async()=>{
 const f=fixture(),previous=globalThis.fetch;const sends=[];
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');sends.push({payload:JSON.parse(opts.body),key:opts.headers['Idempotency-Key']});return Response.json({id:'mock-message-'+sends.length})};
 const start=(host,addr,previous_challenge)=>req(f,host,'/api/sign-in',null,'POST',{email:addr,previous_challenge});
 const verify=(host,id,code)=>req(f,host,'/api/verify',null,'POST',{challenge:id,code});
 try{for(const [host,addr] of [[ADMIN,OWNER],[CLIENT,ADDR]]){
  const n=sends.length;const first=await start(host,addr);assert.equal(first.status,200);assert.equal(sends.length,n+1);const a=(await first.json()).challenge;
  const independent=await start(host,addr),b=(await independent.json()).challenge;
  const res=await start(host,addr,a),c=(await res.json()).challenge;assert.notEqual(c,a);assert.equal(sends.length,n+3);
  assert.equal(sends[n].payload.to[0],addr);assert.match(sends[n].key,/^portal-auth-/);assert.equal(sends[n+2].key,'portal-auth-'+c);
  const code=x=>sends[x].payload.text.match(/Your sign-in code: (\d{6})/)[1];
  assert.equal((await verify(host,a,code(n))).status,400);
  assert.equal((await verify(host,b,code(n+1))).status,200);assert.equal((await verify(host,c,code(n+2))).status,200);
 }}finally{globalThis.fetch=previous;f.db.close()}
});

test('verification delivery retries use the same idempotency key; persistent failure and throttling are explicit',async()=>{
 const f=fixture(),previous=globalThis.fetch;let attempts=[],mode='retry';
 globalThis.fetch=async(url,opts)=>{attempts.push({body:opts.body,key:opts.headers['Idempotency-Key']});if(mode==='retry'&&attempts.length===1)return new Response('{}',{status:503});if(mode==='network'&&attempts.length===1)throw Error('test timeout');if(mode==='reject')return new Response('{}',{status:403});if(mode==='always5xx')return new Response('{}',{status:500});return Response.json({id:'mock-message'})};
 try{for(const [host,addr] of [[ADMIN,OWNER],[CLIENT,ADDR]]){
  attempts=[];mode='retry';const result=await req(f,host,'/api/sign-in',null,'POST',{email:addr});assert.equal(result.status,200);const {challenge}=await result.json();
  assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);assert.equal(attempts[0].key,'portal-auth-'+challenge);
  attempts=[];mode='network';assert.equal((await req(f,host,'/api/sign-in',null,'POST',{email:addr})).status,200);assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);
  attempts=[];mode='reject';const fail=await req(f,host,'/api/sign-in',null,'POST',{email:addr,previous_challenge:challenge});assert.equal(fail.status,503);assert.match((await fail.json()).error,/could not send/i);assert.equal(attempts.length,1);
  assert.equal(f.db.prepare('SELECT used FROM challenges WHERE id=?').get(challenge).used,0);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM challenges WHERE id=?').get(attempts[0].key.slice('portal-auth-'.length)).n,0);
  attempts=[];mode='always5xx';assert.equal((await req(f,host,'/api/sign-in',null,'POST',{email:addr})).status,503);assert.equal(attempts.length,2);
  const key=await digest((host===ADMIN?'admin':'client')+'|'+addr),window=Math.floor(Date.now()/3600000);f.db.prepare('UPDATE auth_limits SET count=8 WHERE key=? AND window=?').run(key,window);
  attempts=[];assert.equal((await req(f,host,'/api/sign-in',null,'POST',{email:addr})).status,429);assert.equal(attempts.length,0);
 }
 attempts=[];f.env.AUTH_LIMIT.limit=async()=>({success:false});assert.equal((await req(f,CLIENT,'/api/sign-in',null,'POST',{email:ADDR})).status,429);assert.equal(attempts.length,0);
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('admin archives, filters, restores and extends gallery without losing storage or sending repeat delivery',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),p='/api/galleries/'+f.gid,now=Date.now(),prior=globalThis.fetch;let sends=[];
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');sends.push(JSON.parse(opts.body));return Response.json({id:'delivery-test'})};
 try{
  f.db.prepare('UPDATE galleries SET notified_at=?,expires_at=?,reminder_at=? WHERE id=?').run(now,now+20*86400000,now,f.gid);
  let r=await req(f,ADMIN,'/api/galleries',owner),{galleries,storage}=await r.json();assert.equal(storage.bytes,8);assert.equal(storage.photos,1);assert.equal(storage.archived,0);assert.equal(galleries.find(g=>g.id===f.gid).storage_bytes,8);
  assert.equal((await req(f,CLIENT,p+'/archive',client,'POST',{})).status,404);
  assert.equal((await req(f,ADMIN,p+'/archive',owner,'POST',{},'https://evil.example')).status,403);
  assert.equal((await req(f,ADMIN,p+'/archive',owner,'POST',{})).status,200);
  assert.equal((await req(f,CLIENT,p,client)).status,404);assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,404);
  assert.deepEqual((await(await req(f,CLIENT,'/api/galleries',client)).json()).galleries,[]);
  assert.equal((await req(f,ADMIN,p+'/photos/'+f.pid+'/web',owner)).status,200);
  assert.equal((await req(f,ADMIN,p+'/extend',owner,'POST',{days:30})).status,409);
  r=await req(f,ADMIN,'/api/galleries',owner);assert.equal((await r.json()).storage.archived,1);
  let scheduled;await worker.scheduled({},f.env,{waitUntil(p){scheduled=p}});await scheduled;assert.equal(sends.length,0);
  assert.equal((await req(f,ADMIN,p+'/restore',owner,'POST',{})).status,200);assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,200);assert.equal(sends.length,0);
  for(const days of [0,366,1.5,'30'])assert.equal((await req(f,ADMIN,p+'/extend',owner,'POST',{days})).status,400);
  assert.equal((await req(f,ADMIN,p+'/extend',owner,'POST',{days:30})).status,200);
  const g=f.db.prepare('SELECT * FROM galleries WHERE id=?').get(f.gid);assert.equal(g.expires_at,now+50*86400000);assert.equal(g.reminder_at,null);assert.equal(g.notified_at,now);assert.equal(g.released_at<=now,true);assert.equal(sends.length,0);
  f.db.prepare('UPDATE galleries SET expires_at=? WHERE id=?').run(now-86400000,f.gid);
  await req(f,ADMIN,p+'/archive',owner,'POST',{});await req(f,ADMIN,p+'/restore',owner,'POST',{});
  assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,403);
  await req(f,ADMIN,p+'/extend',owner,'POST',{days:30});assert.ok(f.db.prepare('SELECT expires_at FROM galleries WHERE id=?').get(f.gid).expires_at>=now+30*86400000);
  await req(f,ADMIN,p+'/revoke',owner,'POST',{});assert.equal((await req(f,CLIENT,p,client)).status,404);await req(f,ADMIN,p+'/restore',owner,'POST',{});assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,200);assert.equal(sends.length,0);
 }finally{globalThis.fetch=prior;f.db.close()}
});

test('permanent deletion is admin-only, backup gated, retryable, and scoped to one gallery',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),p='/api/galleries/'+f.gid,confirmation={confirm:'DELETE',backup_confirmed:true};
 try{
  f.db.prepare('INSERT INTO favorites VALUES(?,?,?)').run(f.gid,f.pid,ADDR);
  const blob=f.bucket.get('original');f.bucket.set('g/'+f.gid+'/orphan.jpg',blob);f.bucket.set('g/'+f.other+'/unrelated.jpg',blob);
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',{confirm:'delete',backup_confirmed:true})).status,400);
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',{confirm:'DELETE'})).status,400);
  assert.equal((await req(f,ADMIN,p+'/delete',client,'POST',confirmation)).status,401);
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',confirmation,'https://evil.example')).status,403);
  const originalDelete=f.env.GALLERIES.delete;f.env.GALLERIES.delete=async()=>{throw Error('mock storage outage')};
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',confirmation)).status,502);
  assert.ok(f.db.prepare('SELECT deleting_at FROM galleries WHERE id=?').get(f.gid).deleting_at);
  assert.equal((await req(f,ADMIN,p+'/restore',owner,'POST',{})).status,409);
  assert.equal((await req(f,CLIENT,p,client)).status,404);
  assert.equal((await req(f,ADMIN,p+'/photos/'+f.pid+'/web',owner)).status,409);
  f.env.GALLERIES.delete=originalDelete;
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',confirmation)).status,200);
  assert.equal((await req(f,ADMIN,p,owner)).status,404);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM favorites').get().n,0);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM photos').get().n,0);
  assert.deepEqual([...f.bucket.keys()],['g/'+f.other+'/unrelated.jpg']);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM galleries').get().n,1);
  assert.equal((await(await req(f,ADMIN,'/api/galleries',owner)).json()).storage.bytes,0);
 }finally{f.db.close()}
});

test('real gallery early deletion requires explicit approval and preserves Notion payment and contract records',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),p='/api/galleries/'+f.gid,project=crypto.randomUUID(),now=Date.now(),prior=globalThis.fetch;
 const row={id:project,parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:{Gallery:{url:CLIENT+'/?gallery='+f.gid},'Gallery ready':{checkbox:true},'Payment status':{select:{name:'Paid in full'}},'Contract status':{select:{name:'Signed'}}}},patches=[];
 f.env.NOTION_TOKEN='mock-token';globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.notion.com/v1/pages/'+project);if(opts.method==='PATCH'){patches.push(JSON.parse(opts.body));Object.assign(row.properties,JSON.parse(opts.body).properties)}return Response.json(row)};
 try{
  f.db.prepare('UPDATE galleries SET test=0,project_id=?,notified_at=? WHERE id=?').run(project,now,f.gid);
  await req(f,ADMIN,p+'/archive',owner,'POST',{});
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',{confirm:'DELETE',backup_confirmed:true})).status,409);assert.equal(f.bucket.size,2);assert.equal(patches.length,0);
  await req(f,ADMIN,p+'/restore',owner,'POST',{});
  assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,403);
  await req(f,ADMIN,p+'/extend',owner,'POST',{days:30});
  assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,403);
  assert.equal(f.db.prepare('SELECT verified_at FROM galleries WHERE id=?').get(f.gid).verified_at,null);
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',{confirm:'DELETE',backup_confirmed:true,early_deletion_confirmed:true})).status,200);
  assert.deepEqual(patches,[{properties:{Gallery:{url:null},'Gallery ready':{checkbox:false}}}]);
  assert.equal(row.properties['Contract status'].select.name,'Signed');assert.equal(row.properties['Payment status'].select.name,'Paid in full');
 }finally{globalThis.fetch=prior;f.db.close()}
});

test('verified real gallery extension updates Notion expiry and does not send a duplicate delivery',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),p='/api/galleries/'+f.gid,project=crypto.randomUUID(),now=Date.now(),previous=globalThis.fetch;let refunded=false,patches=[],sent=0;
 const fields={'Client email':{email:ADDR},'Contract status':{select:{name:'Signed'}},'Booking status':{select:{name:'Confirmed'}},'Payment status':{select:{name:'Paid in full'}},'Final project price':{number:200},'Total received':{number:200},'Invoice base received':{number:50},'Balance invoiced':{number:150},'Contract document ID':{rich_text:[{plain_text:'document-abc'}]},'Digital-only delivery confirmed':{checkbox:true},'Gallery ready':{checkbox:true},Gallery:{url:CLIENT+'/?gallery='+f.gid},'Booking UID':{rich_text:[{plain_text:'booking-abc'}]},'Stripe invoice ID':{rich_text:[{plain_text:'in_abc'}]}};
 const row={id:project,parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:fields};
 const inv={livemode:true,id:'in_abc',customer_email:ADDR,currency:'usd',status:'paid',amount_paid:15000,total:15000,amount_remaining:0,amount_paid_out_of_band:0,pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,metadata:{workflow:'lipc_balance_v1',notion_page_id:project,booking_uid:'booking-abc',balance_cents:'15000',base_cents:'5000',final_cents:'20000'}};
 f.env.NOTION_TOKEN='mock-token';f.env.PORTAL_DELIVERY_ENABLED='yes';f.env.STRIPE_PORTAL_READ_KEY='rk_live_mock';
 globalThis.fetch=async(url,opts)=>{if(url.startsWith('https://api.notion.com/')){if(opts.method==='PATCH'){const patch=JSON.parse(opts.body);patches.push(patch);Object.assign(row.properties,patch.properties)}return Response.json(row)}
  if(url.includes('/invoices/'))return Response.json(inv);
  if(url.includes('/invoice_payments?'))return Response.json({has_more:false,data:[{status:'paid',livemode:true,invoice:'in_abc',currency:'usd',amount_paid:15000,payment:{type:'payment_intent',payment_intent:'pi_abc'}}]});
  if(url.includes('/payment_intents/'))return Response.json({livemode:true,status:'succeeded',currency:'usd',amount_received:15000,latest_charge:{livemode:true,paid:true,status:'succeeded',captured:true,amount:15000,amount_refunded:refunded?15000:0,refunded,disputed:false}});
  if(url==='https://api.resend.com/emails'){sent++;return Response.json({id:'mock'})}throw Error('unexpected URL')};
 try{
  f.db.prepare('UPDATE galleries SET test=0,project_id=?,notified_at=?,synced_at=?,delivered_synced_at=?,expires_at=? WHERE id=?').run(project,now,now,now,now+20*86400000,f.gid);
  assert.equal((await req(f,ADMIN,p+'/extend',owner,'POST',{days:30})).status,200);
  assert.equal(patches.length,1);assert.equal(patches[0].properties['Gallery expires'].date.start,new Date(now+50*86400000).toISOString());assert.equal(sent,0);
  assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,200);
  await req(f,ADMIN,p+'/archive',owner,'POST',{});refunded=true;await req(f,ADMIN,p+'/restore',owner,'POST',{});
  assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,403);
  assert.equal((await req(f,ADMIN,p+'/extend',owner,'POST',{days:10})).status,200);
  assert.equal((await req(f,CLIENT,p+'/photos/'+f.pid+'/web',client)).status,403);assert.equal(sent,0);assert.equal(patches.filter(p=>p.properties['Gallery expires']).length,1);assert.ok(patches.some(p=>p.properties['Gallery automation note']));
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('production retires all isolated test paths without removing stored galleries or sending mail',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),path='/api/galleries/'+f.gid,prev=globalThis.fetch;let calls=0;
 f.env.PORTAL_DELIVERY_ENABLED='yes'; // Even stale explicit test mode cannot override production delivery.
 f.env.NOTION_TOKEN='mock-token';f.env.STRIPE_PORTAL_READ_KEY='rk_live_mock';
 globalThis.fetch=async(url)=>{if(url.includes('/data_sources/')&&url.endsWith('/query'))return Response.json({results:[]});calls++;throw Error('No provider request expected for retired tests')};
 try{
  const session=await(await req(f,ADMIN,'/api/session')).json();assert.equal(session.test_mode,false);assert.equal(session.delivery_status,'configured');
  assert.equal((await req(f,ADMIN,'/api/galleries',owner,'POST',{test:true})).status,403);
  const admin=await(await req(f,ADMIN,'/api/galleries',owner)).json();assert.equal(admin.test_enabled,false);assert.equal(admin.galleries.find(g=>g.id===f.gid).test_retired,true);
  assert.equal((await req(f,CLIENT,path,client)).status,404);
  assert.equal((await req(f,CLIENT,path+'/photos/'+f.pid+'/web',client)).status,404);
  assert.deepEqual((await(await req(f,CLIENT,'/api/galleries',client)).json()).galleries,[]);
  assert.ok((await(await req(f,CLIENT,'/api/sign-in',null,'POST',{email:ADDR})).json()).challenge);
  assert.equal((await req(f,ADMIN,path+'/recheck',owner,'POST',{})).status,409);
  let task;await worker.scheduled({},f.env,{waitUntil(p){task=p}});await task;
  assert.equal(calls,0);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM galleries').get().n,2);
  assert.equal((await req(f,ADMIN,path+'/archive',owner,'POST',{})).status,200);
  assert.equal((await req(f,ADMIN,path+'/restore',owner,'POST',{})).status,409);
  assert.equal(f.bucket.size,2);
  delete f.env.STRIPE_PORTAL_READ_KEY;
  assert.equal((await(await req(f,ADMIN,'/api/session')).json()).delivery_status,'connection-required');
  f.env.PORTAL_DELIVERY_ENABLED='no';delete f.env.PORTAL_TEST_MODE;
  assert.equal((await(await req(f,ADMIN,'/api/session')).json()).test_mode,false);
  assert.equal((await req(f,ADMIN,'/api/galleries',owner,'POST',{test:true})).status,403);
 }finally{globalThis.fetch=prev;f.db.close()}
});

function prepFixture(addr=ADDR,overrides={}){
 const project=crypto.randomUUID(),now=Date.now();
 return {id:project,created_time:new Date(now-10000).toISOString(),parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:{
  Project:{title:[{plain_text:'Portrait session'}]},'Client name':{rich_text:[{plain_text:'Client name'}]},'Client email':{email:addr},'Booking UID':{rich_text:[{plain_text:'production-booking-abc'}]},'Booking status':{select:{name:'Confirmed'}},'Payment status':{select:{name:'Deposit paid'}},'Total received':{number:50},Deposit:{number:50},'Shoot date':{date:{start:new Date(now+86400000).toISOString()}},Service:{select:{name:'Portraits & Headshots'}},'Session type':{rich_text:[{plain_text:'Individual headshots'}]},'Contract status':{select:{name:'Signed'}},'Final project price':{number:200},Stage:{select:{name:'Booked'}},Gallery:{url:null},...overrides}};
}
test('preparation portal authenticates booked clients before a gallery exists and writes only questionnaire fields',async()=>{
 const f=fixture(),row=prepFixture('new-client@example.com'),client=await f.session('new-client@example.com','client'),other=await f.session(OTHER,'client'),previous=globalThis.fetch;
 f.env.NOTION_TOKEN='mock';f.env.PORTAL_DELIVERY_ENABLED='yes';let messages=[],patches=[];
 globalThis.fetch=async(url,opts)=>{
  if(url.includes('api.resend.com')){messages.push(JSON.parse(opts.body));return Response.json({id:'mock'})}
  if(url.endsWith('/query'))return Response.json({results:[row]}); // even a broad provider result is filtered again
  assert.equal(url,'https://api.notion.com/v1/pages/'+row.id);
  if(opts.method==='PATCH'){const p=JSON.parse(opts.body).properties;patches.push(p);Object.assign(row.properties,p)}
  return Response.json(row);
 };
 try{
  const x=await req(f,CLIENT,'/api/sign-in',null,'POST',{email:row.properties['Client email'].email});assert.equal(x.status,200);assert.equal(messages.length,1);assert.equal(messages[0].to[0],'new-client@example.com');
  const {challenge}=await x.json(),code=messages[0].text.match(/Your sign-in code: (\d{6})/)[1];
  const verified=await req(f,CLIENT,'/api/verify',null,'POST',{challenge,code});assert.equal(verified.status,200);assert.match(verified.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Strict/);
  assert.equal((await req(f,CLIENT,'/api/verify',null,'POST',{challenge,code})).status,400);
  const second=await(await req(f,CLIENT,'/api/sign-in',null,'POST',{email:row.properties['Client email'].email})).json();const secondCode=messages.at(-1).text.match(/Your sign-in code: (\d{6})/)[1];
  row.properties['Booking status'].select.name='Canceled';assert.equal((await req(f,CLIENT,'/api/verify',null,'POST',{challenge:second.challenge,code:secondCode})).status,403);row.properties['Booking status'].select.name='Confirmed';
  const list=await(await req(f,CLIENT,'/api/preparation',client)).json();assert.equal(list.projects.length,1);assert.equal(list.projects[0].guide.title,'Headshots');
  assert.deepEqual((await(await req(f,CLIENT,'/api/preparation',other)).json()).projects,[]);
  const path='/api/preparation/'+row.id;assert.equal((await req(f,CLIENT,path)).status,401);assert.equal((await req(f,CLIENT,path,other)).status,404);
  assert.equal((await req(f,CLIENT,path,client,'POST',{answers:{goals:'professional',use:'web',price:'1'}})).status,400);
  assert.equal((await req(f,CLIENT,path,client,'POST',{answers:{goals:'professional'}})).status,400);
  assert.equal((await req(f,CLIENT,path,client,'POST',{answers:{goals:'Professional headshot',use:'Website',location:'Proposed location'}})).status,200);
  assert.deepEqual(Object.keys(patches[0]).sort(),['Preparation submitted','Session questionnaire']);assert.equal(row.properties['Final project price'].number,200);
  assert.match((await(await req(f,CLIENT,path,client)).json()).response,/Proposed location/);
  row.properties['Booking status'].select.name='Canceled';assert.equal((await req(f,CLIENT,path,client)).status,404);
 }finally{globalThis.fetch=previous;f.db.close()}
});
test('scheduled invitations wait for fully signed contracts, then send once and skip ineligible rows',async()=>{
 const f=fixture(),row=prepFixture(),old=prepFixture(),internal=prepFixture(OTHER,{'Booking UID':{rich_text:[{plain_text:'internal-contract-test'}]}}),pending=prepFixture(OTHER,{'Payment status':{select:{name:'Deposit pending'}}}),canceled=prepFixture(OTHER,{'Booking status':{select:{name:'Canceled'}}}),previous=globalThis.fetch;
 const evidence={'Contract document ID':{rich_text:[{plain_text:'signed-contract-fixture'}]},'Contract signed':{date:{start:new Date(Date.now()-1000).toISOString()}}};for(const r of [row,old,internal,pending,canceled])Object.assign(r.properties,evidence);
 const unsigned=prepFixture(OTHER,{...evidence,'Contract status':{select:{name:'Not sent'}}}),sentOnly=prepFixture(OTHER,{...evidence,'Contract status':{select:{name:'Sent'}}}),missingEvidence=prepFixture(OTHER,{...evidence,'Contract signed':{date:null}}),missingDocument=prepFixture(OTHER,{...evidence,'Contract document ID':{rich_text:[]}});
 row.properties['Contract status'].select.name='Not sent';
 const now=Date.now();old.created_time=new Date(now-86400000).toISOString();f.env.PORTAL_PREPARATION_LIVE_FROM=new Date(now-60000).toISOString();f.env.PORTAL_DELIVERY_ENABLED='yes';f.env.NOTION_TOKEN='mock';
 let sent=[],patches=[];globalThis.fetch=async(url,opts)=>{
  if(url.includes('api.resend.com')){sent.push({payload:JSON.parse(opts.body),key:opts.headers['Idempotency-Key']});return Response.json({id:'mock'})}
  if(url.endsWith('/query'))return Response.json({results:[row,old,internal,pending,canceled,unsigned,sentOnly,missingEvidence,missingDocument]}); // mock returns all, no reliance on query filtering
  assert.equal(url,'https://api.notion.com/v1/pages/'+row.id);patches.push(JSON.parse(opts.body).properties);return Response.json(row)
 };
 try{const tick=async()=>{let task;await worker.scheduled({cron:'5,20,35,50 * * * *'},f.env,{waitUntil(p){task=p}});await task};
 await tick();assert.equal(sent.length,0);row.properties['Contract status'].select.name='Sent';await tick();assert.equal(sent.length,0);row.properties['Contract status'].select.name='Signed';await tick();assert.equal(sent.length,0);f.env.PORTAL_PREPARATION_STANDALONE='yes';await tick();await tick();
 assert.equal(sent.length,1);assert.equal(sent[0].payload.to[0],ADDR);assert.match(sent[0].payload.html,/EASTERN LIGHT PHOTOGRAPHY/);assert.match(sent[0].payload.text,/\?prepare=/);assert.equal(sent[0].key,'portal-prep-'+row.id);assert.equal(patches.length,2);assert.deepEqual(Object.keys(patches[0]),['Preparation sent']);
 }finally{globalThis.fetch=previous;f.db.close()}
});
test('private proofing is distinct from final delivery; selection authorization, limit and round locking enforced',async()=>{
 const f=fixture(),row=prepFixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),other=await f.session(OTHER,'client'),previous=globalThis.fetch;
 f.env.NOTION_TOKEN='mock';f.env.PORTAL_DELIVERY_ENABLED='yes';let sent=[],patches=[];
 globalThis.fetch=async(url,opts)=>{if(url.includes('api.resend.com')){sent.push(JSON.parse(opts.body));return Response.json({id:'mock'})}assert.equal(url,'https://api.notion.com/v1/pages/'+row.id);if(opts.method==='PATCH'){patches.push(JSON.parse(opts.body).properties);Object.assign(row.properties,patches.at(-1))}return Response.json(row)};
 try{
  const {id}=await(await req(f,ADMIN,'/api/galleries',owner,'POST',{project_id:row.id})).json(),path='/api/galleries/'+id,proof=path+'/proof';
  const file=new File([new Uint8Array([255,216,255,217])],'proof-01.jpg',{type:'image/jpeg'});for(let i=0;i<2;i++){const data=new FormData();data.set('proof',file);const r=await worker.fetch(new Request(ADMIN+proof+'/upload',{method:'POST',headers:{Cookie:owner,Origin:ADMIN,'Content-Length':'500'},body:data}),f.env);assert.equal(r.status,201)}
  const items=(await(await req(f,ADMIN,proof,owner)).json()).photos;assert.equal(items.length,2);
  assert.equal((await req(f,CLIENT,proof,client)).status,404);
  row.properties['Contract status'].select.name='Not sent';assert.equal((await req(f,ADMIN,proof+'/open',owner,'POST',{limit:1})).status,403);assert.equal(sent.length,0);
  row.properties['Contract status'].select.name='Signed';
  assert.equal((await req(f,ADMIN,proof+'/open',owner,'POST',{limit:1})).status,200);assert.equal(sent.length,1);assert.equal(sent[0].to[0],ADDR);
  assert.equal((await req(f,CLIENT,proof,other)).status,404);
  const data=await(await req(f,CLIENT,proof,client)).json();assert.equal(data.proof.state,'open');
  assert.equal((await req(f,CLIENT,proof+'/'+items[0].id,client)).status,200);assert.equal((await req(f,CLIENT,proof+'/'+items[0].id,other)).status,404);
  assert.equal((await req(f,CLIENT,path+'/download/original/1',client)).status,403);
  assert.equal((await req(f,CLIENT,path+'/photos/'+items[0].id+'/web',client)).status,403);
  assert.equal((await req(f,ADMIN,path+'/ready',owner,'POST',{})).status,409);
  assert.equal((await req(f,CLIENT,proof+'/submit',client,'POST',{version:data.proof.version,ids:items.map(p=>p.id)})).status,400);
  assert.equal((await req(f,CLIENT,proof+'/submit',client,'POST',{version:0,ids:[items[0].id]})).status,409);
  assert.equal((await req(f,CLIENT,proof+'/submit',client,'POST',{version:data.proof.version,ids:[items[0].id]})).status,200);
  assert.equal(sent.length,2);assert.equal(sent[1].to[0],OWNER);assert.equal((await(await req(f,CLIENT,proof,client)).json()).proof.state,'submitted');
  assert.equal((await req(f,CLIENT,proof+'/submit',client,'POST',{version:data.proof.version,ids:[items[1].id]})).status,409);
  assert.equal(patches.at(-1)['Proofing status'].rich_text[0].text.content,'Selections submitted');assert.match(patches.at(-1)['Proof selections'].rich_text[0].text.content,/proof-01.jpg/);
  assert.equal((await req(f,CLIENT,path+'/download/original/1',client)).status,403);
  assert.equal((await req(f,ADMIN,path+'/archive',owner,'POST',{})).status,200);assert.equal((await req(f,CLIENT,proof+'/'+items[0].id,client)).status,404);
  assert.equal((await req(f,ADMIN,path+'/delete',owner,'POST',{confirm:'DELETE',backup_confirmed:true})).status,200);assert.equal(f.db.prepare('SELECT count(*) n FROM proof_photos WHERE gallery_id=?').get(id).n,0);assert.equal([...f.bucket.keys()].filter(k=>k.startsWith('g/'+id+'/')).length,0);
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('discounts enforce ownership, limits, approval, immutable offer and correct net price',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),other=await f.session(OTHER,'client'),previous=globalThis.fetch;
 const fixtureRow=(email,fields={})=>prepFixture(email,{'Contract status':{select:{name:'Not sent'}},...fields});
 const a=fixtureRow(ADDR),b=fixtureRow(OTHER),c=fixtureRow(ADDR),d=fixtureRow(OTHER,{'Payment status':{select:{name:'Deposit pending'}}}),e=fixtureRow(OTHER,{'Approved for contract distribution':{checkbox:true}}),rows=[a,b,c,d,e];
 f.env.NOTION_TOKEN='mock';f.env.PORTAL_DELIVERY_ENABLED='yes';
 globalThis.fetch=async(url,opts)=>{assert.match(url,/^https:\/\/api\.notion\.com\/v1\/pages\//);const row=rows.find(x=>url.endsWith(x.id));assert.ok(row);if(opts.method==='PATCH')Object.assign(row.properties,JSON.parse(opts.body).properties);return Response.json(row)};
 const admin='/api/discounts',path=row=>admin+'/'+row.id,create=(code,kind,value,max_uses=0,extra={})=>req(f,ADMIN,admin,owner,'POST',{code,kind,value,max_uses,...extra});
 const reserve=(row,cookie,code)=>req(f,CLIENT,path(row),cookie,'POST',{code});
 const all=async()=>await(await req(f,ADMIN,admin,owner)).json();
 try{
  assert.equal((await req(f,CLIENT,path(a))).status,401);
  assert.equal((await req(f,ADMIN,admin,client)).status,401);
  assert.equal((await reserve(a,other,'WELCOME10')).status,404);
  assert.equal((await create('WELCOME10','percent',10,1,{service:'Portraits & Headshots'})).status,201);
  assert.equal((await create('WELCOME10','fixed',25)).status,409);
  assert.equal((await create('SAVE25','fixed',25)).status,201);
  assert.equal((await create('EXPIRED','fixed',25,0,{expires_on:'2000-01-01'})).status,400);
  assert.equal((await create('EVENTS','percent',15,0,{service:'Events'})).status,201);
  assert.equal((await reserve(a,client,'EVENTS')).status,400);
  assert.equal((await reserve(d,other,'SAVE25')).status,404);
  assert.equal((await reserve(e,other,'SAVE25')).status,409);
  assert.equal((await reserve(a,client,'welcome10')).status,200);
  assert.equal((await reserve(a,client,'WELCOME10')).status,200);
  assert.equal((await reserve(a,client,'SAVE25')).status,409);
  assert.equal((await reserve(b,other,'WELCOME10')).status,400);
  assert.equal(a.properties['Discount status'].rich_text[0].text.content,'Pending');
  assert.equal(a.properties['Final project price'].number,200);
  const r=(await all()).redemptions[0],apply=admin+'/redemptions/'+r.id+'/apply';
  assert.equal((await req(f,ADMIN,admin+'/codes/WELCOME10/disable',owner,'POST',{})).status,200);
  assert.equal((await req(f,ADMIN,apply,owner,'POST',{gross:55})).status,400);
  assert.equal((await req(f,ADMIN,apply,owner,'POST',{gross:200})).status,200);
  assert.equal(a.properties['Final project price'].number,180);
  assert.equal(a.properties['Discount amount'].number,20);
  assert.equal(a.properties['Price before discount'].number,200);
  assert.equal(a.properties['Total received'].number,50);
  assert.equal(a.properties.Deposit.number,50);
  assert.equal(a.properties['Approved for contract distribution'].checkbox,false);
  assert.equal((await req(f,ADMIN,apply,owner,'POST',{gross:250})).status,200);
  assert.equal(a.properties['Final project price'].number,225);
  a.properties['Approved for contract distribution'].checkbox=true;
  assert.equal((await req(f,ADMIN,apply,owner,'POST',{gross:300})).status,409);
  assert.equal((await reserve(b,other,'SAVE25')).status,200);
  const r2=(await all()).redemptions.find(x=>x.project_id===b.id);
  assert.equal((await reserve(e,other,'SAVE25')).status,409);
  assert.equal((await req(f,ADMIN,admin+'/redemptions/'+r2.id+'/void',owner,'POST',{})).status,200);
  assert.deepEqual(b.properties['Discount code'].rich_text,[]);
  assert.equal((await reserve(c,client,'SAVE25')).status,200);
  const r3=(await all()).redemptions.find(x=>x.project_id===c.id);
  assert.equal((await req(f,ADMIN,admin+'/redemptions/'+r3.id+'/apply',owner,'POST',{gross:200})).status,200);
  assert.equal(c.properties['Final project price'].number,175);
  assert.equal((await all()).codes.find(x=>x.code==='SAVE25').uses,1);
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('manual access override is admin-only, durable and reversible',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),p='/api/galleries/'+f.gid,download=p+'/photos/'+f.pid+'/web',route=p+'/access-status';
 f.db.prepare('UPDATE galleries SET notified_at=?,verified_at=NULL,expires_at=? WHERE id=?').run(Date.now(),Date.now()+30*86400000,f.gid);
 const change=(mode,reason='studio review')=>req(f,ADMIN,route,owner,'POST',{mode,reason});
 try{
  assert.equal((await req(f,ADMIN,route,client,'POST',{mode:'release',reason:'no'})).status,401);
  assert.equal((await change('release','')).status,400);
  assert.equal((await change('hold')).status,200);
  await req(f,ADMIN,p+'/recheck',owner,'POST',{});
  assert.equal((await req(f,CLIENT,download,client)).status,403);
  assert.equal((await change('release')).status,200);
  assert.equal((await req(f,CLIENT,download,client)).status,200);
  const row=f.db.prepare('SELECT * FROM galleries WHERE id=?').get(f.gid);
  assert.equal(row.access_override,'release');assert.equal(row.access_override_by,OWNER);assert.equal(row.access_override_reason,'studio review');
  assert.equal((await req(f,CLIENT,download,await f.session(OTHER,'client'))).status,404);
  assert.equal((await change('automatic')).status,200);
  assert.equal(f.db.prepare('SELECT access_override FROM galleries WHERE id=?').get(f.gid).access_override,'automatic');
  f.db.prepare('UPDATE galleries SET expires_at=? WHERE id=?').run(Date.now()-1,f.gid);
  assert.equal((await change('release')).status,409);
 }finally{f.db.close()}
});

test('live manual release works without Notion or Stripe and survives stale payment verification',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),client=await f.session(ADDR,'client'),other=await f.session(OTHER,'client'),p='/api/galleries/'+f.gid,download=p+'/photos/'+f.pid+'/web',route=p+'/access-status';
 const previous=globalThis.fetch;globalThis.fetch=async()=>{throw Error('External providers must not be called')};
 try{
  f.env.PORTAL_DELIVERY_ENABLED='yes';f.env.PORTAL_TEST_MODE='no';
  f.db.prepare("UPDATE galleries SET test=0,project_id=?,state='ready',synced_at=NULL,notified_at=?,delivered_synced_at=?,verified_at=NULL,expires_at=? WHERE id=?").run(crypto.randomUUID(),Date.now(),Date.now(),Date.now()+30*86400000,f.gid);
  assert.equal((await req(f,CLIENT,download,client)).status,403);
  assert.equal((await req(f,ADMIN,route,owner,'POST',{mode:'release',reason:'Complimentary session'})).status,200);
  assert.equal((await req(f,CLIENT,download,client)).status,200);
  f.db.prepare('UPDATE galleries SET verified_at=NULL WHERE id=?').run(f.gid);
  assert.equal((await req(f,CLIENT,download,client)).status,200);
  assert.equal((await req(f,CLIENT,download,other)).status,404);
  assert.equal((await req(f,ADMIN,p+'/recheck',owner,'POST',{})).status,200);
  assert.equal((await req(f,CLIENT,download,client)).status,200);
  f.env.PORTAL_DELIVERY_ENABLED='no';assert.equal((await req(f,CLIENT,download,client)).status,403);
  f.env.PORTAL_DELIVERY_ENABLED='yes';
  assert.equal((await req(f,ADMIN,route,owner,'POST',{mode:'hold',reason:'Hold'})).status,200);
  assert.equal((await req(f,CLIENT,download,client)).status,403);
 }finally{globalThis.fetch=previous;f.db.close()}
});

test('gallery deletion succeeds during Notion outage; deferred cleanup retries only matching link',async()=>{
 const f=fixture(),owner=await f.session(OWNER,'admin'),p='/api/galleries/'+f.gid,project=crypto.randomUUID(),prior=globalThis.fetch;
 const row={id:project,parent:{data_source_id:'426985ec-6c41-81a6-906a-000b5934bc6c'},properties:{Gallery:{url:CLIENT+'/?gallery='+f.gid},'Gallery ready':{checkbox:true},'Payment status':{select:{name:'Paid in full'}}}};
 try{
  f.env.NOTION_TOKEN='mock';f.db.prepare('UPDATE galleries SET test=0,project_id=? WHERE id=?').run(project,f.gid);
  globalThis.fetch=async()=>new Response('{}',{status:403});
  assert.equal((await req(f,ADMIN,p+'/delete',owner,'POST',{confirm:'DELETE',backup_confirmed:true,early_deletion_confirmed:true})).status,200);
  assert.equal((await req(f,ADMIN,p,owner)).status,404);assert.equal(f.bucket.size,0);
  assert.ok(f.db.prepare('SELECT * FROM gallery_link_cleanup WHERE gallery_id=?').get(f.gid));
  let patches=0;globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.notion.com/v1/pages/'+project);if(opts.method==='PATCH'){patches++;Object.assign(row.properties,JSON.parse(opts.body).properties)}return Response.json(row)};
  f.env.PORTAL_TEST_MODE='no';
  let task;await worker.scheduled({},f.env,{waitUntil(p){task=p}});await task;
  assert.equal(patches,1);assert.equal(row.properties.Gallery.url,null);assert.equal(row.properties['Payment status'].select.name,'Paid in full');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM gallery_link_cleanup').get().n,0);
 }finally{globalThis.fetch=prior;f.db.close()}
});

 test('complimentary booking can verify a code without a gallery and receives accurate preparation instructions',async()=>{
 const f=fixture(),addr='complimentary-client@example.com',row=prepFixture(addr),p=row.properties,previous=globalThis.fetch;
 const txt=plain_text=>({rich_text:[{plain_text}]});Object.assign(p,{'Contract document ID':txt('signed-contract-fixture'),'Contract signed':{date:{start:new Date().toISOString()}},'Complimentary booking authorization':txt('cal-comp-v1:production-booking-abc'),'Complimentary approved on':{date:{start:new Date().toISOString()}},'Payment status':{select:{name:'Not requested'}},Deposit:{number:0},'Total received':{number:0},'Final project price':{number:0},'Price before discount':{number:200},'Discount amount':{number:200},'Discount code':txt('EXAMPLE100'),'Discount status':txt('Applied'),'Discount terms':txt('100% off agreed project total')});
 f.env.NOTION_TOKEN='mock';f.env.PORTAL_DELIVERY_ENABLED='yes';f.env.PORTAL_PREPARATION_LIVE_FROM=new Date(Date.now()-60000).toISOString();f.env.PORTAL_PREPARATION_STANDALONE='yes';const messages=[];
 globalThis.fetch=async(url,opts)=>{if(url.includes('api.resend.com')){messages.push(JSON.parse(opts.body));return Response.json({id:'mock'})}if(url.endsWith('/query'))return Response.json({results:[row]});assert.equal(url,'https://api.notion.com/v1/pages/'+row.id);return Response.json(row)};
 try{const {challenge}=await(await req(f,CLIENT,'/api/sign-in',null,'POST',{email:addr})).json();const code=messages[0].text.match(/Your sign-in code: (\d{6})/)[1];assert.equal((await req(f,CLIENT,'/api/verify',null,'POST',{challenge,code})).status,200);
 let task;await worker.scheduled({cron:'5,20,35,50 * * * *'},f.env,{waitUntil(p){task=p}});await task;assert.match(messages[1].text,/complimentary booking discount has already been applied/);assert.doesNotMatch(messages[1].text,/enter it in the portal/);
 }finally{globalThis.fetch=previous;f.db.close()}
});


test('reusable client access code is delivered in existing email and signs in without additional email',async()=>{
 const f=fixture(),prior=globalThis.fetch,sent=[];
 globalThis.fetch=async(url,opts)=>{sent.push(JSON.parse(opts.body));return new Response('{}',{status:200})};
 try{
  await req(f,CLIENT,'/api/sign-in',null,'POST',{email:ADDR});
  const code=sent[0].text.match(/Your reusable client access code: ([A-F0-9-]+)/)[1];
  assert.equal(code.length,19);
  for(let i=0;i<2;i++){
   const ok=await req(f,CLIENT,'/api/client-access/login',null,'POST',{email:ADDR,code});
   assert.equal(ok.status,200);const cookie=ok.headers.get('Set-Cookie').split(';')[0];
   assert.equal((await req(f,CLIENT,'/api/galleries',cookie)).status,200);
   assert.equal((await req(f,CLIENT,'/api/galleries/'+f.other,cookie)).status,404);
  }
  assert.equal(sent.length,1);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{email:OTHER,code})).status,400);
  assert.equal((await req(f,ADMIN,'/api/client-access/login',null,'POST',{email:ADDR,code})).status,401);
  f.db.prepare("UPDATE galleries SET state='revoked' WHERE id=?").run(f.gid);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{email:ADDR,code})).status,400);
 }finally{globalThis.fetch=prior;f.db.close()}
});

test('gallery link authenticates using only its owner access code, denies wrong, missing, revoked and archived galleries',async()=>{
 const f=fixture(),prior=globalThis.fetch,sent=[];
 globalThis.fetch=async(url,opts)=>{sent.push(JSON.parse(opts.body));return Response.json({id:'mock'})};
 try{
  await req(f,CLIENT,'/api/sign-in',null,'POST',{email:ADDR});
  const code=sent[0].text.match(/Your reusable client access code: ([A-F0-9-]+)/)[1];
  f.db.prepare('UPDATE galleries SET test=0,project_id=? WHERE id=?').run(crypto.randomUUID(),f.other);
  const ok=await req(f,CLIENT,'/api/client-access/login',null,'POST',{gallery:f.gid,code});
  assert.equal(ok.status,200);const cookie=ok.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await req(f,CLIENT,'/api/galleries/'+f.gid,cookie)).status,200);
  assert.equal((await req(f,CLIENT,'/api/galleries/'+f.other,cookie)).status,404);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{gallery:f.other,email:ADDR,code})).status,400);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{gallery:crypto.randomUUID(),code})).status,400);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{gallery:'invalid',code})).status,400);
  assert.equal((await req(f,ADMIN,'/api/client-access/login',null,'POST',{gallery:f.gid,code})).status,401);
  f.db.prepare("UPDATE galleries SET archived_at=? WHERE id=?").run(Date.now(),f.gid);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{gallery:f.gid,code})).status,400);
  f.db.prepare("UPDATE galleries SET archived_at=NULL,state='revoked' WHERE id=?").run(f.gid);
  assert.equal((await req(f,CLIENT,'/api/client-access/login',null,'POST',{gallery:f.gid,code})).status,400);
  assert.equal(sent.length,1);
 }finally{globalThis.fetch=prior;f.db.close()}
});


test('delivery evidence distinguishes previews, authenticated downloads, ZIPs, receipt and deletion',async()=>{
 const f=fixture(),client=await f.session(ADDR,'client'),other=await f.session(OTHER,'client'),admin=await f.session(OWNER,'admin'),root='/api/galleries/'+f.gid,photo=root+'/photos/'+f.pid;
 try{
  const count=()=>f.db.prepare('SELECT COUNT(*) AS n FROM delivery_audit').get().n;
  assert.equal((await req(f,CLIENT,photo+'/web',client)).status,200);assert.equal(count(),0);
  assert.equal((await req(f,CLIENT,photo+'/original',other)).status,404);assert.equal(count(),0);
  const r=await req(f,CLIENT,photo+'/original',client);assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,4);
  assert.equal(count(),2);
  const z=await req(f,CLIENT,root+'/download/original/1',client);assert.equal(z.status,200);
  assert.equal(z.headers.get('Content-Disposition'),'attachment; filename="Eastern-Light-Photography-original-gallery-part-1.zip"');
  await z.arrayBuffer();assert.equal(count(),4);
  assert.equal((await req(f,CLIENT,root+'/receipt',client,'POST',{confirm:false})).status,400);
  assert.equal((await req(f,CLIENT,root+'/receipt',client,'POST',{confirm:true})).status,200);
  assert.equal((await req(f,CLIENT,root+'/receipt',client,'POST',{confirm:true})).status,200);assert.equal(count(),5);
  const audit='/api/delivery-audit/'+f.gid;
  assert.equal((await req(f,CLIENT,audit,client)).status,404);assert.equal((await req(f,ADMIN,audit,client)).status,401);
  const exported=await req(f,ADMIN,audit+'/export',admin);
  assert.equal(exported.headers.get('Content-Disposition'),`attachment; filename="Eastern-Light-Photography-delivery-evidence-${f.gid}.json"`);
  const data=await exported.json();assert.equal(data.summary.completed_transfers,2);assert.ok(data.summary.receipt_acknowledged);assert.equal(data.integrity,'HMAC verified');
  assert.equal(data.events.filter(r=>r.event.kind==='download_started').length,2);
  assert.ok(data.events.every(r=>r.event.client_email===ADDR&&r.event.test===true));
  assert.throws(()=>f.db.exec('UPDATE delivery_audit SET kind=kind'));assert.throws(()=>f.db.exec('DELETE FROM delivery_audit'));
  assert.equal((await req(f,ADMIN,root+'/delete',admin,'POST',{confirm:'DELETE',backup_confirmed:true})).status,200);
  assert.equal(count(),5);assert.equal((await req(f,ADMIN,audit+'/export',admin)).status,200);
  assert.equal([...f.bucket.keys()].filter(k=>k.startsWith('audit/v1/')).length,5);
 }finally{f.db.close()}
});


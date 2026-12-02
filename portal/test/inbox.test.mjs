import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inboxRoute} from '../inbox.mjs';
const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const env={RESEND_API_KEY:'mock'};
const req=(path,body)=>new Request('https://admin.easternlightphoto.com'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
test('inbox filters unrelated recipients and replies only to original sender with idempotency',async()=>{
 const prior=globalThis.fetch;let sent;
 const m={id,to:['inquiry@easternlightphoto.com'],from:'Client <client@example.com>',subject:'Question',text:'Hello',message_id:'<original@example.com>'};
 globalThis.fetch=async (url,opts)=>{if(url.includes('?'))return Response.json({data:[m,{...m,id:other,to:['private@example.com']}]});if(url.endsWith('/'+other))return Response.json({...m,to:['private@example.com']});if(url.endsWith('/'+id))return Response.json(m);sent=opts;return Response.json({id:other})};
 try{const list=await inboxRoute(req('/api/email'),env,'/api/email');assert.equal(list.messages.length,1);
 await assert.rejects(inboxRoute(req('/api/email/'+other),env,'/api/email/'+other),{status:404});
 const result=await inboxRoute(req('/api/email/'+id+'/reply',{text:'Thanks',to:'attacker@example.com'}),env,'/api/email/'+id+'/reply');
 assert.equal(result.status,'accepted');assert.equal(JSON.parse(sent.body).to[0],'client@example.com');assert.equal(JSON.parse(sent.body).headers['In-Reply-To'],m.message_id);assert.match(sent.headers['Idempotency-Key'],/^studio-reply-/);
 }finally{globalThis.fetch=prior}
});

test('three business addresses receive and reply from matching mailbox',async()=>{
 const prior=globalThis.fetch;let sent;
 try{for(const local of ['inquiry','help','kevin']){
 const address=local+'@easternlightphoto.com',m={id,to:[address],from:'client@example.com',subject:'Test',text:'Hi'};
 globalThis.fetch=async(url,opts)=>{if(url.includes('?'))return Response.json({data:[m]});if(url.endsWith('/'+id))return Response.json(m);sent=JSON.parse(opts.body);return Response.json({id:other})};
 const list=await inboxRoute(req('/api/email'),env,'/api/email');assert.equal(list.messages[0].address,address);
 await inboxRoute(req('/api/email/'+id+'/reply',{text:'Thanks'}),env,'/api/email/'+id+'/reply');assert.equal(sent.reply_to,address);assert.ok(sent.from.includes(address));
 }}finally{globalThis.fetch=prior}
});

import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
function mailFixture(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../migrations/0009_mail_workspace.sql',import.meta.url),'utf8'));
 const bind=(q,p)=>({
  run:async()=>({meta:{changes:Number(db.prepare(q).run(...p).changes)}}),
  all:async()=>({results:db.prepare(q).all(...p)}),
  first:async()=>db.prepare(q).get(...p)||null
 });
 const DB={prepare:q=>({bind:(...p)=>bind(q,p)}),batch:async ss=>Promise.all(ss.map(s=>s.run()))};
 return {db,env:{DB,RESEND_INBOX_API_KEY:'mock'}};
}
const work='/api/email/workspace',a='kevin@easternlightphoto.com',b='help@easternlightphoto.com',draftId='33333333-3333-4333-8333-333333333333';
test('workspace account isolation, mailbox state, unread, labels, search and sent metadata',async()=>{
 const {db,env}=mailFixture(),prior=globalThis.fetch;let calls=[];
 const mail={id,from:'Guest <guest@example.com>',to:[a],subject:'Headshots',text:'Hello',created_at:'2026-11-29T12:00:00Z'};
 const second={...mail,id:other,to:[b],subject:'Scheduling'};
 globalThis.fetch=async(url,opts)=>{calls.push(url);if(url.includes('/receiving?'))return Response.json({data:[mail,second,{...mail,to:['unrelated@example.com']}],has_more:false});if(url.includes('/emails?'))return Response.json({data:[{...mail,id:other,from:a,to:['guest@example.com'],last_event:'delivered'}]});if(url.endsWith('/'+id))return Response.json(mail);return Response.json({error:'unexpected'},{status:404})};
 const go=(path,body)=>inboxRoute(req(path,body),env,path.split('?')[0]);
 try{
  let rows=await go(work+'?account='+encodeURIComponent(a));assert.equal(rows.messages.length,1);assert.equal(rows.counts[a],1);assert.equal(rows.messages[0].seen,false);
  assert.equal((await go(work+'?account='+encodeURIComponent(b))).messages[0].subject,'Scheduling');
  let p=work+'/message/in/'+id+'?account='+encodeURIComponent(a);let d=await go(p);assert.equal(d.text,'Hello');
  await assert.rejects(go(work+'/message/in/'+id+'?account='+encodeURIComponent(b)),{status:404});
  await go(work+'/message/in/'+id+'/state?account='+encodeURIComponent(a),{folder:'archive',starred:true,labels:['Lead']});
  let archive=await go(work+'?folder=archive&account='+encodeURIComponent(a)+'&q=lead');assert.equal(archive.messages.length,1);assert.ok(archive.messages[0].starred);assert.ok(archive.messages[0].seen);
  assert.equal((await go(work+'?folder=inbox&account='+encodeURIComponent(a))).messages.length,0);
  assert.equal((await go(work+'?folder=sent&account='+encodeURIComponent(a))).messages[0].last_event,'delivered');
  assert.equal((await go(work+'?folder=starred')).messages.length,1);
 }finally{globalThis.fetch=prior;db.close()}
});
test('compose saves draft, validates account, sends once with stable idempotency, and excludes sent draft',async()=>{
 const {db,env}=mailFixture(),prior=globalThis.fetch;let calls=[];
 globalThis.fetch=async(url,opts)=>{calls.push(opts);return Response.json({id:other})};
 const go=(path,body)=>inboxRoute(req(path,body),env,path.split('?')[0]),p=work+'/draft/'+draftId;
 const payload={account:a,to:['guest@example.com'],cc:['cc@example.com'],bcc:[],subject:'Session',text:'Hello',attachments:[]};
 try{
  await assert.rejects(go(p,{...payload,account:'private@example.com'}),{status:400});
  await assert.rejects(go(p,{...payload,account:'scheduling@easternlightphoto.com'}),{status:400});
  await go(p,{...payload,subject:'',text:''});assert.equal((await go(p)).subject,'');
  await go(p,payload);assert.equal((await go(work+'?folder=drafts')).messages.length,1);
  assert.equal((await go(p+'/send',payload)).id,other);assert.equal((await go(p+'/send',payload)).id,other);
  assert.equal(calls.length,1);assert.equal(calls[0].headers['Idempotency-Key'],'studio-compose-'+draftId);assert.equal(JSON.parse(calls[0].body).cc[0],'cc@example.com');
  assert.equal((await go(work+'?folder=drafts')).messages.length,0);
 }finally{globalThis.fetch=prior;db.close()}
});

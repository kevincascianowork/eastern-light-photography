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

test('four business addresses receive and reply from matching mailbox',async()=>{
 const prior=globalThis.fetch;let sent;
 try{for(const local of ['inquiry','help','kevin','scheduling']){
 const address=local+'@easternlightphoto.com',m={id,to:[address],from:'client@example.com',subject:'Test',text:'Hi'};
 globalThis.fetch=async(url,opts)=>{if(url.includes('?'))return Response.json({data:[m]});if(url.endsWith('/'+id))return Response.json(m);sent=JSON.parse(opts.body);return Response.json({id:other})};
 const list=await inboxRoute(req('/api/email'),env,'/api/email');assert.equal(list.messages[0].address,address);
 await inboxRoute(req('/api/email/'+id+'/reply',{text:'Thanks'}),env,'/api/email/'+id+'/reply');assert.equal(sent.reply_to,address);assert.ok(sent.from.includes(address));
 }}finally{globalThis.fetch=prior}
});

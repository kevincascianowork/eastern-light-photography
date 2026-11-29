import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingWebhook,syncProjectClients} from './booking-webhook.mjs';
import {createHmac} from 'node:crypto';
test('CRM joins existing client by email, creates once, and links manually created projects',async()=>{
 const savedFetch=globalThis.fetch,env={CAL_WEBHOOK_SECRET:'mock-secret',NOTION_TOKEN:'mock'};
 const projects=[],clients=[],log=[];
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 globalThis.fetch=async(url,opts)=>{
  const body=opts.body?JSON.parse(opts.body):null;
  if(url.endsWith('/query')){
   if(url.includes('426985ec-6c41-8123-a0da-000b606f3c2f')){
    const f=body.filter.or?.[0]||body.filter;
    return Response.json({results:clients.filter(c=>c.properties.Email.email.toLowerCase()===f.email.equals.toLowerCase())});
   }
   return Response.json({results:body.filter.and?projects.filter(p=>!p.properties.Client?.relation?.length):projects.filter(p=>p.properties['Booking UID']?.rich_text?.[0]?.text?.content===body.filter?.rich_text?.equals)});
  }
  if(url.endsWith('/pages')){
   const target=body.parent.data_source_id==='426985ec-6c41-8123-a0da-000b606f3c2f'?clients:projects;
   const row={id:id(projects.length+clients.length+1),properties:body.properties};target.push(row);return Response.json(row);
  }
  const row=[...projects,...clients].find(r=>url.endsWith('/'+r.id));
  if(!row)throw Error('Unexpected mock');
  if(opts.method==='PATCH'){Object.assign(row.properties,body.properties);log.push(body.properties);}
  return Response.json(row);
 };
 async function book(uid,phone){
  const body=JSON.stringify({triggerEvent:'BOOKING_CREATED',createdAt:'2026-11-29T06:00:00Z',payload:{uid,type:'headshots',startTime:'2026-12-05T15:00:00Z',endTime:'2026-12-05T15:30:00Z',attendees:[{name:'Synthetic client',email:'Client@example.com'}],responses:{attendeePhoneNumber:{value:phone}}}});
  return bookingWebhook(new Request('https://example.invalid/api/booking-webhook',{method:'POST',body,headers:{'X-Cal-Signature-256':createHmac('sha256',env.CAL_WEBHOOK_SECRET).update(body).digest('hex')}}),env);
 }
 try{
  assert.equal((await book('booking-one','+16315550100')).status,200);
  assert.equal(clients.length,1);assert.equal(clients[0].properties.Email.email,'client@example.com');
  assert.equal(clients[0].properties.Phone.phone_number,'+16315550100');
  assert.equal(projects[0].properties.Client.relation[0].id,clients[0].id);
  assert.equal((await book('booking-two','+16315550101')).status,200);
  assert.equal(clients.length,1);assert.equal(projects[1].properties.Client.relation[0].id,clients[0].id);
  assert.equal(clients[0].properties.Phone.phone_number,'+16315550100');
  projects.push({id:id(99),properties:{'Client name':{rich_text:[{text:{content:'Manual client'}}]},'Client email':{email:'manual@example.com'},'Client phone':{phone_number:'+16315550102'}}});
  await syncProjectClients(env);assert.equal(clients.length,2);assert.equal(projects[2].properties.Client.relation[0].id,clients[1].id);
  await syncProjectClients(env);assert.equal(clients.length,2);
 }finally{globalThis.fetch=savedFetch}
});

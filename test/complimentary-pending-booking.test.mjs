import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {bookingWebhook} from '../booking-webhook.mjs';
import {FAMILY_EVENT_ID} from '../complimentary.mjs';

test('confirmed complimentary booking without a grant is retained once and never payment/contract authorized',async()=>{
 const env={CAL_WEBHOOK_SECRET:'qa-only',NOTION_TOKEN:'mock-only'};
 const payload={uid:'qa-pending-booking',eventTypeId:FAMILY_EVENT_ID,status:'ACCEPTED',startTime:'2027-01-01T15:00:00Z',endTime:'2027-01-01T19:00:00Z',attendees:[{name:'QA Client',email:'qa@example.invalid',phoneNumber:'+15555550100'}]};
 const original=globalThis.fetch;let row,creates=0;
 const send=async(kind='BOOKING_CREATED',stamp='2026-12-02T20:00:00Z',status='ACCEPTED')=>{
  const raw=JSON.stringify({triggerEvent:kind,createdAt:stamp,payload:{...payload,status}});
  return bookingWebhook(new Request('https://easternlightphoto.com/api/booking-webhook',{method:'POST',body:raw,headers:{'X-Cal-Signature-256':createHmac('sha256',env.CAL_WEBHOOK_SECRET).update(raw).digest('hex')}}),env);
 };
 try{
  globalThis.fetch=async(url,opts)=>{
   const u=new URL(url);assert.equal(u.hostname,'api.notion.com');const b=JSON.parse(opts.body);
   if(u.pathname.endsWith('/query'))return Response.json({results:row?[row]:[]});
   if(u.pathname.endsWith('/pages')&&opts.method==='POST'){creates++;row={id:crypto.randomUUID(),properties:b.properties};return Response.json(row);}
   if(opts.method==='PATCH'){Object.assign(row.properties,b.properties);return Response.json(row);}
   throw Error('Unexpected request');
  };
  let res=await send('BOOKING_CREATED','2026-12-02T19:59:00Z','PENDING');assert.equal(res.status,200);assert.equal(creates,0);
  res=await send();assert.equal(res.status,200);assert.equal((await res.json()).reviewRequired,true);assert.equal(creates,1);
  const p=row.properties;assert.equal(p['Discount status'].rich_text[0].text.content,'Pending');assert.equal(p['Payment status'].select.name,'Not requested');assert.equal(p['Total received'].number,0);assert.equal(p['Contract status'].select.name,'Not sent');assert.equal(p['Approved for contract distribution'].checkbox,false);assert.equal(p['Complimentary booking authorization'],undefined);assert.equal(p['Final project price'],undefined);
  res=await send();assert.equal(res.status,200);assert.equal(creates,1);
  res=await send('BOOKING_CANCELLED','2026-12-02T20:01:00Z','CANCELLED');assert.equal(res.status,200);assert.equal(p['Booking status'].select.name,'Canceled');
  await send();assert.equal(p['Booking status'].select.name,'Canceled');assert.equal(creates,1);
 }finally{globalThis.fetch=original;}
});

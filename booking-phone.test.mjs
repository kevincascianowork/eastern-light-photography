import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingPhone,bookingWebhook} from './booking-webhook.mjs';
import {createHmac} from 'node:crypto';

test('Cal native booking phone and attendee fallback are recognized',()=>{
 assert.equal(bookingPhone({responses:{attendeePhoneNumber:{value:'+1 631 555 0100'}}}),'+1 631 555 0100');
 assert.equal(bookingPhone({attendees:[{phoneNumber:'+16315550100'}]}),'+16315550100');
 for(const v of ['', 'invalid', '123', '1234567890123456', ['+16315550100']])assert.equal(bookingPhone({responses:{attendeePhoneNumber:{value:v}}}),null);
});
test('signed booking sync writes phone and preserves it when reschedule has none',async()=>{
 const prior=globalThis.fetch,env={CAL_WEBHOOK_SECRET:'synthetic-secret',NOTION_TOKEN:'mock'};
 let existing=null,patches=[];
 globalThis.fetch=async(url,opts)=>{
  const body=JSON.parse(opts.body);
  if(url.endsWith('/query'))return Response.json({results:existing?[existing]:[]});
  if(url.endsWith('/pages')){existing={id:'synthetic-project',properties:body.properties};return Response.json(existing)}
  if(url.endsWith('/pages/synthetic-project')){patches.push(body.properties);Object.assign(existing.properties,body.properties);return Response.json(existing)}
  throw Error('Unexpected mock request');
 };
 async function send(kind,stamp,phone){
  const p={uid:'synthetic-uid',type:'headshots',startTime:'2026-12-05T15:00:00Z',endTime:'2026-12-05T15:30:00Z',attendees:[{name:'Synthetic client',email:'client@example.com'}],...(phone?{responses:{attendeePhoneNumber:{value:phone}}}:{})};
  const body=JSON.stringify({triggerEvent:kind,createdAt:stamp,payload:p});
  return bookingWebhook(new Request('https://example.invalid/api/booking-webhook',{method:'POST',body,headers:{'X-Cal-Signature-256':createHmac('sha256',env.CAL_WEBHOOK_SECRET).update(body).digest('hex')}}),env);
 }
 try{
  assert.equal((await send('BOOKING_CREATED','2026-11-29T06:00:00Z','+16315550100')).status,200);
  assert.deepEqual(existing.properties['Client phone'],{phone_number:'+16315550100'});
  assert.equal((await send('BOOKING_RESCHEDULED','2026-11-29T06:01:00Z',null)).status,200);
  assert.equal('Client phone' in patches[0],false);
  assert.equal(existing.properties['Client phone'].phone_number,'+16315550100');
 }finally{globalThis.fetch=prior}
});

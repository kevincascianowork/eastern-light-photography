import test from 'node:test';
import assert from 'node:assert/strict';
import {standardContractDraft,issueBookingDiscount} from './booking-webhook.mjs';
test('published standard terms are draft-only and do not invent a location or deadline',()=>{
 const draft=standardContractDraft('headshots',{});
 assert.equal(draft['Final project price'].number,200);
 assert.match(draft.Deliverables.rich_text[0].text.content,/Two professionally retouched/);
 assert.equal(draft.Location,undefined);assert.equal(draft['Delivery timeframe'],undefined);
 assert.equal(standardContractDraft('headshots',{},true)['Final project price'],undefined);
 assert.equal(standardContractDraft('commercial-half-day',{})['Usage license'],undefined);
 assert.deepEqual(standardContractDraft('consultation',{}),{});
});
test('prebooking validation issues only a signed partial claim for the chosen service and email',async()=>{
 const env={CAL_WEBHOOK_SECRET:'test',CONFIRMATION_LIMIT:{limit:async()=>({success:true})},DISCOUNT_DB:{prepare:()=>({bind:()=>({first:async()=>({kind:'percent',value:1000})})})}};
 const req=new Request('https://example.test/api/booking-discount',{method:'POST',headers:{origin:'https://example.test'},body:JSON.stringify({code:'SAVE10',email:'person@example.com',session:'headshots'})});
 const res=await issueBookingDiscount(req,env);assert.equal(res.status,200);const d=await res.json();assert.equal(d.partial,true);const url=new URL(d.url);assert.equal(url.hostname,'cal.com');assert.equal(url.pathname,'/easternlightphoto/headshots');assert.match(url.searchParams.get('metadata[discountAuthorization]'),/\.[a-f0-9]{64}$/);assert.equal(url.searchParams.get('email'),'person@example.com');
});

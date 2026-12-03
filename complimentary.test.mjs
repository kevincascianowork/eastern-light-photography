import test from 'node:test';
import assert from 'node:assert/strict';
import {issueComplimentary,verifyComplimentary,isComplimentary,FAMILY_EVENT_ID,ComplimentaryAuthorizations,resolveComplimentary} from './complimentary.mjs';
import {discountTerms} from './discount-terms.mjs';
const env={CAL_WEBHOOK_SECRET:'local-only-test-key',CONFIRMATION_LIMIT:{limit:async()=>({success:true})}};
const request=(code,session='headshots',email='client@example.com')=>new Request('https://easternlightphoto.com/api/complimentary-code',{method:'POST',headers:{origin:'https://easternlightphoto.com','Content-Type':'application/json'},body:JSON.stringify({code,session,email})});
const t=x=>({rich_text:[{plain_text:x}]}),n=number=>({number}),date=start=>({date:{start}}),sel=name=>({select:{name}});
test('unknown codes fail without returning a calendar URL',async()=>{
 const r=await issueComplimentary(request('INVALID123'),env);assert.equal(r.status,400);assert.equal((await r.json()).url,undefined);
});
test('waiver record must be confirmed and have no paid funds or invoice artifacts',()=>{
 const p={'Booking UID':t('fixture'),'Complimentary booking authorization':t('cal-comp-v1:fixture'),'Complimentary approved on':date('2026-11-29T00:00:00Z'),'Payment status':sel('Not requested'),'Final project price':n(0),Deposit:n(0),'Total received':n(0),'Price before discount':n(200),'Discount amount':n(200),'Discount code':t('EXAMPLE100'),'Discount status':t('Applied'),'Discount terms':t('100% off agreed project total')};
 assert.equal(isComplimentary(p),true);assert.equal(discountTerms(p).valid,true);
 for(const patch of [{'Complimentary booking authorization':t('wrong')},{Deposit:n(50)},{'Total received':n(50)},{'Deposit paid on':date('2026-11-29')},{'Payment reference':t('pi_example')},{'Stripe invoice ID':t('in_example')},{'Discount amount':n(199)}])assert.equal(isComplimentary({...p,...patch}),false);
 assert.equal(discountTerms({...p,'Complimentary booking authorization':t('')}).valid,false);
});
test('configured private code: correct service, email, duration and tamper protection',{skip:!process.env.EASTERN_LIGHT_LOCAL_CODE},async()=>{
 const res=await issueComplimentary(request(process.env.EASTERN_LIGHT_LOCAL_CODE),env);assert.equal(res.status,200);
 const url=new URL((await res.json()).url),token=url.searchParams.get('booking-authorization');
 assert.equal(url.searchParams.get('duration'),'30');assert.equal(url.searchParams.get('metadata[bookingAuthorization]'),token);assert.equal(url.searchParams.get('email'),'client@example.com');
 const p={eventTypeId:FAMILY_EVENT_ID,startTime:'2026-12-05T15:00:00Z',endTime:'2026-12-05T15:30:00Z',attendees:[{email:'client@example.com'}],responses:{'booking-authorization':{value:token}}};
 assert.equal((await verifyComplimentary(p,env)).service,'headshots');
 const metadataOnly={...p,responses:undefined,metadata:{bookingAuthorization:token}};assert.equal((await verifyComplimentary(metadataOnly,env)).service,'headshots');
 assert.equal((await verifyComplimentary({...metadataOnly,responses:{'booking-authorization':{value:'invalid'}}},env)).service,'headshots');
 for(const altered of [{attendees:[{email:'another@example.com'}]},{endTime:'2026-12-05T16:00:00Z'},{eventTypeId:1},{metadata:{bookingAuthorization:token+'x'}}])assert.equal(await verifyComplimentary({...metadataOnly,...altered},env),null);
 for(const changed of [{attendees:[{email:'other@example.com'}]},{endTime:'2026-12-05T16:00:00Z'},{eventTypeId:1},{responses:{'booking-authorization':{value:token.slice(0,-1)+(token.endsWith('a')?'b':'a')}}}])assert.equal(await verifyComplimentary({...p,...changed},env),null);
 assert.equal(await verifyComplimentary(p,env,Date.now()+8*86400000),null);
});

test('approved booking uses server-side authorization even when Cal strips both transports',{skip:!process.env.EASTERN_LIGHT_LOCAL_CODE},async()=>{
 const objects=new Map();
 const namespace={idFromName:x=>x,get:id=>{
  if(!objects.has(id)){const values=new Map();const store={get:async k=>values.get(k),put:async(k,v)=>values.set(k,v),transaction:async f=>f(store),setAlarm:async()=>{},deleteAll:async()=>values.clear()};objects.set(id,new ComplimentaryAuthorizations({storage:store}));}
  return {fetch:(url,opts)=>objects.get(id).fetch(new Request(url,opts))};
 }};
 const e={...env,COMPLIMENTARY_AUTHORIZATIONS:namespace};
 const response=await issueComplimentary(request(process.env.EASTERN_LIGHT_LOCAL_CODE),e);assert.equal(response.status,200);
 const p={eventTypeId:FAMILY_EVENT_ID,uid:'approved-1',status:'ACCEPTED',startTime:'2026-12-05T15:00:00Z',endTime:'2026-12-05T15:30:00Z',attendees:[{email:'client@example.com'}]};
 assert.equal(await resolveComplimentary({...p,status:'PENDING'},e),null);
 assert.equal(await resolveComplimentary({...p,attendees:[{email:'other@example.com'}]},e),null);
 assert.equal(await resolveComplimentary({...p,endTime:'2026-12-05T16:00:00Z'},e),null);
 assert.equal((await resolveComplimentary(p,e)).service,'headshots');
 assert.equal((await resolveComplimentary(p,e)).service,'headshots');
 assert.equal(await resolveComplimentary({...p,uid:'different-uid'},e),null);
});

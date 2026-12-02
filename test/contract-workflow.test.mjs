import test from 'node:test';
import assert from 'node:assert/strict';
import {syncContracts,bookingWebhook} from '../booking-webhook.mjs';
import {issueComplimentary,FAMILY_EVENT_ID} from '../complimentary.mjs';
const rt=v=>({rich_text:[{text:{content:v}}]}),sel=name=>({select:{name}}),date=start=>({date:{start}});
const client='qa-client@example.invalid',sender='kevincasciano.work@gmail.com',now=Date.now();
const env={SIGNWELL_MODE:'live',SIGNWELL_API_KEY:'mock-only',NOTION_TOKEN:'mock-only',SIGNWELL_SENDER_EMAIL:sender,SIGNWELL_PHOTOGRAPHER_NAME:'QA Studio',SIGNWELL_AGREEMENT_APPROVED:'yes',SIGNWELL_LIVE_FROM:new Date(now-86400000).toISOString(),CAL_WEBHOOK_SECRET:'isolated-test-key',CONFIRMATION_LIMIT:{limit:async()=>({success:true})}};
test('isolated complimentary booking, approval, two signed roles and idempotent reconciliation',async()=>{
 const uid='qa-family-flow',row={id:crypto.randomUUID(),properties:{'Booking UID':rt(uid),'Booking status':sel('Confirmed'),'Client name':rt('QA Client'),'Client email':{email:client},'Session type':rt('Individual headshots'),'Shoot date':{date:{start:new Date(now+86400000).toISOString(),end:new Date(now+88200000).toISOString()}},'Final project price':{number:0},Deposit:{number:0},'Total received':{number:0},'Payment status':sel('Not requested'),'Price before discount':{number:200},'Discount amount':{number:200},'Discount code':rt('QA-WAIVER'),'Discount status':rt('Applied'),'Discount terms':rt('100% off agreed project total'),'Complimentary booking authorization':rt('cal-comp-v1:'+uid),'Complimentary approved on':date(new Date(now).toISOString()),'Contract status':sel('Not sent'),Location:rt('QA only'),'Scope of work':rt('QA headshot'),Deliverables:rt('QA image'),'Usage license':rt('QA use'),'Licensing restrictions':rt('No distribution'),'Delivery timeframe':rt('QA only'),'Special agreements':rt('Nonbinding isolated test'),'Approved for contract distribution':{checkbox:false}}};
 const original=globalThis.fetch;let doc,creates=0,sends=0,patches=0,signatures=new Set(),interrupt=true;
 try {
 globalThis.fetch=async(url,opts={})=>{
  const u=new URL(url),method=opts.method||'GET',body=opts.body?JSON.parse(opts.body):null;
  if(u.hostname==='api.notion.com'){
   if(u.pathname.endsWith('/query'))return Response.json({results:[row],has_more:false});
   assert.ok(u.pathname.endsWith('/pages/'+row.id));if(method==='PATCH'){Object.assign(row.properties,body.properties);patches++;}
   return Response.json(row);
  }
  assert.equal(u.hostname,'www.signwell.com','all provider requests isolated');
  if(method==='POST'&&u.pathname.endsWith('/documents')){creates++;assert.equal(body.recipients.length,2);assert.equal(body.recipients[0].email,client);assert.equal(body.recipients[1].email,sender);assert.equal(body.custom_requester_email,'kevin@easternlightphoto.com');assert.equal(body.custom_requester_name,'Eastern Light Photography');assert.match(body.message,/kevin@easternlightphoto\.com/);assert.ok(!body.message.includes(sender));assert.ok(body.files[0].file_base64);doc={...body,id:crypto.randomUUID(),status:'Draft'};if(interrupt)row.properties['Approved for contract distribution'].checkbox=false;return Response.json(doc);}
  assert.ok(doc);if(method==='POST'&&u.pathname.endsWith('/send')){sends++;assert.equal(body.custom_requester_email,'kevin@easternlightphoto.com');assert.match(body.message,/kevin@easternlightphoto\.com/);assert.ok(!body.message.includes(sender));doc.status='Sent';}
  return Response.json(doc);
 };
 const state=()=>row.properties['Contract status'].select.name;
 await syncContracts(env,now);assert.equal(creates,0);assert.equal(state(),'Not sent');
 row.properties['Approved for contract distribution'].checkbox=true;
 await syncContracts(env,now);assert.equal(creates,1);assert.equal(sends,0);assert.match(row.properties['Contract automation note'].rich_text[0].text.content,/draft predates approval/);
 row.properties['Approved for contract distribution'].checkbox=true;interrupt=false;
 const metadata=doc.metadata;doc.metadata={...metadata,agreement_version:'obsolete'};await syncContracts(env,now);assert.equal(sends,0);
 doc.metadata=metadata;doc.test_mode=true;await syncContracts(env,now);assert.equal(sends,0);
 doc.test_mode=false;await syncContracts(env,now);assert.equal(creates,1);assert.equal(sends,1);assert.equal(state(),'Sent');
 await syncContracts(env,now);assert.equal(sends,1);
 const sign=id=>{signatures.add(id);doc.status=signatures.size===2?'Completed':'Pending';};
 sign('1');await syncContracts(env,now);assert.equal(state(),'Sent');
 sign('2');const recipients=doc.recipients;doc.recipients=[recipients[0],{...recipients[1],email:'wrong@example.invalid'}];
 await syncContracts(env,now);assert.equal(state(),'Sent');assert.match(row.properties['Contract automation note'].rich_text[0].text.content,/unexpected recipients/);
 doc.recipients=recipients;doc.test_mode=true;await syncContracts(env,now);assert.equal(state(),'Sent');
 doc.test_mode=false;doc.completed_at=new Date(now+1000).toISOString();await syncContracts(env,now);assert.equal(state(),'Signed');
 const before=patches;await syncContracts(env,now);assert.equal(patches,before);assert.equal(creates,1);assert.equal(sends,1);
 assert.equal(row.properties['Total received'].number,0);assert.equal(row.properties['Payment status'].select.name,'Not requested');
 }finally{globalThis.fetch=original;}
});

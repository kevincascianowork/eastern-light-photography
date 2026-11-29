import test from 'node:test';
import assert from 'node:assert/strict';
import {isComplimentary,signedComplimentary} from '../complimentary.mjs';
import {canPrepare,canProof} from '../worker.mjs';
const t=v=>({rich_text:[{plain_text:v}]}),n=number=>({number}),sel=name=>({select:{name}});
test('only authorized zero-balance records qualify; signed agreement fingerprint is required',async()=>{
 const p={'Booking UID':t('fixture'),'Complimentary booking authorization':t('cal-comp-v1:fixture'),'Complimentary approved on':{date:{start:'2026-11-29T00:00:00Z'}},'Payment status':sel('Not requested'),'Final project price':n(0),Deposit:n(0),'Total received':n(0),'Price before discount':n(200),'Discount amount':n(200),'Discount code':t('EXAMPLE100'),'Discount status':t('Applied'),'Discount terms':t('100% off agreed project total'),'Client name':t('Example Client'),'Client email':{email:'client@example.com'},'Session type':t('Individual headshots'),'Shoot date':{date:{start:'2026-12-05T15:00:00Z',end:'2026-12-05T15:30:00Z'}},'Contract status':sel('Signed'),'Contract document ID':t('example'), 'Contract signed':{date:{start:'2026-11-30T00:00:00Z'}}};
 const fields={'Location':'location','Scope of work':'scope','Deliverables':'deliverables','Usage license':'usage_license','Licensing restrictions':'license_restrictions','Delivery timeframe':'delivery_timeframe','Special agreements':'special_agreements'};
 const terms={};for(const [name,k] of Object.entries(fields)){p[name]=t('Agreed');terms[k]='Agreed';}
 const data=JSON.stringify(['2026-11-28-v3','fixture','Example Client','client@example.com','Individual headshots','2026-12-05T15:00:00.000Z','2026-12-05T15:30:00.000Z',0,0,0,terms,{code:'EXAMPLE100',terms:'100% off agreed project total',before:200,amount:200}]);
 p['Contract booking fingerprint']=t('v3:'+Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))).toString('hex'));
 assert.equal(isComplimentary(p),true);assert.equal(await signedComplimentary(p),true);
 assert.equal(await signedComplimentary({...p,Location:t('Changed')}),false);
 assert.equal(await signedComplimentary({...p,'Contract status':sel('Sent')}),false);
 const model={properties:p,booking:'Confirmed',contract:'Signed',payment:'Not requested',date:'2026-12-05T15:00:00Z',received:0};
 assert.equal(canPrepare(model,Date.parse('2026-11-29')),true);assert.equal(canProof(model),true);
 assert.equal(canProof({...model,properties:{...p,'Complimentary booking authorization':t('')}}),false);
});

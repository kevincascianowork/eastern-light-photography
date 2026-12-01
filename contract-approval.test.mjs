import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalGate,finalContractData,finalFingerprint,sendBlocked} from './booking-webhook.mjs';
const rt=s=>({rich_text:[{text:{content:s}}]});
const select=name=>({select:{name}});
const num=number=>({number});
const check=checkbox=>({checkbox});
const A='Approved for contract distribution',H='Contract approval fingerprint',D='Contract approval date';
const p={'Booking UID':rt('booking-1'),'Booking status':select('Confirmed'),'Contract status':select('Not sent'),'Client name':rt('Synthetic client'),'Client email':{email:'client@example.com'},'Session type':rt('Individual headshots'),'Shoot date':{date:{start:'2026-12-05T10:00:00Z',end:'2026-12-05T10:30:00Z'}},'Payment status':select('Deposit paid'),Quote:num(200),'Final project price':num(200),Deposit:num(50),'Total received':num(50),Location:rt('Studio'),'Scope of work':rt('Headshots'),Deliverables:rt('Two images'),'Usage license':rt('Personal'),'Licensing restrictions':rt('None'),'Delivery timeframe':rt('Same day'),'Special agreements':rt('None'),[A]:check(true),[H]:rt('old-staged-hash')};
test('first valid approval stages latest terms without resetting checkbox; subsequent edits invalidate bound approval',async()=>{
 const row={id:'synthetic',properties:structuredClone(p)},writes=[];
 const saved=globalThis.fetch;
 globalThis.fetch=async(url,o)=>{if(o.method==='PATCH'){const body=JSON.parse(o.body);writes.push(body.properties);Object.assign(row.properties,body.properties)}return Response.json(row)};
 try {
 const approved=await approvalGate({NOTION_TOKEN:'mock'},row,finalContractData(row.properties),Date.now());
 assert.ok(approved);assert.equal(row.properties[A].checkbox,true);assert.equal(writes[0][A],undefined);
 assert.equal(row.properties[H].rich_text[0].text.content,await finalFingerprint(approved));assert.ok(row.properties[D].date);
 row.properties.Location=rt('Different studio');
 assert.equal(await approvalGate({NOTION_TOKEN:'mock'},row,finalContractData(row.properties),Date.now()),false);assert.equal(row.properties[A].checkbox,false);
 row.properties[A]=check(true);
 assert.ok(await approvalGate({NOTION_TOKEN:'mock'},row,finalContractData(row.properties),Date.now()));assert.equal(row.properties[A].checkbox,true);
 row.properties[A]=check(false);await approvalGate({NOTION_TOKEN:'mock'},row,finalContractData(row.properties),Date.now());assert.equal(writes.at(-1)[A],undefined);
 row.properties[A]=check(true);row.properties.Location=rt('');assert.equal(await approvalGate({NOTION_TOKEN:'mock'},row,null,Date.now()),false);assert.equal(row.properties[A].checkbox,false);
 }finally{globalThis.fetch=saved}
});
test('send retry only after cooldown, exactly once, never legacy ambiguous or review lock',()=>{
 const now=1000000;
 assert.equal(sendBlocked('Sending: attempt 1 at '+(now-1000),now),true);
 assert.equal(sendBlocked('Sending: attempt 1 at '+(now-121000),now),false);
 assert.equal(sendBlocked('Sending: attempt 2 at '+(now-121000),now),true);
 assert.equal(sendBlocked('Sending: review if this remains unchanged.',now),true);
 assert.equal(sendBlocked('REVIEW REQUIRED: unknown',now),true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {syncInquiryClient,upsertClient,syncInquiryClients} from './booking-webhook.mjs';
test('inquiry recovery creates prospects, reuses clients and preserves populated contact data',async()=>{
 const old=globalThis.fetch,env={NOTION_TOKEN:'mock'},clients=[], inquiries=[];
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const row={id:id(1),properties:{Name:{title:[{plain_text:'Example Person'}]},Message:{rich_text:[{plain_text:'I need professional headshots for my team.'}]},Email:{email:'Example@EXAMPLE.COM'},Phone:{phone_number:'+16315550101'},'CRM synced':{checkbox:false}}};
 inquiries.push(row);
 globalThis.fetch=async(url,opts)=>{
  const body=opts.body?JSON.parse(opts.body):null;
  if(url.endsWith('/query')){
   if(url.includes('426985ec-6c41-8123-a0da-000b606f3c2f')){
    const f=body.filter.or?.[0]||body.filter;
    return Response.json({results:clients.filter(c=>c.properties.Email.email.toLowerCase()===f.email.equals.toLowerCase())});
   }
   return Response.json({results:inquiries.filter(x=>!x.properties['CRM synced'].checkbox)});
  }
  if(url.endsWith('/pages')){const c={id:id(10+clients.length),properties:body.properties};clients.push(c);return Response.json(c)}
  const target=[...inquiries,...clients].find(x=>url.endsWith('/'+x.id));
  if(!target)throw Error('Unexpected request');
  Object.assign(target.properties,body.properties);return Response.json(target);
 };
 try{
  await syncInquiryClients(env);assert.equal(clients.length,1);assert.equal(row.properties['CRM synced'].checkbox,true);
  assert.equal(clients[0].properties.Relationship.select.name,'Prospect');
  await upsertClient(env,{name:'Example Person',email:'example@example.com',phone:'+16315550199',relationship:'Active'});
  assert.equal(clients.length,1);assert.equal(clients[0].properties.Relationship.select.name,'Active');
  assert.equal(clients[0].properties.Phone.phone_number,'+16315550101');
  const second={...row,id:id(2),properties:{...row.properties,'CRM synced':{checkbox:false}}};inquiries.push(second);await syncInquiryClient(env,second);assert.equal(second.properties['CRM synced'].checkbox,true);
  assert.equal(clients.length,1);assert.equal(clients[0].properties.Relationship.select.name,'Active');
 }finally{globalThis.fetch=old}
});

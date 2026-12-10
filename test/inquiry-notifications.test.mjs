import test from 'node:test';
import assert from 'node:assert/strict';
import {notifyInquiry,pollInquiryNotifications} from '../inquiry-notifications.mjs';
const id='42a985ec-6c41-81fb-83a6-c14ccc31a0a5';
const rich=s=>({rich_text:[{text:{content:s}}]});
const now=Date.parse('2026-12-02T17:00:00Z');
const make=()=>({id,properties:{Name:{title:[{plain_text:'Test Client'}]},Email:{email:'test@example.com'},Message:rich('Test'),Service:{select:{name:'Other'}},Status:{select:{name:'New'}}}});
const env={NOTION_TOKEN:'fake',RESEND_API_KEY:'fake',CONFIRMATION_LIMIT:{limit:async()=>({success:true})}};
const template=()=>({text:'Branded',html:'<p>Branded</p>'});
const classify=()=> 'qualified';
test('qualified-only intake, retry backoff, and durable acknowledgment receipts',async()=>{
 const original=globalThis.fetch, row=make(), sent=[], keys=[], patches=[];let fail=true;
 globalThis.fetch=async (url,opt)=>{
  const body=JSON.parse(opt.body);
  if(url.endsWith('/query')){assert.equal(body.filter.and[0].timestamp,'created_time');return Response.json({results:[row],has_more:false});}
  if(url.includes('api.notion.com')){Object.assign(row.properties,body.properties);patches.push(body.properties);return Response.json({});}
  sent.push(body);keys.push(opt.headers['Idempotency-Key']);
  if(body.to[0]==='test@example.com'&&fail)return new Response('',{status:429,headers:{'Retry-After':'600'}});
  return Response.json({id:'receipt-'+body.to[0]});
 };
 try{
  await pollInquiryNotifications(env,template,classify,now);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to[0],'test@example.com');
  assert.equal(sent[0].reply_to,'inquiry@easternlightphoto.com');
  assert.ok(!row.properties['Studio notification ID']);
  assert.match(row.properties['Inquiry email error'].rich_text[0].text.content,/429/);
  fail=false;
  await notifyInquiry(env,row,template,classify,now+5*60000);
  assert.equal(sent.length,1);
  await notifyInquiry(env,row,template,classify,now+10*60000);
  assert.equal(sent.length,2);
  assert.equal(keys[0],keys[1]);
  assert.ok(row.properties['Acknowledgment ID']);
  assert.deepEqual(row.properties['Inquiry email error'].rich_text,[]);
  await notifyInquiry(env,row,template,classify,now+11*60000);
  assert.equal(sent.length,2);
  row.properties=make().properties;
  await notifyInquiry(env,row,template,()=> 'review',now);
  assert.equal(sent.length,2);
  assert.match(row.properties['Inquiry email error'].rich_text[0].text.content,/Review inquiry in Notion/);
  row.properties=make().properties;
  await notifyInquiry(env,row,template,()=> 'solicitation',now);
  assert.equal(row.properties.Solicitation.checkbox,true);
  row.properties=make().properties;
  row.properties['Inquiry email attempt']={date:{start:new Date(now-24*3600000).toISOString()}};
  await notifyInquiry(env,row,template,classify,now);
  assert.equal(sent.length,2);
  assert.match(row.properties['Inquiry email error'].rich_text[0].text.content,/expired/);
 }finally{globalThis.fetch=original;}
});

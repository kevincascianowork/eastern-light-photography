import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
test('optional phone placeholders, real numbers and actionable invalid-phone error',async()=>{
 const prev=globalThis.fetch, saved=[];
 globalThis.fetch=async(url,opts)=>{
  assert.equal(url,'https://api.notion.com/v1/pages');
  saved.push(JSON.parse(opts.body).properties);
  return Response.json({id:'mock',properties:{}});
 };
 const env={NOTION_TOKEN:'mock',NOTION_DATA_SOURCE_ID:'mock'};
 const ctx={waitUntil(){}};
 async function submit(phone,name='Test'){
  const form=new FormData();
  for(const [k,v] of Object.entries({name,email:'test@example.com',service:'Commercial Photography',message:'Branding test',phone}))form.set(k,v);
  return worker.fetch(new Request('https://easternlightphoto.com/api/inquiry',{method:'POST',body:form}),env,ctx);
 }
 try{
  for(const phone of ['','na','N/A','none','not applicable','-']){
   const r=await submit(phone);assert.equal(r.status,200);assert.equal(saved.at(-1).Phone,undefined);
  }
  assert.equal((await submit('(631) 555-0123')).status,200);
  assert.equal(saved.at(-1).Phone.phone_number,'(631) 555-0123');
  const n=saved.length,r=await submit('abc');assert.equal(r.status,400);
  assert.equal((await r.json()).code,'INVALID_PHONE');assert.equal(saved.length,n);
  assert.equal((await submit('541137541','Robertedger')).status,400);
  assert.equal(saved.length,n);
  assert.equal((await submit('(631) 555-0123','Robertedger')).status,200);
 }finally{globalThis.fetch=prev;}
});

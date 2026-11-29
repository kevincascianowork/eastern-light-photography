// Final balance invoicing — live-only; explicitly enabled by server-side secrets and flag.
import {finalContractData,finalFingerprint} from './booking-webhook.mjs';
const DS='426985ec-6c41-81a6-906a-000b5934bc6c';
const rt=v=>({rich_text:[{text:{content:String(v).slice(0,1500)}}]});
const text=p=>p?.rich_text?.map(x=>x.plain_text??x.text?.content??'').join('')||'';
const sel=name=>({select:{name}});
const num=number=>({number});
const cents=n=>Number.isFinite(n)&&Math.abs(n*100-Math.round(n*100))<1e-6?Math.round(n*100):NaN;
const note=p=>text(p['Invoice automation note']);
const idOf=p=>text(p['Stripe invoice ID']);
const internal=p=>/^internal/i.test(text(p['Booking UID']))||/^INTERNAL|^TEST(?:\b|\s|—)/i.test(text(p['Session type']))||/^TEST(?:\b|\s|—)/i.test(p.Project?.title?.map(x=>x.plain_text??x.text?.content??'').join('')||'');
const active=env=>env.STRIPE_FINAL_INVOICE_ENABLED==='yes'&&/^rk_live_/.test(env.STRIPE_BALANCE_API_KEY||'')&&Boolean(env.STRIPE_BALANCE_WEBHOOK_SECRET&&env.NOTION_TOKEN);
const response=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const invoiceId=v=>typeof v==='string'&&/^in_[a-zA-Z0-9]+$/.test(v);
async function notion(env,path,method='GET',body){
 const r=await fetch('https://api.notion.com/v1/'+path,{method,headers:{Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Notion status '+r.status);
 return r.json();
}
const patch=(env,row,properties)=>notion(env,'pages/'+row.id,'PATCH',{properties});
class StripeClient{
 constructor(key){this.key=key;}
 async request(path,method='GET',params={},idempotency){
  const headers={Authorization:'Bearer '+this.key,'Stripe-Version':'2026-11-18.endive','Content-Type':'application/x-www-form-urlencoded'};
  if(idempotency)headers['Idempotency-Key']=idempotency;
  const r=await fetch('https://api.stripe.com/v1/'+path,{method,headers,...(method==='POST'?{body:new URLSearchParams(params)}:{}),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Stripe status '+r.status);
  return r.json();
 }
}
export function eligible(row,now=Date.now()){
 const p=row.properties||{},final=cents(p['Final project price']?.number),paid=cents(p['Total received']?.number),dep=cents(p.Deposit?.number);
 const email=p['Client email']?.email;
 return !row.archived&&!row.in_trash&&!internal(p)&&p['Approved for balance invoice']?.checkbox===true&&p['Gallery ready']?.checkbox===true&&p['Digital-only delivery confirmed']?.checkbox===true&&p['Contract status']?.select?.name==='Signed'&&['Confirmed','Rescheduled'].includes(p['Booking status']?.select?.name)&&['Shot','Editing'].includes(p.Stage?.select?.name)&&p['Payment status']?.select?.name==='Deposit paid'&&Number.isFinite(final)&&Number.isFinite(paid)&&Number.isFinite(dep)&&dep>0&&paid>=dep&&final>paid&&Date.parse(p['Shoot date']?.date?.end)<=now&&typeof email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&Boolean(text(p['Contract document ID']))&&Boolean(text(p['Booking UID']));
}
async function verifiedContract(row){
 const d=finalContractData(row.properties);
 return Boolean(d&&text(row.properties['Contract booking fingerprint'])===await finalFingerprint(d));
}
function metadata(row,amount,base,total){
 return {'metadata[workflow]':'lipc_balance_v1','metadata[notion_page_id]':row.id,'metadata[booking_uid]':text(row.properties['Booking UID']),'metadata[balance_cents]':String(amount),'metadata[base_cents]':String(base),'metadata[final_cents]':String(total)};
}
function matchInvoice(invoice,row){
 const p=row.properties,m=invoice.metadata||{};
 return invoice.livemode===true&&invoice.id===idOf(p)&&m.workflow==='lipc_balance_v1'&&m.notion_page_id===row.id&&m.booking_uid===text(p['Booking UID'])&&m.balance_cents===String(cents(p['Balance invoiced']?.number))&&m.base_cents===String(cents(p['Invoice base received']?.number))&&m.final_cents===String(cents(p['Final project price']?.number))&&invoice.currency==='usd';
}
async function reconcile(env,row,invoice){
 const p=row.properties;
 if(internal(p)||!matchInvoice(invoice,row))return;
 const amount=cents(p['Balance invoiced']?.number),base=cents(p['Invoice base received']?.number),total=cents(p['Final project price']?.number),received=cents(p['Total received']?.number);
 if(invoice.status==='paid'&&invoice.amount_paid===amount&&invoice.amount_paid_out_of_band===0&&invoice.amount_remaining===0&&invoice.total===amount&&base+amount===total&&(received===base||received===total)&&p['Payment status']?.select?.name!=='Refunded'){
  // This is a confirmed invoice payment, not proof of bank payout or absence of later refunds.
  if(received===base||p['Payment status']?.select?.name!=='Paid in full')await patch(env,row,{'Total received':num(total/100),'Payment status':sel('Paid in full'),'Invoice automation note':rt('Stripe balance paid. Reconcile fees, refunds and disputes before gallery release.'),'Approved for balance invoice':{checkbox:false}});
 }else if(['void','uncollectible'].includes(invoice.status)){
  await patch(env,row,{'Invoice automation note':rt('REVIEW REQUIRED: Stripe invoice '+invoice.status+'. Do not create a replacement until reconciled.'),'Approved for balance invoice':{checkbox:false}});
 }else if(invoice.status==='paid'){
  await patch(env,row,{'Invoice automation note':rt('REVIEW REQUIRED: paid invoice does not match current project amount or payment record. Do not release gallery.')});
 }
}
async function createAndSend(env,stripe,row,now){
 let p=row.properties;
 if(!eligible(row,now)||idOf(p)||note(p)||p['Invoice link']?.url||!await verifiedContract(row))return;
 const base=cents(p['Total received'].number),total=cents(p['Final project price'].number),amount=total-base;
 const token='lipc-balance-'+row.id;
 const fresh=await notion(env,'pages/'+row.id);
 if(!eligible(fresh,now)||idOf(fresh.properties)||note(fresh.properties)||fresh.properties['Invoice link']?.url||!await verifiedContract(fresh)||cents(fresh.properties['Total received'].number)!==base||cents(fresh.properties['Final project price'].number)!==total)return;
 await patch(env,fresh,{'Invoice automation note':rt('Creating balance invoice — if unchanged, inspect Stripe before retrying.'),'Balance invoiced':num(amount/100),'Invoice base received':num(base/100)});
 const meta=metadata(fresh,amount,base,total);
 const customer=await stripe.request('customers','POST',{email:p['Client email'].email,name:text(p['Client name']),...meta},token+'-customer');
 if(customer.livemode!==true||!/^cus_[a-zA-Z0-9]+$/.test(customer.id||''))throw Error('Unexpected Stripe customer');
 const inv=await stripe.request('invoices','POST',{customer:customer.id,collection_method:'send_invoice',days_until_due:'7',auto_advance:'false',pending_invoice_items_behavior:'exclude','automatic_tax[enabled]':'false',description:'Photography services — remaining balance after deposit. Final images are delivered after payment.',...meta},token+'-invoice');
 if(inv.livemode!==true||!invoiceId(inv.id)||inv.status!=='draft')throw Error('Unexpected Stripe invoice');
 await patch(env,fresh,{'Stripe invoice ID':rt(inv.id),'Invoice automation note':rt('Draft created — preparing balance line item.')});
 await stripe.request('invoiceitems','POST',{customer:customer.id,invoice:inv.id,currency:'usd',amount:String(amount),description:'Remaining balance (agreed total $'+(total/100).toFixed(2)+' less payments received $'+(base/100).toFixed(2)+')',...meta},token+'-item');
 const check=await notion(env,'pages/'+row.id);
 if(!eligible(check,now)||!await verifiedContract(check)||idOf(check.properties)!==inv.id||cents(check.properties['Total received']?.number)!==base||cents(check.properties['Final project price']?.number)!==total)throw Error('Project changed before send');
 const draft=await stripe.request('invoices/'+inv.id);
 if(!matchInvoice(draft,check)||draft.status!=='draft'||draft.total!==amount||draft.amount_due!==amount||draft.collection_method!=='send_invoice')throw Error('Draft does not match approved balance');
 const final=await stripe.request('invoices/'+inv.id+'/finalize','POST',{auto_advance:'false'},token+'-finalize');
 if(!matchInvoice(final,check)||final.status!=='open'||final.amount_due!==amount||!final.hosted_invoice_url)throw Error('Final invoice mismatch');
 await patch(env,check,{'Invoice link':{url:final.hosted_invoice_url},'Invoice automation note':rt('Sending balance invoice — if unchanged, inspect Stripe before retrying.')});
 const beforeSend=await notion(env,'pages/'+row.id);
 if(!eligible(beforeSend,now)||!await verifiedContract(beforeSend)||!matchInvoice(final,beforeSend))throw Error('Approval or amount changed before send');
 await stripe.request('invoices/'+inv.id+'/send','POST',{},token+'-send');
 await patch(env,check,{'Invoice automation note':rt('Balance invoice sent; awaiting Stripe payment.')});
}
export async function syncBalanceInvoices(env,now=Date.now()){
 if(!active(env))return;
 const stripe=new StripeClient(env.STRIPE_BALANCE_API_KEY);
 let cursor;
 do{
  const result=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{and:[{property:'Approved for balance invoice',checkbox:{equals:true}},{property:'Stripe invoice ID',rich_text:{is_empty:true}}]},page_size:20,...(cursor?{start_cursor:cursor}:{})});
  for(const row of result.results){
   try{await createAndSend(env,stripe,row,now);}
   catch(e){console.error('Balance invoice processing failed',e.message?.startsWith('Stripe status')?e.message:'review required');try{await patch(env,row,{'Invoice automation note':rt('REVIEW REQUIRED: inspect Stripe draft/invoice before retrying. Automatic retry blocked.'),'Approved for balance invoice':{checkbox:false}});}catch{}}
  }
  cursor=result.has_more?result.next_cursor:null;
 }while(cursor);
}

// Poll existing invoices without creating, sending, charging or changing payment
// status. A missed webhook or later credit note becomes an owner-visible exception.
export function invoiceReconciliationIssue(row,invoice){
 const p=row.properties||{};
 if(internal(p)||!matchInvoice(invoice,row))return 'Invoice identity or amount metadata mismatch.';
 const amount=cents(p['Balance invoiced']?.number);
 if(!Number.isFinite(amount)||invoice.total!==amount)return 'Invoice total differs from the approved balance.';
 if((invoice.pre_payment_credit_notes_amount||0)>0||(invoice.post_payment_credit_notes_amount||0)>0)return 'Stripe credit note found; reconcile before delivery.';
 if(['void','uncollectible'].includes(invoice.status))return 'Stripe invoice '+invoice.status+'; reconcile before creating a replacement.';
 if(invoice.status==='paid'){
  if(invoice.amount_paid!==amount||invoice.amount_remaining!==0||invoice.amount_paid_out_of_band!==0)return 'Paid invoice has an unexpected payment amount or out-of-band payment.';
  if(p['Payment status']?.select?.name!=='Paid in full')return 'Stripe invoice paid but Notion payment status differs; verify charge, refunds and disputes before updating.';
 }else if(p['Payment status']?.select?.name==='Paid in full')return 'Notion indicates paid in full but Stripe invoice is not paid.';
 return '';
}
export async function auditBalanceInvoices(env,now=Date.now()){
 if(!active(env))return;
 const stripe=new StripeClient(env.STRIPE_BALANCE_API_KEY);let cursor;
 do{
  const result=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{property:'Stripe invoice ID',rich_text:{is_not_empty:true}},page_size:20,...(cursor?{start_cursor:cursor}:{})});
  for(const row of result.results){
   if(row.archived||row.in_trash||internal(row.properties)||!invoiceId(idOf(row.properties)))continue;
   try{
    const invoice=await stripe.request('invoices/'+idOf(row.properties));
    const issue=invoiceReconciliationIssue(row,invoice);
    if(issue){const message='REVIEW REQUIRED: '+issue;
     // Preserve pre-existing review instructions, particularly ambiguous send outcomes.
     if(!note(row.properties).startsWith('REVIEW REQUIRED'))await patch(env,row,{'Invoice automation note':rt(message)});
    }
   }catch(e){console.error('Invoice reconciliation unavailable',e.message?.startsWith('Stripe status')?e.message:'provider or Notion error');}
  }
  cursor=result.has_more?result.next_cursor:null;
 }while(cursor);
}

export async function verifyStripeSignature(raw,header,secret,now=Date.now()){
 const pieces=String(header||'').split(',');const t=pieces.find(x=>x.startsWith('t='))?.slice(2);
 if(!/^\d+$/.test(t||'')||Math.abs(Math.floor(now/1000)-Number(t))>300)return false;
 const signatures=pieces.filter(x=>/^v1=[0-9a-f]{64}$/i.test(x)).map(x=>x.slice(3));
 if(!signatures.length)return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const data=new TextEncoder().encode(t+'.'+raw);
 for(const s of signatures)if(await crypto.subtle.verify('HMAC',key,Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),data))return true;
 return false;
}
export async function stripeBalanceWebhook(request,env){
 if(request.method!=='POST')return response({ok:false},405);
 if(!active(env))return response({ok:false},503);
 try{
  const raw=await request.text();if(raw.length>1000000)return response({ok:false},413);
  if(!await verifyStripeSignature(raw,request.headers.get('Stripe-Signature'),env.STRIPE_BALANCE_WEBHOOK_SECRET))return response({ok:false},400);
  const event=JSON.parse(raw),object=event.data?.object;
  if(event.livemode!==true)return response({ok:true,ignored:true});
  if(!['invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible','credit_note.created'].includes(event.type))return response({ok:true,ignored:true});
  const id=event.type==='credit_note.created'?object?.invoice:object?.id;
  if(!invoiceId(id))return response({ok:true,ignored:true});
  const stripe=new StripeClient(env.STRIPE_BALANCE_API_KEY),invoice=await stripe.request('invoices/'+id),m=invoice.metadata||{};
  if(m.workflow!=='lipc_balance_v1'||!uuid(m.notion_page_id))return response({ok:true,ignored:true});
  const row=await notion(env,'pages/'+m.notion_page_id);
  if(row.archived||row.in_trash||internal(row.properties)||!matchInvoice(invoice,row))return response({ok:true,ignored:true});
  if(event.type==='credit_note.created'||event.type==='invoice.payment_failed'){
   await patch(env,row,{'Invoice automation note':rt('REVIEW REQUIRED: '+event.type+'; reconcile before gallery release.')});
  }else await reconcile(env,row,invoice);
  return response({ok:true});
 }catch(e){console.error('Balance webhook failed',e.message?.startsWith('Stripe status')?e.message:'processing error');return response({ok:false},502);}
}


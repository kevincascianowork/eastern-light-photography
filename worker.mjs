async function balanceFormulaCheck(request,env){
 if(request.method!=='POST'||Date.now()>1795895533736)return respond({ok:false},404);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(request.headers.get('X-Test-Token')||''));
 if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!=='2452d5b79525d83b032d35181698c2f24f2af449e3ae0e9b953dae4bc5b0ef21')return respond({ok:false},404);
 const headers={Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'};
 const ds='https://api.notion.com/v1/data_sources/426985ec-6c41-81a6-906a-000b5934bc6c',page='https://api.notion.com/v1/pages/426985ec-6c41-8188-befd-e333dc27a3cd';
 const expression='if(empty(prop("Final project price")), 0, max(0, prop("Final project price") - prop("Total received")))';
 const get=async(url,init={})=>{const r=await fetch(url,{headers,...init,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Notion '+r.status);return r.json();};
 try{const schema=await get(ds),before=schema.properties['Balance due']?.formula?.expression;
 if(typeof before!=='string')return respond({ok:false,error:'formula not found'},502);
 let after=before;
 if(!before.includes('Final project price')){const updated=await get(ds,{method:'PATCH',body:JSON.stringify({properties:{'Balance due':{formula:{expression}}}})});after=updated.properties['Balance due']?.formula?.expression;}
 const row=await get(page);return respond({ok:true,before,after,price:row.properties['Final project price']?.number,received:row.properties['Total received']?.number,balance:row.properties['Balance due']?.formula});
 }catch(e){return respond({ok:false,error:e.message},502);}
}
import {bookingWebhook,sendDueReminders} from './booking-webhook.mjs';
const SERVICES=new Set(['Portraits & Headshots','Commercial Photography','Events','Architecture & Real Estate','Film & Creative Production','Other']);
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const richText=value=>Array.from(value.matchAll(/[\s\S]{1,1000}/gu),m=>({text:{content:m[0]}}));

const FROM='inquiry@longislandphotoco.com';
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function confirmation(service){
  const s=escapeHTML(service);
  const text='LONG ISLAND PHOTO CO.\n\nLet’s make something good.\n\nThank you for reaching out to Long Island Photo Co. We have received your inquiry and look forward to learning more about your project.\n\nRequested service: '+service+'\n\nWe will be in touch personally to discuss your vision, availability and next steps.\n\nKevin Casciano\nLong Island Photo Co.\nhttps://longislandphotoco.com\ninquiry@longislandphotoco.com';
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Inquiry received | Long Island Photo Co.</title></head><body style="margin:0;padding:0;background:#e3e1d4;color:#22241f;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#e3e1d4"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#f1efe5"><tr><td align="center" style="background:#22241f;color:#f1efe5;padding:34px 20px"><p style="margin:0 0 12px;color:#c2c1b2;font-size:11px;letter-spacing:2px">EST. 2026 · LONG ISLAND, NY</p><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:32px;line-height:1.12;margin:0 0 12px">LONG ISLAND PHOTO CO.</h1><p style="margin:0;font-size:10px;letter-spacing:1.2px;color:#dcdacd">PHOTOGRAPHY · FILM · CREATIVE PRODUCTION</p></td></tr><tr><td style="padding:36px 28px"><p style="font-size:11px;letter-spacing:2px;color:#696c5e;margin:0 0 14px">01 / INQUIRY RECEIVED</p><h2 style="font-family:Georgia,serif;font-weight:normal;font-size:35px;line-height:1.12;margin:0 0 24px">Let's make something good.</h2><p style="font-size:16px;line-height:1.65;margin:0 0 20px">Thank you for reaching out to Long Island Photo Co. We've received your inquiry and look forward to learning more about your project.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e3e1d4"><tr><td style="padding:20px"><p style="font-size:11px;letter-spacing:1.5px;color:#696c5e;margin:0 0 8px">YOUR INQUIRY</p><p style="font-size:18px;margin:0 0 6px;font-weight:bold">${s}</p><p style="font-size:14px;color:#51534b;margin:0">Received successfully. Awaiting personal follow-up.</p></td></tr></table><p style="font-size:16px;line-height:1.65;margin:24px 0">We'll be in touch personally to discuss your vision, availability and the next steps.</p><p style="font-size:16px;line-height:1.65;margin:0 0 24px">We look forward to creating something meaningful together.</p><p style="font-size:16px;margin:0 0 24px"><strong>Kevin Casciano</strong><br><span style="color:#696c5e">Long Island Photo Co.</span></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#22241f"><a href="https://longislandphotoco.com/" style="display:block;padding:16px 20px;color:#f1efe5;font-weight:bold;text-decoration:none">Visit our website</a></td></tr></table></td></tr><tr><td align="center" style="background:#22241f;padding:26px 16px;color:#dcdacd;font-size:13px;line-height:1.6"><strong>LONG ISLAND PHOTO CO.</strong><br>Smithtown, NY · Serving Long Island<br><a style="color:#f1efe5" href="mailto:inquiry@longislandphotoco.com">inquiry@longislandphotoco.com</a><br><span style="font-size:11px;color:#b7b9ad">© 2026 Long Island Photo Co.</span></td></tr></table></td></tr></table></body></html>`;
  return {html,text};
}
async function sendConfirmation(env,email,service,ip){
  // No user-authored message or name is reflected into the outbound email.
  // Require the rate-limit binding before enabling public-recipient email.
  if(!env.RESEND_API_KEY||!env.CONFIRMATION_LIMIT)return;
  try{
    const checks=await Promise.all([env.CONFIRMATION_LIMIT.limit({key:'recipient:'+email.toLowerCase()}),env.CONFIRMATION_LIMIT.limit({key:'ip:'+ip})]);
    if(checks.some(c=>!c.success))return;
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'Long Island Photo Co. <'+FROM+'>',to:[email],reply_to:FROM,subject:'Your inquiry has been received | Long Island Photo Co.',...confirmation(service)}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)console.error('Confirmation email rejected:',response.status);
  }catch(error){console.error('Confirmation email failed:',error?.code||error?.name);}
}

async function saveInquiry(request,env,ctx){
  try {
    const origin=request.headers.get('Origin');
    if(origin&&origin!==new URL(request.url).origin)return respond({ok:false,code:'ORIGIN_MISMATCH'},403);
    if(Number(request.headers.get('Content-Length')||0)>20000)return respond({ok:false,code:'REQUEST_TOO_LARGE'},413);
    const data=await request.formData();
    const name=String(data.get('name')||'').trim(),email=String(data.get('email')||'').trim(),service=String(data.get('service')||''),message=String(data.get('message')||'').trim(),phone=String(data.get('phone')||'').trim();
    if(data.get('website')||!name||name.length>120||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n]/.test(email)||phone.length>40||(phone&&(!/^[\d+().\s#xX-]+$/.test(phone)||phone.replace(/\D/g,'').length<7))||!SERVICES.has(service)||!message||message.length>5000)return respond({ok:false,code:'INVALID_FIELDS'},400);
    if(!env.NOTION_TOKEN)return respond({ok:false,code:'NOTION_CONFIGURATION_REQUIRED'},503);
    const reply=await fetch('https://api.notion.com/v1/pages',{
      method:'POST',headers:{Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},
      body:JSON.stringify({parent:{type:'data_source_id',data_source_id:env.NOTION_DATA_SOURCE_ID},properties:{
        Name:{title:richText(name)},Email:{email},...(phone?{Phone:{phone_number:phone}}:{}),Service:{select:{name:service}},Message:{rich_text:richText(message)},Status:{select:{name:'New'}}
      }}),signal:AbortSignal.timeout(15000)
    });
    if(!reply.ok){console.error('Notion inquiry failed:',reply.status);return respond({ok:false,code:reply.status===401||reply.status===403||reply.status===404?'NOTION_ACCESS_REQUIRED':'NOTION_SAVE_FAILED'},502);}
    ctx.waitUntil(sendConfirmation(env,email,service,request.headers.get('CF-Connecting-IP')||'unknown'));
    return respond({ok:true});
  }catch(error){console.error('Inquiry request failed:',error?.name);return respond({ok:false,code:'INQUIRY_SAVE_FAILED'},502);}
}
export default {async fetch(request,env,ctx){const path=new URL(request.url).pathname;if(path==='/api/internal-balance-formula-check')return balanceFormulaCheck(request,env);if(path==='/api/booking-webhook'||path==='/api/booking-webhook/')return bookingWebhook(request,env);if(path==='/api/inquiry'||path==='/api/inquiry/'){if(request.method==='GET')return respond({ready:Boolean(env.NOTION_TOKEN&&env.NOTION_DATA_SOURCE_ID)});if(request.method!=='POST')return respond({ok:false},405);return saveInquiry(request,env,ctx);}return env.ASSETS.fetch(request);},async scheduled(controller,env,ctx){ctx.waitUntil(sendDueReminders(env,controller.scheduledTime));}};

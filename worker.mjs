import {InquiryIntake,reserveInquiry} from './inquiry-intake.mjs';
import {pollInquiryNotifications} from './inquiry-notifications.mjs';
import {issueComplimentary} from './complimentary.mjs';
import {bookingWebhook,sendDueReminders,syncContracts,contractApprovalWebhook,ContractDispatchCoordinator,issueBookingDiscount,trySyncInquiryClient,inquiryDisposition} from './booking-webhook.mjs';
import {stripeBalanceWebhook,syncBalanceInvoices,auditBalanceInvoices} from './billing.mjs';
const SERVICES=new Set(['Portraits & Headshots','Commercial Photography','Film & Creative Production','Other']);
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const richText=value=>Array.from(value.matchAll(/[\s\S]{1,1000}/gu),m=>({text:{content:m[0]}}));

const FROM='inquiry@easternlightphoto.com';
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function confirmation(service){
  const s=escapeHTML(service);
  const text='EASTERN LIGHT PHOTOGRAPHY\n\nLet’s make something good.\n\nThank you for reaching out to Eastern Light Photography. We have received your inquiry and look forward to learning more about your project.\n\nRequested service: '+service+'\n\nWe will be in touch personally to discuss your vision, availability and next steps.\n\nKevin Catizone-Casciano\nEastern Light Photography\nhttps://easternlightphoto.com\ninquiry@easternlightphoto.com\n(631) 672-1217';
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Inquiry received | Eastern Light Photography</title></head><body style="margin:0;padding:0;background:#eae3d7;color:#262a30;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eae3d7"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#f7f3eb"><tr><td align="center" style="background:#262a30;color:#f7f3eb;border-bottom:3px solid #b89a65;padding:34px 20px"><p style="margin:0 0 12px;color:#d9bd8a;font-size:11px;letter-spacing:2px">EST. 2026 · LONG ISLAND, NY</p><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:32px;line-height:1.12;margin:0 0 12px">EASTERN LIGHT PHOTOGRAPHY</h1><p style="margin:0;font-size:10px;letter-spacing:1.2px;color:#ddd5c7">PHOTOGRAPHY · FILM · CREATIVE PRODUCTION</p></td></tr><tr><td style="padding:36px 28px"><p style="font-size:11px;letter-spacing:2px;color:#515b62;margin:0 0 14px">01 / INQUIRY RECEIVED</p><h2 style="font-family:Georgia,serif;font-weight:normal;font-size:35px;line-height:1.12;margin:0 0 24px">Let's make something good.</h2><p style="font-size:16px;line-height:1.65;margin:0 0 20px">Thank you for reaching out to Eastern Light Photography We've received your inquiry and look forward to learning more about your project.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eae3d7"><tr><td style="padding:20px"><p style="font-size:11px;letter-spacing:1.5px;color:#515b62;margin:0 0 8px">YOUR INQUIRY</p><p style="font-size:18px;margin:0 0 6px;font-weight:bold">${s}</p><p style="font-size:14px;color:#515b62;margin:0">Received successfully. Awaiting personal follow-up.</p></td></tr></table><p style="font-size:16px;line-height:1.65;margin:24px 0">We'll be in touch personally to discuss your vision, availability and the next steps.</p><p style="font-size:16px;line-height:1.65;margin:0 0 24px">We look forward to creating something meaningful together.</p><p style="font-size:16px;margin:0 0 24px"><strong>Kevin Catizone-Casciano</strong><br><span style="color:#515b62">Eastern Light Photography</span></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#262a30"><a href="https://easternlightphoto.com/" style="display:block;padding:16px 20px;color:#f7f3eb;font-weight:bold;text-decoration:none">Visit our website</a></td></tr></table></td></tr><tr><td align="center" style="background:#262a30;padding:26px 16px;color:#ddd5c7;font-size:13px;line-height:1.6"><strong>EASTERN LIGHT PHOTOGRAPHY</strong><br>Smithtown, NY · Serving Long Island<br><a style="color:#f7f3eb" href="mailto:inquiry@easternlightphoto.com">inquiry@easternlightphoto.com</a><br><a style="color:#f7f3eb" href="tel:+16316721217">(631) 672-1217</a><br><span style="font-size:11px;color:#b8bdc1">© 2026 Eastern Light Photography</span></td></tr></table></td></tr></table></body></html>`;
  return {html,text};
}
async function saveInquiry(request,env,ctx){
  try {
    const origin=request.headers.get('Origin');
    if(origin&&origin!==new URL(request.url).origin)return respond({ok:false,code:'ORIGIN_MISMATCH'},403);
    if(Number(request.headers.get('Content-Length')||0)>20000)return respond({ok:false,code:'REQUEST_TOO_LARGE'},413);
    const data=await request.formData();
    const name=String(data.get('name')||'').trim(),email=String(data.get('email')||'').trim(),service=String(data.get('service')||''),message=String(data.get('message')||'').trim();
    const rawPhone=String(data.get('phone')||'').trim();
    const phone=/^(?:n\s*\/?\s*a\.?|none|not applicable|no phone|not provided|-)$/i.test(rawPhone)?'':rawPhone;
    if(data.get('website')||!name||name.length>120||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\r\n]/.test(email)||!SERVICES.has(service)||!message||message.length>5000)return respond({ok:false,code:'INVALID_FIELDS'},400);
    if(phone.length>40||(phone&&(!/^[\d+().\s#xX-]+$/.test(phone)||phone.replace(/\D/g,'').length<7)))return respond({ok:false,code:'INVALID_PHONE'},400);
    if(!env.NOTION_TOKEN)return respond({ok:false,code:'NOTION_CONFIGURATION_REQUIRED'},503);
    // The current spam campaign rotates recipient addresses but reuses these contact details.
    if(name.normalize('NFKC').toLowerCase()==='robertedger'&&/^(?:541137|545437|115437)(?:111|541)$/.test(phone.replace(/\D/g,'')))
      return respond({ok:false,code:'INVALID_FIELDS'},400);
    if(env.INQUIRY_IP_LIMIT){
      const address=request.headers.get('CF-Connecting-IP');
      if(!address||!(await env.INQUIRY_IP_LIMIT.limit({key:address})).success)
        return respond({ok:false,code:'INQUIRY_RATE_LIMIT'},429);
    }
    const disposition=inquiryDisposition(message);
    const release=env.INQUIRY_INTAKE?await reserveInquiry(env.INQUIRY_INTAKE,[email,service,message]):undefined;
    if(release===null)return respond({ok:true});
    const reply=await fetch('https://api.notion.com/v1/pages',{
      method:'POST',headers:{Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},
      body:JSON.stringify({parent:{type:'data_source_id',data_source_id:env.NOTION_DATA_SOURCE_ID},properties:{
        Name:{title:richText(name)},Email:{email},...(phone?{Phone:{phone_number:phone}}:{}),Service:{select:{name:service}},Message:{rich_text:richText(message)},Status:{select:{name:disposition==='solicitation'?'Closed':'New'}},...(disposition==='solicitation'?{Solicitation:{checkbox:true}}:{})
      }}),signal:AbortSignal.timeout(15000)
    });
    if(!reply.ok){if(reply.status<500&&reply.status!==408)await release?.();console.error('Notion inquiry failed:',reply.status);return respond({ok:false,code:reply.status===401||reply.status===403||reply.status===404?'NOTION_ACCESS_REQUIRED':'NOTION_SAVE_FAILED'},502);}
    const saved=await reply.json();
    if(disposition!=='solicitation')ctx.waitUntil(trySyncInquiryClient(env,saved));
    return respond({ok:true});
  }catch(error){console.error('Inquiry request failed:',error?.name);return respond({ok:false,code:'INQUIRY_SAVE_FAILED'},502);}
}

const OUTBOUND_SOURCE='42a985ec-6c41-8127-91ad-000b963ea27c';
function optOutPage(title,body,status=200){
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' | Eastern Light Photography</title><body style="margin:0;background:#f5f3ed;color:#20231f;font:16px/1.6 Arial,sans-serif"><main style="max-width:560px;margin:60px auto;padding:28px"><p style="letter-spacing:2px;font-size:12px">EASTERN LIGHT PHOTOGRAPHY</p><h1 style="font:normal 34px Georgia,serif">'+title+'</h1>'+body+'</main></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
}
async function marketingUnsubscribe(request,env){
  const u=new URL(request.url),token=(u.searchParams.get('t')||'').toLowerCase();
  const fail=()=>optOutPage('Unable to update preferences','<p>Please reply <strong>unsubscribe</strong> to the original marketing email. We will honor your request.</p>',503);
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(token))return optOutPage('Invalid unsubscribe link','<p>Reply <strong>unsubscribe</strong> to the original marketing email.</p>',400);
  const deliberate=request.method==='GET'&&request.headers.get('Sec-Fetch-User')==='?1'&&request.headers.get('Sec-Fetch-Mode')==='navigate'&&request.headers.get('Sec-Fetch-Dest')==='document';
  if(request.method==='GET'&&!deliberate)return optOutPage('Unsubscribe from marketing','<p>Stop all marketing emails from Eastern Light Photography</p><form method="post" action="/api/marketing-unsubscribe?t='+token+'"><button style="border:0;background:#20231f;color:#fff;padding:15px 24px;font:inherit;cursor:pointer" type="submit">Unsubscribe</button></form>');
  if(request.method!=='POST'&&!deliberate)return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
  if(request.method==='POST'&&request.headers.get('Origin')!==u.origin)return optOutPage('Unsubscribe from marketing','<p>Open your original link and select Unsubscribe.</p>',403);
  if(!env.NOTION_TOKEN)return fail();
  try{
    const headers={Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'};
    const url='https://api.notion.com/v1/pages/'+token;
    const get=await fetch(url,{headers,signal:AbortSignal.timeout(10000)});
    if(!get.ok)return fail();
    const page=await get.json();
    if(page.archived||page.in_trash||page.parent?.data_source_id!==OUTBOUND_SOURCE||!page.properties?.Email?.email)return optOutPage('Invalid unsubscribe link','<p>Reply <strong>unsubscribe</strong> to the original marketing email.</p>',400);
    const date=page.properties['Opt-out date']?.date?.start||new Date().toISOString();
    const patch=await fetch(url,{method:'PATCH',headers,body:JSON.stringify({properties:{Status:{select:{name:'Closed'}},'Follow-up':{date:null},'Opt-out date':{date:{start:date}},'Reply outcome':{rich_text:richText('Opted out — permanently suppress marketing (unsubscribe button)')}}}),signal:AbortSignal.timeout(10000)});
    if(!patch.ok)return fail();
    return optOutPage('You’re unsubscribed.','<p>You will no longer receive marketing emails from Eastern Light Photography Booking, contract and gallery communications are unaffected.</p>');
  }catch{return fail();}
}

export function legacyPublicRedirect(request){const url=new URL(request.url);if(!['longislandphotoco.com','www.longislandphotoco.com'].includes(url.hostname)||!['GET','HEAD'].includes(request.method)||url.pathname==='/api'||url.pathname.startsWith('/api/'))return null;url.protocol='https:';url.host='easternlightphoto.com';url.port='';return Response.redirect(url.href,301);}
export {ContractDispatchCoordinator,InquiryIntake};
export default {async fetch(request,env,ctx){const redirect=legacyPublicRedirect(request);if(redirect)return redirect;const path=new URL(request.url).pathname;if(path==='/api/contract-approval'||path==='/api/contract-approval/')return contractApprovalWebhook(request,env,ctx);if(path==='/api/marketing-unsubscribe'||path==='/api/marketing-unsubscribe/')return marketingUnsubscribe(request,env);if(path==='/api/booking-discount'||path==='/api/booking-discount/')return issueBookingDiscount(request,env);if(path==='/api/complimentary-code'||path==='/api/complimentary-code/')return issueComplimentary(request,env);if(path==='/api/stripe-balance-webhook'||path==='/api/stripe-balance-webhook/')return stripeBalanceWebhook(request,env);if(path==='/api/booking-webhook'||path==='/api/booking-webhook/')return bookingWebhook(request,env);if(path==='/api/inquiry'||path==='/api/inquiry/'){if(request.method==='GET')return respond({ready:Boolean(env.NOTION_TOKEN&&env.NOTION_DATA_SOURCE_ID)});if(request.method!=='POST')return respond({ok:false},405);return saveInquiry(request,env,ctx);}return env.ASSETS.fetch(request);},async scheduled(controller,env,ctx){const now=controller.scheduledTime;const tasks=new Date(now).getUTCMinutes()%15===0?[sendDueReminders(env,now),syncBalanceInvoices(env,now),...(new Date(now).getUTCMinutes()===0?[auditBalanceInvoices(env,now)]:[])]:[syncContracts(env,now,true)];tasks.push(pollInquiryNotifications(env,confirmation,inquiryDisposition,now));ctx.waitUntil(Promise.allSettled(tasks).then(results=>{if(results.some(r=>r.status==='rejected'))console.error('Scheduled job failed');}));}};

export {ComplimentaryAuthorizations} from './complimentary.mjs';


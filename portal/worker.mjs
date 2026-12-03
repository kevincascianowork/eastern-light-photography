import {signatureHtml,signatureText} from './mail-signature.mjs';
import {inboxRoute,InboxError} from './inbox.mjs';
import {appendAudit,auditedDownload,auditRows,auditSummary,signAudit} from './delivery-audit.mjs';
import {isComplimentary,signedComplimentary} from './complimentary.mjs';
import {shell,css,script} from './ui.mjs';
import {makeZip,zipEntries} from './zip.mjs';
import {preparationGuide,questionnaireText,richText} from './preparation.mjs';
import {SERVICES,normalizeCode,validCode,amountCents,nyDay,newCode,terms,discountedPrice} from './discounts.mjs';
const CLIENT='clients.easternlightphoto.com', ADMIN='admin.easternlightphoto.com';
const LEGACY_CLIENT='clients.longislandphotoco.com', LEGACY_ADMIN='admin.longislandphotoco.com';
const PROJECTS='426985ec-6c41-81a6-906a-000b5934bc6c', FROM='inquiry@easternlightphoto.com';
const HOUR=3600000, DAY=24*HOUR, MAX_PHOTOS=500, MAX_BYTES=2_000_000_000;
const enc=new TextEncoder(),uuid=()=>crypto.randomUUID(),validId=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const email=v=>String(v||'').trim().toLowerCase(),validEmail=v=>v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const rt=p=>p?.rich_text?.map(x=>x.plain_text??x.text?.content??'').join('')||'';
const title=p=>p?.title?.map(x=>x.plain_text??x.text?.content??'').join('')||'';
const cents=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&Math.abs(n*100-Math.round(n*100))<1e-6?Math.round(n*100):NaN;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const sha=async t=>hex(await crypto.subtle.digest('SHA-256',enc.encode(t)));
const rand=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const baseHeaders={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Frame-Options':'DENY','Strict-Transport-Security':'max-age=31536000','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; img-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const response=(body,status=200,headers={})=>new Response(body,{status,headers:{...baseHeaders,...headers}});
const json=(data,status=200,headers={})=>response(JSON.stringify(data),status,{'Content-Type':'application/json; charset=utf-8',...headers});
class Failure extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new Failure(status,message)};
const first=(env,q,...p)=>env.DB.prepare(q).bind(...p).first();
const all=async(env,q,...p)=>(await env.DB.prepare(q).bind(...p).all()).results;
const run=(env,q,...p)=>env.DB.prepare(q).bind(...p).run();
const cookie=(token,maxAge,name='__Host-lipc_session')=>name+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+maxAge;
const cookieValue=(req,name)=>req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const TRUST_COOKIE='__Host-lipc_admin_device', TRUST_SECONDS=30*86400;
const validPin=p=>typeof p==='string'&&/^\d{6}$/.test(p);
async function pinDigest(env,addr,salt,pin){return hmac(env,'admin-pin:v1|'+addr+'|'+salt+'|'+pin)}
async function pinSettings(env,addr){return first(env,'SELECT * FROM admin_pin WHERE email=?',addr)}
async function trustedDevice(req,env,addr,pin){
 const token=cookieValue(req,TRUST_COOKIE);
 if(!pin||!token||!/^[a-f0-9]{64}$/.test(token))return null;
 return first(env,'SELECT * FROM trusted_admin_devices WHERE digest=? AND email=? AND pin_version=? AND expires_at>?',await sha(token),addr,pin.salt,Date.now());
}
async function trustDevice(env,addr,pin){
 const token=rand();await run(env,'INSERT INTO trusted_admin_devices(digest,email,pin_version,expires_at) VALUES(?,?,?,?)',await sha(token),addr,pin.salt,Date.now()+TRUST_SECONDS*1000);
 return cookie(token,TRUST_SECONDS,TRUST_COOKIE);
}
async function issueSession(env,addr,role,{verified=false,pinVersion=null,deviceCookie=null}={}){
 const token=rand(),seconds=role==='admin'?43200:604800,now=Date.now();
 await run(env,'INSERT INTO sessions(digest,email,role,expires_at,email_verified_at,pin_version) VALUES(?,?,?,?,?,?)',await sha(token),addr,role,now+seconds*1000,verified&&role==='admin'?now:null,pinVersion);
 const headers=new Headers({...baseHeaders,'Content-Type':'application/json; charset=utf-8'});headers.append('Set-Cookie',cookie(token,seconds));if(deviceCookie)headers.append('Set-Cookie',deviceCookie);
 return new Response(JSON.stringify({ok:true}),{status:200,headers});
}
async function pinSignIn(req,env){
 const data=await readJson(req),addr=email(data.email),pin=data.pin;
 if(!validEmail(addr)||!validPin(pin))fail(400,'Enter your studio email and six-digit PIN.');
 if(!await rate(env,'pin:ip:'+(req.headers.get('CF-Connecting-IP')||'unknown')))fail(429,'Please wait a minute and try again, or sign in with an email code.');
 const settings=addr===email(env.PORTAL_ADMIN_EMAIL)?await pinSettings(env,addr):null;
 const device=await trustedDevice(req,env,addr,settings);
 if(!device)fail(403,'Use an email code to verify this browser before PIN sign-in.');
 // Global per-owner limit, not just per-IP or per-device; charge attempts atomically.
 const key=await sha('permanent-pin|'+addr),window=Math.floor(Date.now()/HOUR);
 const gate=await run(env,'INSERT INTO auth_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 WHERE count<5',key,window);
 if(gate.meta.changes!==1)fail(429,'Too many PIN attempts. Use an email code or try again after the next hour.');
 if(!eq(settings.digest,await pinDigest(env,addr,settings.salt,pin)))fail(400,'Incorrect PIN. Use an email code if you forgot it.');
 await run(env,'DELETE FROM auth_limits WHERE key=? AND window=?',key,window);
 return issueSession(env,addr,'admin',{pinVersion:settings.salt});
}
async function setAdminPin(req,env,s){
 const data=await readJson(req);
 if(!validPin(data.pin)||data.pin!==data.confirm_pin)fail(400,'Enter matching six-digit PINs.');
 if(!s.email_verified_at||s.email_verified_at<Date.now()-10*60000)fail(403,'Sign in with a fresh email code before setting or changing your PIN.');
 const proof=await run(env,'UPDATE sessions SET email_verified_at=NULL WHERE digest=? AND email_verified_at>?',s.digest,Date.now()-10*60000);
 if(proof.meta.changes!==1)fail(403,'Sign in with a fresh email code first.');
 const salt=rand(),digest=await pinDigest(env,s.email,salt,data.pin);
 await run(env,'INSERT INTO admin_pin(email,salt,digest,updated_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,digest=excluded.digest,updated_at=excluded.updated_at',s.email,salt,digest,Date.now());
 // The new salt invalidates every earlier trusted device and PIN-created session.
 const deviceCookie=await trustDevice(env,s.email,{salt});
 await run(env,'DELETE FROM auth_limits WHERE key=?',await sha('permanent-pin|'+s.email));
 return json({ok:true},200,{'Set-Cookie':deviceCookie});
}
const clean=(v,n=150)=>String(v||'').trim().slice(0,n);
const escaped=v=>String(v).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const safeUrl=(v,hosts)=>{try{const u=new URL(v);return u.protocol==='https:'&&hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))?u.href:null}catch{return null}};
const testEnabled=env=>env.PORTAL_TEST_MODE==='yes'&&env.PORTAL_DELIVERY_ENABLED!=='yes';
const deliveryStatus=env=>env.PORTAL_DELIVERY_ENABLED!=='yes'?'paused':env.NOTION_TOKEN&&/^rk_live_/.test(env.STRIPE_PORTAL_READ_KEY||'')?'configured':'connection-required';
const configured=env=>env.DB&&env.GALLERIES&&env.AUTH_LIMIT&&env.RESEND_API_KEY&&env.PORTAL_AUTH_SECRET?.length>=32&&validEmail(email(env.PORTAL_ADMIN_EMAIL));
async function readJson(req){if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON required');if(Number(req.headers.get('Content-Length')||0)>10000)fail(413,'Request too large');const t=await req.text();if(t.length>10000)fail(413,'Request too large');try{return JSON.parse(t)}catch{fail(400,'Invalid request')}}
async function hmac(env,value){const k=await crypto.subtle.importKey('raw',enc.encode(env.PORTAL_AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(value)))}
const eq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
async function rate(env,key){return (await env.AUTH_LIMIT.limit({key})).success}
// Reusable client credentials are domain-separated from OTPs and admin PINs.
async function clientAccessCode(env,addr){
 const code=(await hmac(env,'client-access:v1|'+email(addr))).slice(0,16).toUpperCase();
 return code.match(/.{4}/g).join('-');
}
async function clientAccessSignIn(req,env){
 const data=await readJson(req),code=String(data.code||'').trim().toUpperCase().replace(/[ -]/g,'');
 const linked=data.gallery!==undefined;
 if(!/^[A-F0-9]{16}$/.test(code))fail(400,linked?'Enter your private access code.':'Enter your booking email and access code.');
 if(!await rate(env,'client-access:ip:'+(req.headers.get('CF-Connecting-IP')||'unknown')))fail(429,'Please wait and try again.');
 let addr=email(data.email);
 if(linked){
  if(!validId(data.gallery))fail(400,'Incorrect access code or unavailable account.');
  const g=await first(env,"SELECT client_email FROM galleries WHERE id=? AND state!='revoked' AND archived_at IS NULL AND deleting_at IS NULL AND (test=0 OR (test=1 AND ?=1 AND client_email=?))",data.gallery,Number(testEnabled(env)),email(env.PORTAL_TEST_EMAIL));
  if(!g)fail(400,'Incorrect access code or unavailable account.');
  addr=email(g.client_email);
 }
 if(!validEmail(addr))fail(400,linked?'Incorrect access code or unavailable account.':'Enter your booking email and access code.');
 const key=await sha('client-access:v1|'+addr),window=Math.floor(Date.now()/HOUR);
 const gate=await run(env,'INSERT INTO auth_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 WHERE count<10',key,window);
 if(gate.meta.changes!==1)fail(429,'Too many attempts. Try again after the next hour.');
 const expected=(await clientAccessCode(env,addr)).replace(/-/g,'');
 if(!eq(code,expected)||!await clientSignInEligible(env,addr))fail(400,'Incorrect access code or unavailable account.');
 await run(env,'DELETE FROM auth_limits WHERE key=? AND window=?',key,window);
 return issueSession(env,addr,'client');
}
async function mail(env,to,subject,heading,body,action=null,idem=null,otp=false){
 const clientLink=action&&new URL(action).hostname===CLIENT&&new URL(action).protocol==='https:';
 const accessCode=clientLink?await clientAccessCode(env,to):null;
 const galleryLink=clientLink&&new URL(action).searchParams.has('gallery');
 const accessBlock=accessCode?'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;border:1px solid #b89a65;background:#eae3d7"><tr><td style="padding:20px 14px"><p style="font-size:12px;font-weight:bold;letter-spacing:1.2px;margin:0 0 10px;color:#515b62">YOUR PRIVATE ACCESS CODE</p><p style="font-family:Courier New,monospace;font-size:21px;font-weight:bold;color:#262a30;margin:0 0 16px;line-height:1.4;overflow-wrap:break-word">'+escaped(accessCode)+'</p><p style="font-size:14px;line-height:1.6;margin:0 0 6px"><strong>1.</strong> Tap the button below.</p>'+(galleryLink?'<p style="font-size:14px;line-height:1.6;margin:0 0 12px"><strong>2.</strong> Enter the access code above. No email address required.</p>':'<p style="font-size:14px;line-height:1.6;margin:0 0 6px"><strong>2.</strong> Enter your booking email: <strong style="overflow-wrap:anywhere">'+escaped(to)+'</strong></p><p style="font-size:14px;line-height:1.6;margin:0 0 12px"><strong>3.</strong> Enter the access code above.</p>')+'<p style="font-size:13px;line-height:1.5;margin:0;color:#515b62">Save this email. Your code is reusable; keep it private.</p></td></tr></table>':'';
 const buttonLabel=action&&action.startsWith('https://'+ADMIN+'/')?'Open studio portal':clientLink&&new URL(action).searchParams.has('gallery')?'Open your gallery':'Open your client portal';
 const b=escaped(body).replace(/\n/g,'<br>'),link=action?'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0 28px"><tr><td align="center" bgcolor="#262a30"><a style="padding:16px 20px;background:#262a30;color:#f7f3eb;text-decoration:none;display:block;font-size:16px;font-weight:bold;text-align:center" href="'+escaped(action)+'">'+buttonLabel+'</a></td></tr></table>':'';
 const html='<!doctype html><html><body style="margin:0;background:#eae3d7;color:#262a30;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" style="max-width:620px;background:#f7f3eb"><tr><td align="center" style="background:#262a30;color:#f7f3eb;border-bottom:3px solid #b89a65;padding:24px 16px"><p style="font-size:11px;letter-spacing:2px">EST. 2026 · LONG ISLAND, NY</p><h1 style="font:normal 26px Georgia">EASTERN LIGHT PHOTOGRAPHY</h1></td></tr><tr><td style="padding:24px 20px"><h2 style="font:normal 30px Georgia;margin:0 0 16px">'+escaped(heading)+'</h2>'+(accessCode?accessBlock+link+'<p style="line-height:1.7">'+b+'</p>':'<p style="line-height:1.7">'+b+'</p>'+link) +signatureHtml(FROM)+'</td></tr><tr><td align="center" style="padding:24px;background:#262a30;color:#f7f3eb">inquiry@easternlightphoto.com<br><a style="color:#f7f3eb" href="tel:+16316721217">(631) 672-1217</a></td></tr></table></td></tr></table></body></html>';
 const plainAccess=accessCode?'\n\nYOUR PRIVATE ACCESS CODE\nYour reusable client access code: '+accessCode+'\n\n1. Open your '+(galleryLink?'gallery':'client portal')+'.'+(galleryLink?'\n2. Enter the access code above. No email address required.':'\n2. Enter your booking email: '+to+'\n3. Enter the access code above.')+'\nSave this email. Your code is reusable; keep it private.':'';
 const payload=JSON.stringify({from:'Eastern Light Photography <'+FROM+'>',to:[to],reply_to:FROM,subject,html,text:heading+(accessCode?plainAccess+'\n\n'+buttonLabel+': '+action+'\n\n'+body:'\n\n'+body+(action?'\n\n'+action:''))+'\n\n'+signatureText(FROM)});
 // A transient failure is retried immediately with the SAME request/key for OTPs.
 // Ordinary gallery notification behavior is unchanged.
 const options={method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json',...(idem?{'Idempotency-Key':idem}:{})},body:payload};
 for(let i=0;i<(otp?2:1);i++){
  let r;try{r=await fetch('https://api.resend.com/emails',{...options,signal:AbortSignal.timeout(otp?5000:10000)})}catch(e){if(otp&&i===0)continue;throw Object.assign(Error('Email service unreachable'),{providerStatus:'network'})}
  if(r.ok){const result=await r.json().catch(()=>null);return typeof result?.id==='string'?result.id:null;}
  if(otp&&i===0&&r.status>=500)continue;
  // A provider quota/rate limit is not bypassed; explicitly report it to the caller.
  throw Object.assign(Error('Email delivery rejected'),{providerStatus:r.status});
 }
}
// Both issuance and verification must use the same current eligibility rules.
async function clientSignInEligible(env,addr){
 if(!!await first(env,"SELECT id FROM galleries WHERE client_email=? AND state!='revoked' AND archived_at IS NULL AND deleting_at IS NULL AND (test=0 OR (test=1 AND ?=1 AND client_email=?)) LIMIT 1",addr,Number(testEnabled(env)),email(env.PORTAL_TEST_EMAIL)))return true;
 if(env.NOTION_TOKEN&&env.PORTAL_DELIVERY_ENABLED==='yes')try{return (await preparationProjects(env,addr)).length>0}catch{console.warn('Preparation access lookup unavailable')}
 return false;
}
async function startAuth(req,env,role){
 const data=await readJson(req),addr=email(data.email),id=uuid();
 if(!validEmail(addr))fail(400,'Enter a valid email address.');
 const ip=req.headers.get('CF-Connecting-IP')||'unknown';
 // Real rate-limit feedback, independent of whether the submitted address is registered.
 if(!await rate(env,'start:ip:'+ip)||!await rate(env,'start:email:'+await sha(addr)))fail(429,'Too many code requests. Wait a minute, then try again.');
 const window=Math.floor(Date.now()/HOUR),key=await sha(role+'|'+addr);
 const gate=await run(env,'INSERT INTO auth_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 WHERE count<8',key,window);
 if(gate.meta.changes!==1)fail(429,'Too many code requests. Try again after the next hour.');
 const allowed=role==='admin'?addr===email(env.PORTAL_ADMIN_EMAIL):await clientSignInEligible(env,addr);
 if(!allowed)return json({challenge:id}); // Do not reveal whether a client exists.
 // Rejection sampling for unbiased 6 digit codes.
 let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0]}while(n>=4294000000);
 const code=String(n%1000000).padStart(6,'0'),now=Date.now(),digest=await hmac(env,id+'|'+role+'|'+addr+'|'+code);
 await run(env,'INSERT INTO challenges(id,email,role,digest,expires_at) VALUES(?,?,?,?,?)',id,addr,role,digest,now+10*60000);
 const start=Date.now();
 try{
  const providerId=await mail(env,addr,'Your secure sign-in code | Eastern Light Photography','Your sign-in code: '+code,'Enter this six-digit code in the '+(role==='admin'?'administrator':'client')+' portal. It expires in 10 minutes. If you did not request this code, ignore this email.'+(role==='client'?'\n\nYour reusable client access code: '+await clientAccessCode(env,addr)+'\nKeep it private and use it with your booking email for future sign-ins.':''),null,'portal-auth-'+id,true);
  console.info('Portal email code accepted',{role,providerId,elapsedMs:Date.now()-start});
 }catch(e){
  await run(env,'DELETE FROM challenges WHERE id=?',id);
  console.warn('Portal email code send failed',{role,providerStatus:e.providerStatus||'unknown',elapsedMs:Date.now()-start});
  // Do not send a successful-looking confirmation when the provider rejected the message.
  fail(503,'We could not send your code right now. Please try again shortly.');
 }
 // Resending replaces only the previous challenge from this browser and address, not another sign-in.
 if(validId(data.previous_challenge))await run(env,'UPDATE challenges SET used=1 WHERE id=? AND email=? AND role=? AND used=0',data.previous_challenge,addr,role);
 return json({challenge:id});
}
async function finishAuth(req,env,role){
 const data=await readJson(req),id=data.challenge,code=String(data.code||'');
 if(!validId(id)||!/^\d{6}$/.test(code))fail(400,'Invalid or expired code.');
 if(!await rate(env,'verify:'+ (req.headers.get('CF-Connecting-IP')||'unknown')))fail(429,'Please wait a minute and try again.');
 const c=await first(env,'SELECT * FROM challenges WHERE id=? AND role=? AND expires_at>? AND used=0 AND attempts<5',id,role,Date.now());
 if(!c)fail(400,'Invalid or expired code.');
 // Count each attempt atomically, including simultaneous guesses.
 const attempt=await run(env,'UPDATE challenges SET attempts=attempts+1 WHERE id=? AND used=0 AND attempts<5',id);
 if(attempt.meta.changes!==1||!eq(c.digest,await hmac(env,id+'|'+role+'|'+c.email+'|'+code)))fail(400,'Invalid or expired code.');
 if(role==='admin'&&c.email!==email(env.PORTAL_ADMIN_EMAIL))fail(403,'Access denied.');
 if(role==='client'&&!await clientSignInEligible(env,c.email))fail(403,'Access denied.');
 const used=await run(env,'UPDATE challenges SET used=1 WHERE id=? AND used=0 AND expires_at>?',id,Date.now());
 if(used.meta.changes!==1)fail(400,'Invalid or expired code.');
 let deviceCookie=null;
 if(role==='admin'&&data.trust===true){const settings=await pinSettings(env,c.email);if(settings)deviceCookie=await trustDevice(env,c.email,settings)}
 return issueSession(env,c.email,role,{verified:true,deviceCookie});
}
async function session(req,env,role){
 const token=cookieValue(req,'__Host-lipc_session');
 if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
 const s=await first(env,'SELECT * FROM sessions WHERE digest=? AND role=? AND expires_at>?',await sha(token),role,Date.now());
 if(role==='admin'&&s?.email!==email(env.PORTAL_ADMIN_EMAIL))return null;
 if(role==='admin'&&s?.pin_version){const settings=await pinSettings(env,s.email);if(!settings||settings.salt!==s.pin_version)return null;}
 return s;
}
async function notion(env,path,method='GET',body,adminDiagnostic=false){
 if(!env.NOTION_TOKEN)fail(503,'Notion connection required.');
 let r;
 try{r=await fetch('https://api.notion.com/v1/'+path,{method,headers:{Authorization:'Bearer '+env.NOTION_TOKEN.trim(),'Notion-Version':'2025-09-03','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});}
 catch{if(adminDiagnostic)fail(502,'Notion connection timed out or failed. Please retry.');throw Error('Notion unavailable');}
 if(!r.ok){
  console.warn('Notion API request failed: HTTP '+r.status);
  if(adminDiagnostic){const messages={400:'Notion rejected the project query (HTTP 400). Check the database schema.',401:'Notion rejected the token (HTTP 401). Check the NOTION_TOKEN secret.',403:'Notion denied access (HTTP 403). Enable read content for the integration.',404:'Notion cannot access Shoots & Projects (HTTP 404). Add the integration to the original database Connections.',429:'Notion rate limit reached (HTTP 429). Retry shortly.'};fail(502,messages[r.status]||'Notion API unavailable (HTTP '+r.status+'). Retry shortly.');}
  throw Error('Notion unavailable');
 }
 return r.json();
}
export function projectInfo(row){
 const p=row.properties||{},name=rt(p['Client name']),addr=email(p['Client email']?.email);
 const internal=/^internal/i.test(rt(p['Booking UID']))||/^(internal|test)(?:\b|\s|—)/i.test(rt(p['Session type']))||/^test(?:\b|\s|—)/i.test(title(p.Project));
 if(row.archived||row.in_trash||internal||row.parent?.data_source_id?.toLowerCase()!==PROJECTS||!validEmail(addr))return null;
 return {id:row.id,client_email:addr,client_name:name||'Client',title:title(p.Project)||rt(p['Session type'])||'Photography session',date:p['Shoot date']?.date?.start||null,
 total:p['Final project price']?.number??null,received:p['Total received']?.number??null,payment:p['Payment status']?.select?.name||'Pending',complimentary:isComplimentary(p),
 booking:p['Booking status']?.select?.name,contract:p['Contract status']?.select?.name,
 invoice:safeUrl(p['Invoice link']?.url,['invoice.stripe.com']),agreement:safeUrl(p['Signed agreement']?.url,['signwell.com']),properties:p};
}
export function verifiedInvoice(g,info,invoice){
 if(!info||info.client_email!==g.client_email||info.payment!=='Paid in full'||info.contract!=='Signed'||!['Confirmed','Rescheduled'].includes(info.booking))return false;
 const p=info.properties,total=cents(info.total),received=cents(info.received),base=cents(p['Invoice base received']?.number),amount=cents(p['Balance invoiced']?.number);
 const id=rt(p['Stripe invoice ID']),m=invoice?.metadata||{};
 return Number.isFinite(total)&&total>0&&received===total&&Number.isFinite(base)&&Number.isFinite(amount)&&amount>0&&base+amount===total&&
 Boolean(rt(p['Contract document ID']))&&p['Digital-only delivery confirmed']?.checkbox===true&&p['Gallery ready']?.checkbox===true&&
 !/^REVIEW REQUIRED/i.test(rt(p['Invoice automation note']))&&invoice?.livemode===true&&email(invoice.customer_email)===g.client_email&&invoice.id===id&&invoice.currency==='usd'&&invoice.status==='paid'&&invoice.amount_paid===amount&&invoice.total===amount&&invoice.amount_remaining===0&&invoice.amount_paid_out_of_band===0&&m.workflow==='lipc_balance_v1'&&m.notion_page_id===g.project_id&&m.booking_uid===rt(p['Booking UID'])&&m.balance_cents===String(amount)&&m.base_cents===String(base)&&m.final_cents===String(total)&&invoice.pre_payment_credit_notes_amount===0&&invoice.post_payment_credit_notes_amount===0;
}
export function verifiedCharge(invoice,pi){
 const ch=pi?.latest_charge;
 return pi?.livemode===true&&pi.status==='succeeded'&&pi.currency==='usd'&&pi.amount_received===invoice.amount_paid&&
 ch?.livemode===true&&ch.paid===true&&ch.status==='succeeded'&&ch.captured===true&&ch.amount===invoice.amount_paid&&ch.amount_refunded===0&&ch.refunded===false&&ch.disputed===false;
}
async function getProject(env,g){const r=await notion(env,'pages/'+g.project_id);const info=projectInfo(r);if(!info||info.client_email!==g.client_email)fail(409,'Project identity changed or unavailable.');return info}
async function checkManualRelease(env,g){
 if(g.test)return testEnabled(env)&&g.client_email===email(env.PORTAL_TEST_EMAIL);
 return env.PORTAL_DELIVERY_ENABLED==='yes'&&validEmail(g.client_email)&&validId(g.project_id);
}
async function checkPayment(env,g){
 if(g.test)return testEnabled(env)&&validEmail(email(env.PORTAL_TEST_EMAIL))&&g.client_email===email(env.PORTAL_TEST_EMAIL);
 if(env.PORTAL_DELIVERY_ENABLED!=='yes')return false;
 const info=await getProject(env,g),id=rt(info.properties['Stripe invoice ID']);
 if(isComplimentary(info.properties))return ['Confirmed','Rescheduled'].includes(info.booking)&&info.properties.Stage?.select?.name!=='Closed'&&info.properties['Digital-only delivery confirmed']?.checkbox===true&&info.properties['Gallery ready']?.checkbox===true&&await signedComplimentary(info.properties);
 if(!/^rk_live_/.test(env.STRIPE_PORTAL_READ_KEY||''))return false;
 if(!/^in_[a-zA-Z0-9]+$/.test(id))return false;
 const r=await fetch('https://api.stripe.com/v1/invoices/'+id,{headers:{Authorization:'Bearer '+env.STRIPE_PORTAL_READ_KEY,'Stripe-Version':'2026-11-18.endive'},signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Stripe unavailable');
 const invoice=await r.json();if(!verifiedInvoice(g,info,invoice))return false;
 // A paid invoice alone can remain paid after a charge refund. Verify its associated
 // successful PaymentIntent and charge; no manually recorded/linked external payments.
 const headers={Authorization:'Bearer '+env.STRIPE_PORTAL_READ_KEY,'Stripe-Version':'2026-11-18.endive'};
 const list=await fetch('https://api.stripe.com/v1/invoice_payments?invoice='+encodeURIComponent(id)+'&limit=10',{headers,signal:AbortSignal.timeout(10000)});
 if(!list.ok)throw Error('Stripe payments unavailable');
 const payments=await list.json(),paid=payments.data?.filter(p=>p.status==='paid')||[];
 if(payments.has_more||paid.length!==1||paid[0].livemode!==true||paid[0].invoice!==id||paid[0].currency!=='usd'||paid[0].amount_paid!==invoice.amount_paid||paid[0].payment?.type!=='payment_intent')return false;
 const piId=paid[0].payment.payment_intent;
 if(typeof piId!=='string'||!/^pi_[a-zA-Z0-9]+$/.test(piId))return false;
 const pr=await fetch('https://api.stripe.com/v1/payment_intents/'+piId+'?expand%5B%5D=latest_charge',{headers,signal:AbortSignal.timeout(10000)});
 if(!pr.ok)throw Error('Stripe charge unavailable');
 return verifiedCharge(invoice,await pr.json());
}
const galleryUrl=g=>'https://'+CLIENT+'/?gallery='+g.id;
export function available(g,now=Date.now()){return !g.archived_at&&!g.deleting_at&&g.access_override!=='hold'&&g.state==='released'&&g.expires_at>now&&(g.access_override==='release'||g.verified_at>now-60*60000)}
async function syncReady(env,g){
 if(g.test)return;
 const info=await getProject(env,g);
 const existing=info.properties.Gallery?.url;
 if(existing&&existing!==galleryUrl(g))fail(409,'Existing gallery link differs; review Notion before continuing.');
 await notion(env,'pages/'+g.project_id,'PATCH',{properties:{'Gallery ready':{checkbox:true},'Digital-only delivery confirmed':{checkbox:true},Gallery:{url:galleryUrl(g)},...(info.contract==='Signed'&&['Booked','Shot'].includes(info.properties.Stage?.select?.name)?{Stage:{select:{name:'Editing'}}}:{})}});
 await run(env,'UPDATE galleries SET synced_at=? WHERE id=?',Date.now(),g.id);
}
async function galleryDiagnostic(env,g,message){
 if(g.test)return;
 try{
  const info=await getProject(env,g);
  if(info.properties.Gallery?.url!==galleryUrl(g)||rt(info.properties['Gallery automation note'])===message)return;
  await notion(env,'pages/'+g.project_id,'PATCH',{properties:{'Gallery automation note':richText(message)}});
 }catch{console.warn('Gallery diagnostic sync pending')}
}
async function advance(env,g,now=Date.now()){
 if(!g)return;
 g=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);
 if(!g||g.archived_at||g.deleting_at||(g.test&&!testEnabled(env))||!['ready','released'].includes(g.state))return;
 await run(env,'UPDATE galleries SET checked_at=? WHERE id=?',now,g.id);
 if(g.access_override==='hold'||(g.expires_at&&g.expires_at<=now)){await galleryDiagnostic(env,g,g.access_override==='hold'?'Access manually held.':'Gallery access expired.');return;}
 if(g.access_override!=='release'&&g.state==='ready'&&!g.test&&!g.synced_at){try{await syncReady(env,g)}catch{await run(env,"UPDATE galleries SET note='Notion sync failed. Review connection.' WHERE id=?",g.id);return}}
 let ok=false;
 try{ok=await (g.access_override==='release'?checkManualRelease(env,g):checkPayment(env,g))}catch{await run(env,"UPDATE galleries SET verified_at=NULL,note='Payment verification unavailable.' WHERE id=?",g.id);await galleryDiagnostic(env,g,'REVIEW REQUIRED: payment verification unavailable. Check payment & delivery.');return}
 if(!ok){const message='Awaiting verified payment, signed agreement or live delivery activation. Check payment & delivery in studio portal.';await run(env,'UPDATE galleries SET verified_at=NULL,note=? WHERE id=?',message,g.id);await galleryDiagnostic(env,g,message);return}
 await run(env,"UPDATE galleries SET state='released',released_at=COALESCE(released_at,?),expires_at=COALESCE(expires_at,?),verified_at=?,note='' WHERE id=? AND state IN ('ready','released') AND archived_at IS NULL AND deleting_at IS NULL AND access_override=? AND COALESCE(access_override_at,0)=?",now,now+90*DAY,now,g.id,g.access_override,g.access_override_at||0);
 const fresh=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);
 if(!fresh||!available(fresh,now))return;
 if(!fresh.notified_at){
  if(fresh.released_at&&now-fresh.released_at>23*HOUR){const note='REVIEW REQUIRED: delivery email outcome unknown; inspect Resend before retrying.';await run(env,'UPDATE galleries SET note=? WHERE id=?',note,fresh.id);await galleryDiagnostic(env,fresh,note);return;}
  try{const receipt=await mail(env,fresh.client_email,(fresh.test?'TEST — ':'')+'Your photographs are ready | Eastern Light Photography','Your photographs are ready.','Your gallery is now available. Sign in to view and download your images. Your current access deadline is '+new Date(fresh.expires_at).toLocaleDateString('en-US',{timeZone:'America/New_York',dateStyle:'long'})+'.',galleryUrl(fresh),'portal-delivery-'+fresh.id);
   if(!receipt)throw Error('Delivery email acknowledgement missing');
   await run(env,'UPDATE galleries SET notified_at=? WHERE id=?',now,fresh.id);
  }catch{await run(env,"UPDATE galleries SET note='Delivery email failed. Will retry.' WHERE id=?",fresh.id);await galleryDiagnostic(env,fresh,'Delivery email failed; safe automatic retry pending.')}
 }
 const sent=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);
 if(sent&&!sent.test&&sent.notified_at&&!sent.delivered_synced_at&&available(sent,now)){
  try{
   const info=await getProject(env,sent);
   if(info.properties.Gallery?.url!==galleryUrl(sent))throw Error('Gallery URL changed');
   const stage=info.properties.Stage?.select?.name;
   await notion(env,'pages/'+sent.project_id,'PATCH',{properties:{'Gallery delivered on':{date:{start:new Date(sent.notified_at).toISOString()}},'Gallery expires':{date:{start:new Date(sent.expires_at).toISOString()}},'Archive until':{date:{start:new Date(retentionUntil(sent)).toISOString()}},'Gallery automation note':richText('Delivery email accepted; gallery released.'),...(['Shot','Editing'].includes(stage)?{Stage:{select:{name:'Delivered'}}}:{})}});
   await run(env,'UPDATE galleries SET delivered_synced_at=? WHERE id=? AND expires_at=?',now,sent.id,sent.expires_at);
  }catch{await run(env,"UPDATE galleries SET note='Delivery email sent; Notion delivery-date sync pending.' WHERE id=?",sent.id);await galleryDiagnostic(env,sent,'Delivery email accepted; Notion delivery-date sync pending.')}
 }
 if(sent&&available(sent,now)&&sent.notified_at&&!sent.reminder_at&&sent.expires_at-now<=7*DAY){
  try{await mail(env,fresh.client_email,(fresh.test?'TEST — ':'')+'Gallery access ends soon | Eastern Light Photography','A reminder to download your photographs.','Your gallery access ends within seven days. Please download your files and keep a personal backup.',galleryUrl(sent),'portal-expiry-'+sent.id+'-'+sent.expires_at);await run(env,'UPDATE galleries SET reminder_at=? WHERE id=? AND expires_at=?',now,sent.id,sent.expires_at)}catch{}
 }
}
const preparationUrl=id=>'https://'+CLIENT+'/?prepare='+id;
const activeBooking=p=>p&&['Confirmed','Rescheduled'].includes(p.booking)&&!!rt(p.properties['Booking UID'])&&!['Closed','Delivered'].includes(p.properties.Stage?.select?.name)&&!['Refunded','Payment failed'].includes(p.payment);
export function canPrepare(p,now=Date.now()){
 return !!(activeBooking(p)&&Date.parse(p.date)>now&&(['Deposit paid','Paid in full'].includes(p.payment)&&Number(p.properties.Deposit?.number)>0&&p.received>=p.properties.Deposit.number||isComplimentary(p.properties)||p.payment==='Not requested'&&p.properties.Deposit?.number===0&&/consultation/i.test(rt(p.properties['Session type']))));
}
const guideFor=p=>preparationGuide(p.properties.Service?.select?.name,rt(p.properties['Session type']));
const prepView=p=>({id:p.id,title:p.title,date:p.date,submitted:p.properties['Preparation submitted']?.date?.start||null,guide:guideFor(p)});
const confirmedFilter={or:[{property:'Booking status',select:{equals:'Confirmed'}},{property:'Booking status',select:{equals:'Rescheduled'}}]};
async function preparationProjects(env,addr){
 const rows=await notion(env,'data_sources/'+PROJECTS+'/query','POST',{filter:{and:[confirmedFilter,{property:'Client email',email:{equals:addr}},{property:'Shoot date',date:{after:new Date().toISOString()}}]},page_size:50});
 return rows.results.map(projectInfo).filter(p=>canPrepare(p)&&p.client_email===addr);
}
// A coupon request is tied to the authenticated client's actual paid booking, not a public price quote.
function discountEditable(p){
 const props=p?.properties||{};
 return !!(activeBooking(p)&&Date.parse(p.date)>Date.now()&&['Deposit paid','Paid in full'].includes(p.payment)&&Number(props.Deposit?.number)>0&&p.received>=props.Deposit.number&&p.contract==='Not sent'&&!props['Approved for contract distribution']?.checkbox&&!rt(props['Contract document ID'])&&!rt(props['Stripe invoice ID'])&&!props['Invoice link']?.url&&(!rt(props['Contract automation note'])||rt(props['Contract automation note']).startsWith('APPROVAL:')));
}
const discountContext=p=>({code:rt(p.properties['Discount code']),status:rt(p.properties['Discount status'])});
const redemptionFor=(env,id)=>first(env,"SELECT * FROM discount_redemptions WHERE project_id=? AND state!='void'",id);
const discountStamp=()=>({'Approved for contract distribution':{checkbox:false},'Contract approval fingerprint':{rich_text:[]},'Contract approval date':{date:null}});
const discountProperties=r=>({'Discount code':richText(r.code),'Discount status':richText('Pending'),'Discount terms':richText(terms(r))});
const publicRedemption=r=>r?{code:r.code,terms:terms(r),state:r.state,synced:!!r.synced_at,price:r.gross_cents==null?null:r.gross_cents/100,discount:r.discount_cents==null?null:r.discount_cents/100,total:r.net_cents==null?null:r.net_cents/100}:null;
async function syncClaim(env,p,r){
 if(!discountEditable(p))fail(409,'Contract review has already started. Contact the studio about the code.');
 const ctx=discountContext(p);
 if(ctx.code&&(ctx.code!==r.code||ctx.status!=='Pending'))fail(409,'A different discount is already recorded. Contact the studio.');
 if(r.synced_at&&ctx.code===r.code&&ctx.status==='Pending')return;
 // The per-redemption lock prevents a late pending write from overwriting an applied discount.
 const lock=Date.now(),claimed=await run(env,"UPDATE discount_redemptions SET sync_started_at=? WHERE id=? AND state='pending' AND (sync_started_at IS NULL OR sync_started_at<?)",lock,r.id,lock-60000);
 if(claimed.meta.changes!==1)fail(409,'Code sync is in progress. Please try again shortly.');
 try{
  const fresh=projectInfo(await notion(env,'pages/'+p.id));if(!fresh||fresh.client_email!==r.client_email||!discountEditable(fresh))fail(409,'Contract review has already started. Contact the studio about the code.');
  const current=discountContext(fresh);if(current.code&&(current.code!==r.code||current.status!=='Pending'))fail(409,'A different discount is already recorded.');
  if(!current.code||current.status!=='Pending')await notion(env,'pages/'+p.id,'PATCH',{properties:{...discountProperties(r),...discountStamp()}});
  await run(env,"UPDATE discount_redemptions SET synced_at=?,sync_started_at=NULL WHERE id=? AND state='pending' AND sync_started_at=?",Date.now(),r.id,lock);
 }catch(e){await run(env,'UPDATE discount_redemptions SET sync_started_at=NULL WHERE id=? AND sync_started_at=?',r.id,lock);throw e}
}
async function clientDiscount(req,env,s,path){
 const m=path.match(/^\/api\/discounts\/([a-f0-9-]{36})$/i);if(!m||!validId(m[1]))fail(404,'Project not found.');
 const p=projectInfo(await notion(env,'pages/'+m[1]));if(!canPrepare(p)||p.client_email!==s.email)fail(404,'Project not found.');
 let r=await redemptionFor(env,p.id);if(r&&r.client_email!==s.email)fail(409,'Project identity changed. Contact the studio.');
 if(req.method==='GET')return json({editable:discountEditable(p),redemption:publicRedemption(r)});
 if(req.method!=='POST')fail(404,'Not found.');
 if(!discountEditable(p)||env.PORTAL_DELIVERY_ENABLED!=='yes')fail(409,'Discount codes must be redeemed before contract approval on a paid booking.');
 if(!await rate(env,'discount:'+await sha(s.email)))fail(429,'Wait a minute before trying another code.');
 const code=normalizeCode((await readJson(req)).code);if(!validCode(code))fail(400,'Enter a valid discount code.');
 if(r){
  if(r.code!==code||r.state!=='pending')fail(409,'A discount is already reserved for this project.');
 }else{
  if(discountContext(p).code||discountContext(p).status)fail(409,'A discount is already recorded in Notion.');
  const id=uuid(),service=p.properties.Service?.select?.name||'Other',now=Date.now();
  // The INSERT checks the usage cap and eligibility in the same D1 write. Unique indexes forbid stacking and repeated client redemption.
  const result=await run(env,`INSERT OR IGNORE INTO discount_redemptions(id,project_id,client_email,client_name,project_title,code,kind,value,service,created_at)
   SELECT ?,?,?,?,?,c.code,c.kind,c.value,?,? FROM discount_codes c WHERE c.code=? AND c.active=1
   AND (c.service IS NULL OR c.service=?) AND (c.expires_on IS NULL OR c.expires_on>=?)
   AND (c.max_uses=0 OR (SELECT COUNT(*) FROM discount_redemptions r WHERE r.code=c.code AND r.state!='void')<c.max_uses)`,id,p.id,s.email,p.client_name,p.title,service,now,code,service,nyDay(now));
  r=await redemptionFor(env,p.id);if(!r||r.code!==code||r.client_email!==s.email)fail(400,'This code is invalid, expired, used, or unavailable for your session.');
  if(result.meta.changes!==1&&r.state!=='pending')fail(409,'A discount has already been applied.');
 }
 try{await syncClaim(env,p,r)}catch(e){if(e instanceof Failure)throw e;fail(502,'Code reserved, but project sync is pending. Try the same code again or contact the studio.')}
 return json({redemption:publicRedemption(await redemptionFor(env,p.id))});
}
async function adminDiscount(req,env,s,path){
 if(path==='/api/discounts'&&req.method==='GET'){
  const codes=await all(env,"SELECT c.*, (SELECT COUNT(*) FROM discount_redemptions r WHERE r.code=c.code AND r.state!='void') AS uses FROM discount_codes c ORDER BY created_at DESC LIMIT 500");
  const redemptions=await all(env,"SELECT * FROM discount_redemptions WHERE state!='void' ORDER BY CASE state WHEN 'pending' THEN 0 WHEN 'applying' THEN 1 ELSE 2 END,created_at DESC LIMIT 500");
  return json({codes,redemptions,services:SERVICES,today:nyDay()});
 }
 if(path==='/api/discounts'&&req.method==='POST'){
  let c;try{c=newCode(await readJson(req))}catch(e){fail(400,e.message)}
  const result=await run(env,'INSERT OR IGNORE INTO discount_codes(code,kind,value,service,expires_on,max_uses,created_at) VALUES(?,?,?,?,?,?,?)',c.code,c.kind,c.value,c.service,c.expires_on,c.max_uses,Date.now());
  if(result.meta.changes!==1)fail(409,'That code already exists. Use a new code; issued terms cannot be altered.');
  return json({ok:true},201);
 }
 const disable=path.match(/^\/api\/discounts\/codes\/([A-Z0-9-]+)\/disable$/);
 if(disable&&req.method==='POST'){
  if(!validCode(disable[1]))fail(404,'Code not found.');
  const result=await run(env,'UPDATE discount_codes SET active=0 WHERE code=?',disable[1]);if(!result.meta.changes)fail(404,'Code not found.');
  return json({ok:true});
 }
 const m=path.match(/^\/api\/discounts\/redemptions\/([a-f0-9-]{36})\/(apply|void)$/i);
 if(!m||!validId(m[1])||req.method!=='POST')fail(404,'Not found.');
 let r=await first(env,"SELECT * FROM discount_redemptions WHERE id=? AND state!='void'",m[1]);if(!r)fail(404,'Redemption not found.');
 const p=projectInfo(await notion(env,'pages/'+r.project_id));if(!p||p.client_email!==r.client_email)fail(409,'This project identity changed. No discount changes made.');
 const ctx=discountContext(p);
 if(m[2]==='apply'&&r.state==='applying'&&ctx.code===r.code&&ctx.status==='Applied'&&amountCents(p.properties['Price before discount']?.number)===r.gross_cents&&amountCents(p.properties['Discount amount']?.number)===r.discount_cents&&amountCents(p.total)===r.net_cents){
  await run(env,"UPDATE discount_redemptions SET state='applied',applied_at=?,synced_at=? WHERE id=? AND state='applying'",Date.now(),Date.now(),r.id);return json({ok:true,price:r.gross_cents/100,discount:r.discount_cents/100,total:r.net_cents/100});
 }
 if(!discountEditable(p))fail(409,'This project is locked. No discount changes made.');
 if(ctx.code&&ctx.code!==r.code)fail(409,'Notion has a different discount code. Review the project.');
 if(m[2]==='void'){
  if(!['pending','voiding'].includes(r.state)||ctx.status==='Applied')fail(409,'Only a pending request may be declined.');
  if(r.state==='pending'){
   const locked=await run(env,"UPDATE discount_redemptions SET state='voiding' WHERE id=? AND state='pending' AND (sync_started_at IS NULL OR sync_started_at<?)",r.id,Date.now()-60000);
   if(locked.meta.changes!==1)fail(409,'Redemption changed or sync is in progress. Reload.');
  }
  // Clear this code only, not price or payment. If Notion is unavailable, preserve the reservation.
  if(ctx.code===r.code)await notion(env,'pages/'+p.id,'PATCH',{properties:{'Discount code':richText(''),'Discount status':richText(''),'Discount terms':richText(''),...discountStamp()}});
  const result=await run(env,"UPDATE discount_redemptions SET state='void',sync_started_at=NULL WHERE id=? AND state='voiding'",r.id);if(result.meta.changes!==1)fail(409,'Redemption changed. Reload.');
  return json({ok:true});
 }
 if(r.state==='voiding')fail(409,'Finish declining the request first.');
 let calc;
 if(r.state==='applying'){
  calc={before:r.gross_cents,discount:r.discount_cents,after:r.net_cents};
  if(calc.after<=amountCents(p.received))fail(409,'Payment amount changed while applying. Review manually before proceeding.');
 }else{
  try{calc=discountedPrice((await readJson(req)).gross,p.received,r.kind,r.value)}catch(e){fail(400,e.message)}
  if(r.state==='pending')await syncClaim(env,p,r);
  const result=await run(env,"UPDATE discount_redemptions SET state='applying',gross_cents=?,discount_cents=?,net_cents=?,synced_at=NULL WHERE id=? AND state=? AND sync_started_at IS NULL AND synced_at IS NOT NULL",calc.before,calc.discount,calc.after,r.id,r.state);
  if(result.meta.changes!==1)fail(409,'Redemption changed. Reload.');
 }
 // Recheck project identity and review locks before writing the negotiated net price.
 const fresh=projectInfo(await notion(env,'pages/'+r.project_id));if(!fresh||fresh.client_email!==r.client_email||!discountEditable(fresh)||discountContext(fresh).code!==r.code||calc.after<=amountCents(fresh.received))fail(409,'Project changed. No price was updated; review before retrying.');
 await notion(env,'pages/'+r.project_id,'PATCH',{properties:{'Discount code':richText(r.code),'Discount terms':richText(terms(r)),'Discount status':richText('Applied'),'Price before discount':{number:calc.before/100},'Discount amount':{number:calc.discount/100},'Final project price':{number:calc.after/100},...discountStamp()}});
 await run(env,"UPDATE discount_redemptions SET state='applied',applied_at=?,synced_at=? WHERE id=? AND state='applying'",Date.now(),Date.now(),r.id);
 return json({ok:true,price:calc.before/100,discount:calc.discount/100,total:calc.after/100});
}

async function prepRoute(req,env,s,path){
 if(path==='/api/preparation'&&req.method==='GET')return json({projects:(await preparationProjects(env,s.email)).map(prepView)});
 const m=path.match(/^\/api\/preparation\/([a-f0-9-]{36})$/i);if(!m||!validId(m[1]))fail(404,'Project not found.');
 const p=projectInfo(await notion(env,'pages/'+m[1]));if(!canPrepare(p)||p.client_email!==s.email)fail(404,'Project not found or preparation has ended.');
 if(req.method==='GET')return json({project:prepView(p),response:rt(p.properties['Session questionnaire'])});
 if(req.method==='POST'){
  if(!await rate(env,'prep:'+await sha(s.email)))fail(429,'Please wait a minute before submitting again.');
  let value;try{value=questionnaireText(guideFor(p),(await readJson(req)).answers)}catch(e){fail(400,e.message)}
  await notion(env,'pages/'+p.id,'PATCH',{properties:{'Session questionnaire':richText(value),'Preparation submitted':{date:{start:new Date().toISOString()}}}});
  return json({ok:true});
 }
 fail(404,'Not found.');
}
// Only invite clients after SignWell completion has been reconciled to Notion.
function preparationInviteReady(p,now){
 const props=p?.properties||{};
 return canPrepare(p,now)&&p.contract==='Signed'&&!!rt(props['Contract document ID']).trim()&&Number.isFinite(Date.parse(props['Contract signed']?.date?.start))&&!/^REVIEW REQUIRED/i.test(rt(props['Contract automation note']));
}
async function preparationJob(env,now){
 const since=Date.parse(env.PORTAL_PREPARATION_LIVE_FROM||'');
 if(!Number.isFinite(since)||env.PORTAL_DELIVERY_ENABLED!=='yes'||!env.NOTION_TOKEN)return;
 const result=await notion(env,'data_sources/'+PROJECTS+'/query','POST',{filter:{and:[confirmedFilter,{property:'Contract status',select:{equals:'Signed'}},{property:'Contract signed',date:{is_not_empty:true}},{property:'Contract document ID',rich_text:{is_not_empty:true}},{timestamp:'created_time',created_time:{on_or_after:new Date(since).toISOString()}},{property:'Shoot date',date:{after:new Date(now).toISOString()}},{property:'Preparation sent',date:{is_empty:true}},{or:[{property:'Payment status',select:{equals:'Deposit paid'}},{property:'Payment status',select:{equals:'Paid in full'}},{property:'Payment status',select:{equals:'Not requested'}}]}]},page_size:30,sorts:[{timestamp:'created_time',direction:'ascending'}]});
 let processed=0;
 for(const row of result.results){
  const p=projectInfo(row);if(!preparationInviteReady(p,now)||!Number.isFinite(Date.parse(row.created_time))||Date.parse(row.created_time)<since||p.properties['Preparation sent']?.date?.start)continue;
  if(processed++>=3)break;
  try{
   if(env.PORTAL_PREPARATION_STANDALONE!=='yes'&&!(await first(env,'SELECT sent_at FROM preparation_mail WHERE project_id=?',p.id))?.sent_at)continue;
   const g=guideFor(p),body='Thank you for completing your agreement with Eastern Light Photography Your '+g.title.toLowerCase()+' preparation guide and private questionnaire are ready. Please sign in with your booking email and share your preferences before the session. Your responses help us prepare for the agreed session. '+(isComplimentary(p.properties)?'Your complimentary booking discount has already been applied. No deposit is due.':'If you have questions about your agreement, please contact the studio.')+'\n\nBefore your session:\n'+g.guide.map((item,i)=>(i+1)+'. '+item).join('\n');
   await run(env,'INSERT OR IGNORE INTO preparation_mail(project_id,claimed_at,client_email,payload) VALUES(?,?,?,?)',p.id,now,p.client_email,body);
   const item=await first(env,'SELECT * FROM preparation_mail WHERE project_id=?',p.id);
   if(!item||item.client_email!==p.client_email)continue;
   if(!item.sent_at){
    // Do not retry an ambiguous send beyond the provider's idempotency window.
    if(now-item.claimed_at>23*HOUR){console.warn('Preparation email needs manual review');continue}
    const id=await mail(env,item.client_email,'Prepare for your photography session | Eastern Light Photography','Let’s prepare for your session.',item.payload,preparationUrl(p.id),'portal-prep-'+p.id);
    if(!id)throw Error('Preparation email acknowledgement missing');
    await run(env,'UPDATE preparation_mail SET sent_at=? WHERE project_id=? AND sent_at IS NULL',now,p.id);
   }
   const sent=await first(env,'SELECT sent_at FROM preparation_mail WHERE project_id=?',p.id);
   if(sent?.sent_at)await notion(env,'pages/'+p.id,'PATCH',{properties:{'Preparation sent':{date:{start:new Date(sent.sent_at).toISOString()}}}});
  }catch{console.warn('Preparation invitation sync pending')}
 }
}
export function canProof(p){return !!(activeBooking(p)&&p.contract==='Signed'&&(isComplimentary(p.properties)||['Deposit paid','Paid in full'].includes(p.payment)&&Number(p.properties.Deposit?.number)>0&&p.received>=p.properties.Deposit.number))}
const proofVisible=g=>!g.test&&!g.archived_at&&!g.deleting_at&&g.state==='draft'&&['open','submitted'].includes(g.proof_state);
async function proofVerify(env,g){let p;try{p=await getProject(env,g)}catch(e){await run(env,'UPDATE galleries SET proof_verified_at=NULL WHERE id=?',g.id);throw e}if(!canProof(p)||(isComplimentary(p.properties)&&!await signedComplimentary(p.properties))){await run(env,'UPDATE galleries SET proof_verified_at=NULL WHERE id=?',g.id);fail(403,'Proofing is unavailable until the booking, deposit and contract are confirmed.')}await run(env,'UPDATE galleries SET proof_verified_at=? WHERE id=?',Date.now(),g.id);return p}
const selectedIds=g=>{try{return JSON.parse(g.proof_selections||'[]')}catch{return []}};
const proofRows=(env,g)=>all(env,'SELECT id,filename,size FROM proof_photos WHERE gallery_id=? ORDER BY created_at,id',g.id);
const proofView=g=>({state:g.proof_state,version:g.proof_version,limit:g.proof_limit,selected:selectedIds(g),submitted:g.proof_submitted_at,notified:!!g.proof_notified_at,synced:!!g.proof_synced_at});
async function proofSync(env,g){
 if(!proofVisible(g)||env.PORTAL_DELIVERY_ENABLED!=='yes')return;
 await proofVerify(env,g);
 if(g.proof_state==='open'&&!g.proof_notified_at){
  if(Date.now()-g.proof_opened_at>23*HOUR){console.warn('Proof invitation needs manual review');return}
  const id=await mail(env,g.client_email,'Select your photographs | Eastern Light Photography','Your proofs are ready.','Your private watermarked previews are available for review. Choose your favorite images within the selection limit and submit them for editing. These are previews only; finished downloads remain subject to your agreement and final payment.',galleryUrl(g),'proof-open-'+g.id+'-'+g.proof_version);
  if(!id)throw Error('Proof email acknowledgement missing');
  await run(env,'UPDATE galleries SET proof_notified_at=? WHERE id=? AND proof_version=?',Date.now(),g.id,g.proof_version);
 }
 if(!g.proof_synced_at){
  const chosen=new Set(selectedIds(g)),photos=await proofRows(env,g),names=photos.filter(p=>chosen.has(p.id)).map(p=>p.filename);
  await notion(env,'pages/'+g.project_id,'PATCH',{properties:{'Proofing status':richText(g.proof_state==='submitted'?'Selections submitted':'Awaiting client selections'),'Proof selections':richText(names.join('\n')),'Proof submitted':{date:g.proof_submitted_at?{start:new Date(g.proof_submitted_at).toISOString()}:null}}});
  const stamped=await run(env,'UPDATE galleries SET proof_synced_at=? WHERE id=? AND proof_version=? AND proof_state=?',Date.now(),g.id,g.proof_version,g.proof_state);if(stamped.meta.changes!==1)await run(env,'UPDATE galleries SET proof_synced_at=NULL WHERE id=?',g.id);
 }
 if(g.proof_state==='submitted'&&!g.proof_admin_notified_at){
  if(Date.now()-g.proof_submitted_at>23*HOUR){console.warn('Proof selection notification needs manual review');return}
  const id=await mail(env,email(env.PORTAL_ADMIN_EMAIL),'Client proof selections received | Eastern Light Photography','Client selections are ready.',g.client_name+' submitted '+selectedIds(g).length+' image selections. Open the studio portal to review the filenames and prepare the final edited photographs.', 'https://'+ADMIN+'/?gallery='+g.id,'proof-submit-'+g.id+'-'+g.proof_version);
  if(!id)throw Error('Proof selection acknowledgement missing');
  await run(env,'UPDATE galleries SET proof_admin_notified_at=? WHERE id=? AND proof_version=?',Date.now(),g.id,g.proof_version);
 }
}
async function proofJob(env){
 const gs=await all(env,"SELECT * FROM galleries WHERE test=0 AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL AND ((proof_state='open' AND (proof_notified_at IS NULL OR proof_synced_at IS NULL)) OR (proof_state='submitted' AND (proof_admin_notified_at IS NULL OR proof_synced_at IS NULL))) ORDER BY proof_opened_at LIMIT 3");
 for(const g of gs)try{await proofSync(env,g)}catch{console.warn('Proofing sync pending')}
}
async function clientProof(req,env,g,sub){
 if(!proofVisible(g)||env.PORTAL_DELIVERY_ENABLED!=='yes')fail(404,'Proofs unavailable.');
 if(sub==='proof'&&req.method==='GET'){await proofVerify(env,g);return json({proof:proofView(g),photos:await proofRows(env,g)})}
 if(sub==='proof/submit'&&req.method==='POST'){
  if(g.proof_state!=='open')fail(409,'Your selections have already been submitted.');
  await proofVerify(env,g);
  const {ids,version}=await readJson(req);
  if(version!==g.proof_version)fail(409,'Proofing was reopened. Refresh the gallery.');
  if(!Array.isArray(ids)||!ids.length||ids.length>200||ids.some(id=>!validId(id))||new Set(ids).size!==ids.length||(g.proof_limit&&ids.length>g.proof_limit))fail(400,'Choose a valid selection within the stated limit.');
  const photos=await proofRows(env,g),actual=new Set(photos.map(p=>p.id));if(ids.some(id=>!actual.has(id)))fail(400,'One or more photographs are not available.');
  const now=Date.now(),r=await run(env,"UPDATE galleries SET proof_state='submitted',proof_selections=?,proof_submitted_at=?,proof_synced_at=NULL,proof_admin_notified_at=NULL WHERE id=? AND proof_state='open' AND proof_version=? AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL",JSON.stringify(ids),now,g.id,g.proof_version);
  if(r.meta.changes!==1)fail(409,'Proofing changed. Please reload.');
  try{await proofSync(env,await first(env,'SELECT * FROM galleries WHERE id=?',g.id))}catch{console.warn('Proofing submission sync pending')}
  return json({ok:true});
 }
 const m=sub.match(/^proof\/([a-f0-9-]{36})$/i);
 if(m&&validId(m[1])&&req.method==='GET'){
  if(!(g.proof_verified_at>Date.now()-30*60000))fail(403,'Refresh the proof gallery to continue.');
  const p=await first(env,'SELECT * FROM proof_photos WHERE gallery_id=? AND id=?',g.id,m[1]);if(!p)fail(404,'Proof unavailable.');
  const o=await env.GALLERIES.get(p.proof_key);if(!o)fail(404,'Proof unavailable.');
  return response(o.body,200,{'Content-Type':'image/jpeg','Content-Length':String(o.size),'Content-Disposition':'inline'});
 }
 fail(404,'Not found.');
}
async function adminProof(req,env,g,sub){
 if(g.test||g.archived_at||g.deleting_at||g.state==='revoked')fail(409,'Proofing is unavailable for this gallery.');
 const photos=await proofRows(env,g);
 if(sub==='proof'&&req.method==='GET')return json({proof:proofView(g),photos});
 const m=sub.match(/^proof\/([a-f0-9-]{36})(?:\/remove)?$/i);
 if(m&&validId(m[1])&&req.method==='GET'){const p=await first(env,'SELECT * FROM proof_photos WHERE gallery_id=? AND id=?',g.id,m[1]);if(!p)fail(404,'Proof unavailable.');const o=await env.GALLERIES.get(p.proof_key);if(!o)fail(404,'Proof unavailable.');return response(o.body,200,{'Content-Type':'image/jpeg','Content-Length':String(o.size)})}
 if(g.state!=='draft')fail(409,'Only draft galleries can be edited.');
 if(sub==='proof/upload'&&req.method==='POST'){
  if(g.proof_state!=='off')fail(409,'Upload proofs before opening proofing.');
  const len=Number(req.headers.get('Content-Length'));if(!Number.isFinite(len)||len<=0||len>2_100_000)fail(413,'Maximum proof upload size is 2 MB.');
  const form=await req.formData(),f=form.get('proof');
  if(!await validFile(f,2_000_000))fail(400,'Upload a watermarked proof JPEG.');
  const id=uuid(),key='g/'+g.id+'/proof/'+id+'.jpg',filename=clean(f.name,120).replace(/[^a-zA-Z0-9._ -]/g,'_');
  if(photos.length>=200)fail(413,'Maximum 200 proof images.');
  await env.GALLERIES.put(key,f,{httpMetadata:{contentType:'image/jpeg'}});
  try{const added=await run(env,"INSERT INTO proof_photos(id,gallery_id,filename,proof_key,size,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM galleries WHERE id=? AND proof_state='off' AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL) AND (SELECT COUNT(*) FROM proof_photos WHERE gallery_id=?)<200",id,g.id,filename,key,f.size,Date.now(),g.id,g.id);if(added.meta.changes!==1)fail(409,'Proofing changed or limit reached.')}catch(e){await env.GALLERIES.delete(key);throw e}
  return json({ok:true},201);
 }
 if(m&&sub.endsWith('/remove')&&req.method==='POST'){
  const p=await first(env,'SELECT * FROM proof_photos WHERE gallery_id=? AND id=?',g.id,m[1]);if(!p)fail(404,'Proof unavailable.');
  const r=await run(env,"DELETE FROM proof_photos WHERE id=? AND gallery_id=? AND EXISTS(SELECT 1 FROM galleries WHERE id=? AND proof_state='off' AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL)",p.id,g.id,g.id);if(r.meta.changes!==1)fail(409,'Proofing is already open.');await env.GALLERIES.delete(p.proof_key);return json({ok:true});
 }
 if(sub==='proof/open'&&req.method==='POST'){
  if(env.PORTAL_DELIVERY_ENABLED!=='yes')fail(409,'Portal delivery is paused.');
  if(!['off','submitted'].includes(g.proof_state)||!photos.length)fail(409,'Upload proof images or wait for the client to submit.');
  const {limit}=await readJson(req);if(!Number.isInteger(limit)||limit<1||limit>photos.length)fail(400,'Set a selection limit between 1 and the number of proofs.');
  await proofVerify(env,g);
  const r=await run(env,"UPDATE galleries SET proof_state='open',proof_limit=?,proof_version=proof_version+1,proof_opened_at=?,proof_notified_at=NULL,proof_submitted_at=NULL,proof_selections='[]',proof_synced_at=NULL,proof_admin_notified_at=NULL WHERE id=? AND proof_version=? AND proof_state IN ('off','submitted') AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL AND (SELECT COUNT(*) FROM proof_photos WHERE gallery_id=?)>=?",limit,Date.now(),g.id,g.proof_version,g.id,limit);
  if(r.meta.changes!==1)fail(409,'Proofing changed. Refresh first.');
  try{await proofSync(env,await first(env,'SELECT * FROM galleries WHERE id=?',g.id))}catch{console.warn('Proofing invitation sync pending')}
  return json({ok:true});
 }
 fail(404,'Not found.');
}

async function prepAndProofJob(env){if(!configured(env))return;try{await preparationJob(env,Date.now())}catch{console.warn('Preparation scheduler unavailable')}try{await proofJob(env)}catch{console.warn('Proof scheduler unavailable')}try{await syncDeliveryAudit(env)}catch{console.warn('Delivery audit sync unavailable')}}
async function syncDeliveryAudit(env){
 const pending=await all(env,"SELECT a.project_id,MAX(a.rowid) AS watermark FROM delivery_audit a LEFT JOIN delivery_audit_sync s ON a.project_id=s.project_id WHERE a.project_id IS NOT NULL GROUP BY a.project_id HAVING MAX(a.rowid)>COALESCE(MAX(s.synced_at),0) ORDER BY watermark LIMIT 2");
 for(const item of pending)try{
  const rows=await all(env,'SELECT payload,signature FROM delivery_audit WHERE project_id=? AND rowid<=? ORDER BY occurred_at,id',item.project_id,item.watermark);
  const events=rows.map(r=>({event:JSON.parse(r.payload),signature:r.signature})).filter(r=>!r.event.test);
  if(!events.length)continue;
  const p=projectInfo(await notion(env,'pages/'+item.project_id));if(!p||events.some(r=>r.event.client_email!==p.client_email))continue;
  const summary=auditSummary(events),date=v=>({date:v?{start:v}:null});
  await notion(env,'pages/'+item.project_id,'PATCH',{properties:{'First download':date(summary.first_download),'Latest download':date(summary.last_download),'Receipt acknowledged':date(summary.receipt_acknowledged),'Delivery evidence':richText(summary.completed_transfers+' completed server transfer(s); '+(summary.receipt_acknowledged?'receipt acknowledged':'receipt not acknowledged')+'. See studio delivery audit.')}});
  await run(env,'INSERT INTO delivery_audit_sync(project_id,synced_at) VALUES(?,?) ON CONFLICT(project_id) DO UPDATE SET synced_at=MAX(synced_at,excluded.synced_at)',item.project_id,item.watermark);
 }catch{console.warn('Delivery audit Notion sync pending')}
}
async function job(env){
 if(!configured(env))return;const now=Date.now();
 await run(env,'DELETE FROM challenges WHERE expires_at<=?',now);
 await run(env,'DELETE FROM sessions WHERE expires_at<=?',now);
 await run(env,'DELETE FROM auth_limits WHERE window<?',Math.floor(now/HOUR)-1);
 await run(env,'DELETE FROM trusted_admin_devices WHERE expires_at<=?',now);
 // Retry deferred Notion cleanup without delaying gallery deletion.
 const pending=await all(env,'SELECT * FROM gallery_link_cleanup ORDER BY COALESCE(checked_at,0),created_at LIMIT 3');
 for(const item of pending)await cleanupGalleryLink(env,item);
 // Prioritize oldest verification across active galleries; no repeated notification after expiry.
 const gs=await all(env,"SELECT * FROM galleries WHERE state IN ('ready','released') AND archived_at IS NULL AND deleting_at IS NULL AND (test=0 OR ?=1) AND (expires_at IS NULL OR expires_at>?) ORDER BY COALESCE(checked_at,0),created_at LIMIT 8",Number(testEnabled(env)),now);
 for(const g of gs)try{await advance(env,g,now)}catch{console.error('Portal gallery job failed')}
}
function view(g){return {id:g.id,title:g.title,client_name:g.client_name,state:g.state,available:available(g),expires_at:g.expires_at,test:!!g.test,proof_state:!g.test&&g.state==='draft'?g.proof_state:'off'}}
async function clientRoute(req,env,s,path,ctx){
 if(path.startsWith('/api/discounts/'))return clientDiscount(req,env,s,path);
 if(path==='/api/preparation'||path.startsWith('/api/preparation/'))return prepRoute(req,env,s,path);
 if(path==='/api/galleries'&&req.method==='GET'){
  const gs=await all(env,"SELECT * FROM galleries WHERE client_email=? AND state!='revoked' AND archived_at IS NULL AND deleting_at IS NULL AND (test=0 OR (test=1 AND ?=1 AND client_email=?)) ORDER BY created_at DESC",s.email,Number(testEnabled(env)),email(env.PORTAL_TEST_EMAIL));
  return json({galleries:gs.map(g=>({...view(g),available:available(g)&&(g.test?testEnabled(env):env.PORTAL_DELIVERY_ENABLED==='yes')}))});
 }
 const m=path.match(/^\/api\/galleries\/([a-f0-9-]{36})(?:\/(.*))?$/i);if(!m||!validId(m[1]))fail(404,'Not found.');
 const g=await first(env,"SELECT * FROM galleries WHERE id=? AND client_email=? AND state!='revoked' AND archived_at IS NULL AND deleting_at IS NULL",m[1],s.email);if(!g)fail(404,'Gallery not found.');
 const sub=m[2]||'';
 if(g.test&&(!testEnabled(env)||g.client_email!==email(env.PORTAL_TEST_EMAIL)))fail(404,'Gallery not found.');
 if(sub==='proof'||sub.startsWith('proof/'))return clientProof(req,env,g,sub);
 if(!sub&&req.method==='GET'){
  let details=null;if(!g.test)try{const p=await getProject(env,g);details={date:p.date,total:p.total,received:p.received,payment:p.complimentary?'Complimentary — no payment due':p.payment,contract:p.contract,invoice:p.invoice,agreement:p.agreement}}catch{}
  const photos=available(g)&&(g.test||env.PORTAL_DELIVERY_ENABLED==='yes')?await all(env,'SELECT p.id,p.filename,p.original_size,EXISTS(SELECT 1 FROM favorites f WHERE f.gallery_id=p.gallery_id AND f.photo_id=p.id AND f.client_email=?) AS favorite FROM photos p WHERE p.gallery_id=? ORDER BY p.created_at,p.id',s.email,g.id):[];
  return json({gallery:{...view(g),available:available(g)&&(g.test||env.PORTAL_DELIVERY_ENABLED==='yes')},details,photos,receipt_acknowledged:await first(env,"SELECT occurred_at FROM delivery_audit WHERE gallery_id=? AND kind='receipt_acknowledged' LIMIT 1",g.id).then(r=>r?.occurred_at||null)});
 }
 if(!available(g)||(!g.test&&env.PORTAL_DELIVERY_ENABLED!=='yes'))fail(403,'Gallery is not available for download.');
 if(sub==='receipt'&&req.method==='POST'){const data=await readJson(req);if(data.confirm!==true)fail(400,'Explicit receipt acknowledgment required.');const old=await first(env,"SELECT occurred_at FROM delivery_audit WHERE gallery_id=? AND kind='receipt_acknowledged' LIMIT 1",g.id);if(!old){try{await appendAudit(env,g,s,req,'receipt_acknowledged','receipt:'+g.id,{statement:'I confirm that I received my photographs.'})}catch(e){if(!await first(env,"SELECT id FROM delivery_audit WHERE gallery_id=? AND kind='receipt_acknowledged' LIMIT 1",g.id))throw e}}return json({ok:true});}
 const photo=sub.match(/^photos\/([a-f0-9-]{36})\/(original|web|favorite)$/i);
 if(photo&&validId(photo[1])){
  const p=await first(env,'SELECT * FROM photos WHERE id=? AND gallery_id=?',photo[1],g.id);if(!p)fail(404,'Image not found.');
  if(photo[2]==='favorite'&&req.method==='POST'){const {favorite}=await readJson(req);if(favorite===true)await run(env,'INSERT OR IGNORE INTO favorites(gallery_id,photo_id,client_email) VALUES(?,?,?)',g.id,p.id,s.email);else await run(env,'DELETE FROM favorites WHERE gallery_id=? AND photo_id=? AND client_email=?',g.id,p.id,s.email);return json({ok:true})}
  if(['original','web'].includes(photo[2])&&req.method==='GET'){
   const obj=await env.GALLERIES.get(p[photo[2]+'_key']);if(!obj)fail(404,'Image unavailable.');
   const attachment=photo[2]==='original'||new URL(req.url).searchParams.has('download');
   const body=attachment?await auditedDownload(env,g,s,req,obj.body,obj.size,[{photo_id:p.id,filename:p.filename,variant:photo[2],size:obj.size,crc32:p[photo[2]+'_crc'],etag:obj.etag||null,sha256:p[photo[2]+'_sha256']||null}],ctx):obj.body;
   return response(body,200,{'Content-Type':'image/jpeg','Content-Length':String(obj.size),'Content-Disposition':photo[2]==='original'||new URL(req.url).searchParams.has('download')?'attachment; filename="'+p.filename.replace(/[^a-zA-Z0-9._ -]/g,'_')+'"':'inline'});
  }
 }
 const zip=sub.match(/^download\/(original|web)(?:\/(\d+))?$/);if(zip&&req.method==='GET'){
  const ps=await all(env,'SELECT * FROM photos WHERE gallery_id=? ORDER BY created_at,id',g.id);
  if(!ps.length)fail(404,'No photos.');
  const part=Number(zip[2]||1);if(!Number.isInteger(part)||part<1||part>Math.ceil(ps.length/40))fail(404,'Download part not found.');
  const selected=ps.slice((part-1)*40,part*40),file=makeZip(zipEntries(selected,zip[1]),env.GALLERIES);
  const manifest=selected.map(p=>({photo_id:p.id,filename:p.filename,variant:zip[1],size:p[zip[1]+'_size'],crc32:p[zip[1]+'_crc'],sha256:p[zip[1]+'_sha256']||null}));
  const body=await auditedDownload(env,g,s,req,file.body,file.size,manifest,ctx);
  return response(body,200,{'Content-Type':'application/zip','Content-Length':String(file.size),'Content-Disposition':'attachment; filename="Eastern-Light-Photography-'+zip[1]+'-gallery-part-'+part+'.zip"'});
 }
 fail(404,'Not found.');
}
async function fileHash(f){if(typeof crypto.DigestStream==='function'){const digest=new crypto.DigestStream('SHA-256');await f.stream().pipeTo(digest);return hex(await digest.digest)}return hex(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))}
const validFile=async(f,max)=>f&&typeof f.arrayBuffer==='function'&&f.size>=4&&f.size<=max&&f.type==='image/jpeg'&&((b)=>b[0]===255&&b[1]===216&&b[2]===255)(new Uint8Array(await f.slice(0,3).arrayBuffer()));
const crcValid=x=>typeof x==='string'&&/^\d{1,10}$/.test(x)&&Number(x)<=0xffffffff;
const retentionUntil=g=>!g.test&&(g.released_at||g.notified_at)?Math.max(g.released_at||0,g.notified_at||0)+365*DAY:null;
function adminView(env,g,storageBytes=0,photoCount=0){
 return {...view(g),available:available(g)&&(g.test?testEnabled(env):env.PORTAL_DELIVERY_ENABLED==='yes'),test_retired:!!g.test&&!testEnabled(env),client_email:g.client_email,project_id:g.project_id,photo_count:photoCount,storage_bytes:storageBytes,note:g.note,access_override:g.access_override,access_override_at:g.access_override_at,access_override_reason:g.access_override_reason,notified_at:g.notified_at,released_at:g.released_at,archived_at:g.archived_at,deleting_at:g.deleting_at,retention_until:retentionUntil(g)};
}
// Notion is not a prerequisite to deleting private files. Retry only the exact old link.
async function cleanupGalleryLink(env,item){
 try{
  const row=await notion(env,'pages/'+item.project_id,'GET',undefined,true);
  if(row.id!==item.project_id||row.parent?.data_source_id?.toLowerCase()!==PROJECTS)throw Error('Notion project identity changed');
  const expected=galleryUrl({id:item.gallery_id});
  if(row.properties?.Gallery?.url===expected)await notion(env,'pages/'+item.project_id,'PATCH',{properties:{Gallery:{url:null},'Gallery ready':{checkbox:false}}},true);
  await run(env,'DELETE FROM gallery_link_cleanup WHERE gallery_id=?',item.gallery_id);
 }catch{
  console.warn('Gallery deleted; Notion link cleanup pending');
  try{await run(env,'UPDATE gallery_link_cleanup SET checked_at=? WHERE gallery_id=?',Date.now(),item.gallery_id)}catch{}
 }
}
async function permanentlyDelete(env,g,data){
 if(data.confirm!=='DELETE'||data.backup_confirmed!==true)fail(400,'Type DELETE and confirm your independent backup.');
 if(retentionUntil(g)>Date.now()&&data.early_deletion_confirmed!==true)fail(409,'Confirm early deletion and that you will meet any outstanding retention obligations.');
 const now=Date.now(),locked=await run(env,'UPDATE galleries SET archived_at=COALESCE(archived_at,?),deleting_at=COALESCE(deleting_at,?),verified_at=NULL WHERE id=?',now,now,g.id);
 if(locked.meta.changes!==1)fail(409,'Gallery changed. Refresh before retrying.');
 let step='storage';
 try{
  const photos=await all(env,'SELECT original_key,web_key FROM photos WHERE gallery_id=?',g.id);
  const proofs=await all(env,'SELECT proof_key FROM proof_photos WHERE gallery_id=?',g.id);
  const keys=[...photos.flatMap(p=>[p.original_key,p.web_key]),...proofs.map(p=>p.proof_key)];
  for(let i=0;i<keys.length;i+=1000)await env.GALLERIES.delete(keys.slice(i,i+1000));
  // Also remove any orphaned upload objects in this specific gallery prefix.
  // All application-created objects are scoped to g/<gallery UUID>/.
  for(let i=0;i<10;i++){
   const objects=await env.GALLERIES.list({prefix:'g/'+g.id+'/',limit:1000});
   if(!objects.objects.length&&!objects.truncated)break;
   if(!objects.objects.length||i===9)throw Error('Gallery storage cleanup incomplete');
   await env.GALLERIES.delete(objects.objects.map(x=>x.key));
  }
  step='database';
  await env.DB.batch([
   ...(!g.test?[env.DB.prepare('INSERT OR IGNORE INTO gallery_link_cleanup(gallery_id,project_id,created_at) VALUES(?,?,?)').bind(g.id,g.project_id,now)]:[]),
   env.DB.prepare('DELETE FROM favorites WHERE gallery_id=?').bind(g.id),
   env.DB.prepare('DELETE FROM photos WHERE gallery_id=?').bind(g.id),
   env.DB.prepare('DELETE FROM proof_photos WHERE gallery_id=?').bind(g.id),
   env.DB.prepare('DELETE FROM galleries WHERE id=? AND deleting_at IS NOT NULL').bind(g.id)
  ]);
 }catch(e){
  // Never unlock a partially deleted gallery, and permit manual retry only.
  console.warn('Gallery permanent deletion incomplete: '+step);
  fail(502,'Deletion blocked during '+step+' cleanup. Gallery access is locked. Retry permanent deletion.');
 }
 if(!g.test)await cleanupGalleryLink(env,{gallery_id:g.id,project_id:g.project_id});
 return json({ok:true});
}
async function adminRoute(req,env,s,path){
 if(path==='/api/email'||path.startsWith('/api/email/'))return json(await inboxRoute(req,env,path));
 if(path==='/api/discounts'||path.startsWith('/api/discounts/'))return adminDiscount(req,env,s,path);
 if(path==='/api/delivery-audit'&&req.method==='GET'){
  const rows=await all(env,"SELECT gallery_id,project_id,client_email,MAX(occurred_at) AS last_event,COUNT(*) AS events FROM delivery_audit GROUP BY gallery_id,project_id,client_email ORDER BY last_event DESC");return json({galleries:rows});
 }
 const audit=path.match(/^\/api\/delivery-audit\/([a-f0-9-]{36})(?:\/(export))?$/i);
 if(audit&&validId(audit[1])&&req.method==='GET'){
  const rows=await auditRows(env,audit[1]),summary=auditSummary(rows);
  if(audit[2]){const checks=await Promise.all(rows.map(async r=>r.signature===await signAudit(env.PORTAL_AUTH_SECRET,JSON.stringify(r.event))));let project=null;const pid=rows.find(r=>r.event.project_id)?.event.project_id;if(pid)try{const p=projectInfo(await notion(env,'pages/'+pid));if(p&&rows.every(r=>r.event.client_email===p.client_email))project={source:'Current Notion project references; reconcile against Stripe and SignWell before submitting',project_id:p.id,title:p.title,booking_uid:rt(p.properties['Booking UID']),session_date:p.date,contract_document_id:rt(p.properties['Contract document ID']),contract_signed_on:p.properties['Contract signed']?.date?.start||null,signed_agreement:p.agreement,payment_reference:rt(p.properties['Payment reference']),stripe_invoice_id:rt(p.properties['Stripe invoice ID']),invoice_url:p.invoice,quoted_total:p.total,recorded_received:p.received,recorded_payment_status:p.payment};}catch{}const packet={version:1,generated_at:new Date().toISOString(),gallery_id:audit[1],project,summary,integrity:checks.every(Boolean)?'HMAC verified':'signature mismatch or secret rotated',limitation:'Server stream completion is not proof of saving or viewing on a client device. A receipt acknowledgment is a separate client statement.',events:rows};return json(packet,200,{'Content-Disposition':'attachment; filename="Eastern-Light-Photography-delivery-evidence-'+audit[1]+'.json"'});}
  return json({summary,events:rows.map(({event:e})=>({kind:e.kind,occurred_at:e.occurred_at,request_id:e.request_id,outcome:e.outcome,bytes_streamed:e.bytes_streamed,expected_bytes:e.expected_bytes,manifest:e.manifest}))});
 }
 if(path==='/api/galleries'&&req.method==='GET'){
  const gs=await all(env,'SELECT g.*, COALESCE(p.photo_count,0) AS photo_count,COALESCE(p.storage_bytes,0)+COALESCE(pr.proof_bytes,0) AS storage_bytes FROM galleries g LEFT JOIN (SELECT gallery_id,COUNT(*) AS photo_count,SUM(original_size+web_size) AS storage_bytes FROM photos GROUP BY gallery_id) p ON p.gallery_id=g.id LEFT JOIN (SELECT gallery_id,SUM(size) AS proof_bytes FROM proof_photos GROUP BY gallery_id) pr ON pr.gallery_id=g.id ORDER BY created_at DESC');
  return json({test_enabled:testEnabled(env),delivery_status:deliveryStatus(env),galleries:gs.map(g=>adminView(env,g,g.storage_bytes,g.photo_count)),storage:{bytes:gs.reduce((n,g)=>n+g.storage_bytes,0),photos:gs.reduce((n,g)=>n+g.photo_count,0),archived:gs.filter(g=>g.archived_at).length}});
 }
 if(path==='/api/projects'&&req.method==='GET'){
  const result=await notion(env,'data_sources/'+PROJECTS+'/query','POST',{filter:{or:[{property:'Booking status',select:{equals:'Confirmed'}},{property:'Booking status',select:{equals:'Rescheduled'}}]},page_size:50,sorts:[{timestamp:'last_edited_time',direction:'descending'}]},true);
  return json({projects:result.results.map(projectInfo).filter(Boolean).map(({properties,...p})=>p)});
 }
 if(path==='/api/galleries'&&req.method==='POST'){
  const data=await readJson(req);let p,test=0;
  if(data.test===true){if(!testEnabled(env))fail(403,'Test gallery creation is disabled in production.');test=1;const addr=email(env.PORTAL_TEST_EMAIL);if(!validEmail(addr))fail(503,'Set the test recipient first.');p={id:null,client_email:addr,client_name:'Test client',title:'TEST — Client gallery'}}
  else{if(!validId(data.project_id))fail(400,'Choose a valid Notion project.');p=projectInfo(await notion(env,'pages/'+data.project_id));if(!p||!['Confirmed','Rescheduled'].includes(p.booking))fail(400,'Select a confirmed project.');}
  const exists=p.id&&await first(env,'SELECT id FROM galleries WHERE project_id=?',p.id);if(exists)return json({id:exists.id});
  const id=uuid();await run(env,'INSERT INTO galleries(id,project_id,client_email,client_name,title,test,created_at) VALUES(?,?,?,?,?,?,?)',id,p.id,p.client_email,p.client_name,p.title,test,Date.now());return json({id},201);
 }
 const m=path.match(/^\/api\/galleries\/([a-f0-9-]{36})(?:\/(.*))?$/i);if(!m||!validId(m[1]))fail(404,'Not found.');
 const g=await first(env,'SELECT * FROM galleries WHERE id=?',m[1]);if(!g)fail(404,'Gallery not found.');
 const sub=m[2]||'';
 if(sub==='proof'||sub.startsWith('proof/'))return adminProof(req,env,g,sub);
 if(!sub&&req.method==='GET'){const proofBytes=await first(env,'SELECT COALESCE(SUM(size),0) AS size FROM proof_photos WHERE gallery_id=?',g.id);const ps=await all(env,'SELECT id,filename,original_size,web_size,(SELECT COUNT(*) FROM favorites f WHERE f.photo_id=p.id) AS favorite FROM photos p WHERE gallery_id=? ORDER BY created_at,id',g.id);return json({gallery:adminView(env,g,ps.reduce((n,p)=>n+p.original_size+p.web_size,0)+proofBytes.size,ps.length),photos:ps,link:galleryUrl(g)})}
 if(sub==='delete'&&req.method==='POST')return permanentlyDelete(env,g,await readJson(req));
 if(g.deleting_at)fail(409,'Deletion is in progress. Retry permanent deletion.');
 if(g.test&&!testEnabled(env)&&req.method!=='GET'&&!['archive','revoke'].includes(sub))fail(409,'This retired test gallery cannot be reactivated. Archive or delete it instead.');
 if(sub==='archive'&&req.method==='POST'){
  await run(env,'UPDATE galleries SET archived_at=COALESCE(archived_at,?),verified_at=NULL WHERE id=? AND deleting_at IS NULL',Date.now(),g.id);
  return json({ok:true});
 }
 if(sub==='restore'&&req.method==='POST'){
  if(!g.archived_at&&g.state!=='revoked')fail(409,'Gallery is not archived or revoked.');
  // Archival never changes the underlying state. Revocation can be explicitly
  // reversed, but never bypasses payment re-verification or an expired date.
  await run(env,"UPDATE galleries SET archived_at=NULL,verified_at=NULL,state=CASE WHEN state='revoked' THEN CASE WHEN released_at IS NOT NULL THEN 'released' WHEN revoked_from IN ('draft','ready') THEN revoked_from WHEN synced_at IS NOT NULL THEN 'ready' ELSE 'draft' END ELSE state END,revoked_from=NULL WHERE id=? AND deleting_at IS NULL",g.id);
  await advance(env,await first(env,'SELECT * FROM galleries WHERE id=?',g.id));
  return json({ok:true});
 }
 if(sub==='extend'&&req.method==='POST'){
  if(g.archived_at||g.state!=='released'||!g.expires_at)fail(409,'Restore a previously released gallery before extending access.');
  const {days}=await readJson(req);
  if(!Number.isInteger(days)||days<1||days>365)fail(400,'Choose 1 to 365 extra days.');
  const result=await run(env,"UPDATE galleries SET expires_at=MAX(expires_at,?)+?,verified_at=NULL,reminder_at=NULL,delivered_synced_at=NULL WHERE id=? AND state='released' AND archived_at IS NULL AND deleting_at IS NULL",Date.now(),days*DAY,g.id);
  if(result.meta.changes!==1)fail(409,'Gallery changed.');
  await advance(env,await first(env,'SELECT * FROM galleries WHERE id=?',g.id));
  return json({ok:true});
 }
 if(g.archived_at&&req.method!=='GET')fail(409,'Restore the archived gallery before editing.');
 if(sub==='upload'&&req.method==='POST'){
  if(g.state!=='draft')fail(409,'Only draft galleries accept uploads.');
  const len=Number(req.headers.get('Content-Length'));if(!Number.isFinite(len)||len<=0||len>60_000_000)fail(413,'Maximum upload size is 60 MB.');
  const form=await req.formData(),orig=form.get('original'),web=form.get('web'),oc=form.get('original_crc'),wc=form.get('web_crc');
  if(!await validFile(orig,50_000_000)||!await validFile(web,5_000_000)||!crcValid(oc)||!crcValid(wc))fail(400,'Upload a JPEG plus its web-size JPEG.');
  const stats=await first(env,'SELECT COUNT(*) AS count,COALESCE(SUM(original_size+web_size),0) AS size FROM photos WHERE gallery_id=?',g.id);
  if(stats.count>=MAX_PHOTOS||stats.size+orig.size+web.size>MAX_BYTES)fail(413,'Gallery limit: 500 photos or 2 GB.');
  const id=uuid(),o='g/'+g.id+'/'+id+'-original.jpg',w='g/'+g.id+'/'+id+'-web.jpg',name=clean(orig.name,120).replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/\.jpe?g$/i,'')+'.jpg';
  try{const oh=await fileHash(orig),wh=await fileHash(web);await env.GALLERIES.put(o,orig,{httpMetadata:{contentType:'image/jpeg'}});await env.GALLERIES.put(w,web,{httpMetadata:{contentType:'image/jpeg'}});
   const added=await run(env,"INSERT INTO photos(id,gallery_id,filename,original_key,web_key,original_size,web_size,original_crc,web_crc,created_at,original_sha256,web_sha256) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM galleries WHERE id=? AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL) AND (SELECT COUNT(*) FROM photos WHERE gallery_id=?)<? AND (SELECT COALESCE(SUM(original_size+web_size),0) FROM photos WHERE gallery_id=?)+?<=?",id,g.id,name,o,w,orig.size,web.size,Number(oc),Number(wc),Date.now(),oh,wh,g.id,g.id,MAX_PHOTOS,g.id,orig.size+web.size,MAX_BYTES);
   if(added.meta.changes!==1)throw new Failure(409,'Gallery changed or limit reached.');
  }catch(e){await Promise.allSettled([env.GALLERIES.delete(o),env.GALLERIES.delete(w)]);throw e}
  return json({ok:true,id},201);
 }
 if(sub==='ready'&&req.method==='POST'){
  if(g.state!=='draft')fail(409,'Gallery is not a draft.');
  if(g.proof_state==='open')fail(409,'Wait for client proof selections before preparing delivery.');
  if(g.proof_state==='submitted'&&!g.proof_synced_at)fail(409,'Wait for selections to sync to Notion before preparing delivery.');
  if(!await first(env,'SELECT id FROM photos WHERE gallery_id=? LIMIT 1',g.id))fail(400,'Upload photographs first.');
  if(!g.test)await getProject(env,g);
  const marked=await run(env,"UPDATE galleries SET state='ready' WHERE id=? AND state='draft' AND (proof_state='off' OR (proof_state='submitted' AND proof_synced_at IS NOT NULL)) AND archived_at IS NULL AND deleting_at IS NULL",g.id);if(marked.meta.changes!==1)fail(409,'Gallery changed; refresh and try again.');
  const fresh=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);await advance(env,fresh);return json({ok:true});
 }
 if(sub==='access-status'&&req.method==='POST'){
  const data=await readJson(req),mode=data.mode,reason=clean(data.reason,500);
  if(!['automatic','hold','release'].includes(mode)||!reason)fail(400,'Choose an access status and enter a reason.');
  if(!['ready','released'].includes(g.state))fail(409,'Mark the gallery ready or restore access first.');
  if(mode==='release'){
   if(g.expires_at&&g.expires_at<=Date.now())fail(409,'Extend the expired gallery before releasing.');
   if(!await first(env,'SELECT id FROM photos WHERE gallery_id=? LIMIT 1',g.id))fail(409,'Upload final photographs first.');
   if(!await checkManualRelease(env,g))fail(409,'Manual release requires a valid gallery recipient and live delivery enabled.');
  }
  const changed=await run(env,"UPDATE galleries SET access_override=?,access_override_at=?,access_override_by=?,access_override_reason=?,verified_at=NULL,note='' WHERE id=? AND state IN ('ready','released') AND archived_at IS NULL AND deleting_at IS NULL AND access_override=? AND COALESCE(access_override_at,0)=?",mode,Date.now(),s.email,reason,g.id,g.access_override,g.access_override_at||0);
  if(changed.meta.changes!==1)fail(409,'Gallery changed; refresh and try again.');
  if(mode!=='hold')await advance(env,g);
  return json({ok:true});
 }
 if(sub==='recheck'&&req.method==='POST'){await advance(env,g);return json({ok:true})}
 if(sub==='revoke'&&req.method==='POST'){await run(env,"UPDATE galleries SET revoked_from=CASE WHEN state!='revoked' THEN state ELSE revoked_from END,state='revoked',verified_at=NULL WHERE id=? AND archived_at IS NULL AND deleting_at IS NULL",g.id);return json({ok:true})}
 const remove=sub.match(/^photos\/([a-f0-9-]{36})\/remove$/i);
 if(remove&&req.method==='POST'){
  if(g.state!=='draft')fail(409,'Only draft photos can be removed.');
  const p=await first(env,'SELECT * FROM photos WHERE id=? AND gallery_id=?',remove[1],g.id);if(!p)fail(404,'Image unavailable.');
  const result=await run(env,"DELETE FROM photos WHERE id=? AND gallery_id=? AND EXISTS(SELECT 1 FROM galleries WHERE id=? AND state='draft' AND archived_at IS NULL AND deleting_at IS NULL)",p.id,g.id,g.id);
  if(result.meta.changes!==1)fail(409,'Gallery changed.');
  await Promise.allSettled([env.GALLERIES.delete(p.original_key),env.GALLERIES.delete(p.web_key)]);
  return json({ok:true});
 }
 const preview=sub.match(/^photos\/([a-f0-9-]{36})\/web$/i);
 if(preview&&req.method==='GET'){const p=await first(env,'SELECT * FROM photos WHERE id=? AND gallery_id=?',preview[1],g.id);if(!p)fail(404,'Image unavailable.');const o=await env.GALLERIES.get(p.web_key);if(!o)fail(404,'Image unavailable.');return response(o.body,200,{'Content-Type':'image/jpeg','Content-Length':String(o.size)})}
 fail(404,'Not found.');
}
export default {async fetch(req,env,ctx){
 try{
  const url=new URL(req.url),role=[ADMIN,LEGACY_ADMIN].includes(url.hostname)?'admin':[CLIENT,LEGACY_CLIENT].includes(url.hostname)?'client':null,path=url.pathname;
  if(!role)return response('Not found',404);
  if(path==='/robots.txt')return response('User-agent: *\nDisallow: /\n',200,{'Content-Type':'text/plain'});
  if(path==='/')return response(shell(role),200,{'Content-Type':'text/html; charset=utf-8'});
  if(path==='/portal.css')return response(css,200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/portal.js')return response(script,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(!path.startsWith('/api/'))return response('Not found',404);
  if(!configured(env))fail(503,'Portal setup is not complete.');
  if(req.method!=='GET'&&req.headers.get('Origin')!==url.origin)fail(403,'Invalid request origin.');
  if(path==='/api/client-access/login'&&req.method==='POST'&&role==='client')return await clientAccessSignIn(req,env);
  if(path==='/api/sign-in'&&req.method==='POST')return await startAuth(req,env,role);
  if(path==='/api/verify'&&req.method==='POST')return await finishAuth(req,env,role);
  if(path==='/api/admin-pin/login'&&req.method==='POST'&&role==='admin')return await pinSignIn(req,env);
  const s=await session(req,env,role);
  if(path==='/api/session'&&req.method==='GET'){
   if(role!=='admin')return json({signed_in:!!s,role,preparation:'v1',proofing:'v1',discounts:'v1',client_access:'v1',delivery_audit:'v1'});
   const addr=email(env.PORTAL_ADMIN_EMAIL),settings=await pinSettings(env,addr);
   return json({signed_in:!!s,role,gallery_management:'v5',delivery_audit:'v1',preparation:'v1',proofing:'v1',discounts:'v1',delivery_status:deliveryStatus(env),test_mode:testEnabled(env),pin_available:!!await trustedDevice(req,env,addr,settings),...(s?{pin_configured:!!settings,pin_setup_allowed:!!s.email_verified_at&&s.email_verified_at>Date.now()-10*60000}:{})});
  }
  if(!s)fail(401,'Sign in to continue.');
  if(path==='/api/admin-pin/setup'&&role==='admin'&&req.method==='POST')return await setAdminPin(req,env,s);
  if(path==='/api/sign-out'&&req.method==='POST'){await run(env,'DELETE FROM sessions WHERE digest=?',s.digest);return json({ok:true},200,{'Set-Cookie':cookie('',0)})}
  return await (role==='admin'?adminRoute:clientRoute)(req,env,s,path,ctx);
 }catch(e){if(e instanceof Failure||e instanceof InboxError)return json({error:e.message},e.status);console.error('Portal request failed');return json({error:'Something went wrong. Please try again or contact us.'},502)}
},async scheduled(controller,env,ctx){ctx.waitUntil((controller.cron==='5,20,35,50 * * * *'?prepAndProofJob(env):job(env)).catch(()=>console.error('Portal scheduled job failed')))}};



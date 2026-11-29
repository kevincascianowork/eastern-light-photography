import {shell,css,script} from './ui.mjs';
import {makeZip,zipEntries} from './zip.mjs';
const CLIENT='clients.longislandphotoco.com', ADMIN='admin.longislandphotoco.com';
const PROJECTS='426985ec-6c41-81a6-906a-000b5934bc6c', FROM='inquiry@longislandphotoco.com';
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
const validPin=p=>typeof p==='string'&&/^\d{8}$/.test(p);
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
 if(!validEmail(addr)||!validPin(pin))fail(400,'Enter your studio email and eight-digit PIN.');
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
 if(!validPin(data.pin)||data.pin!==data.confirm_pin)fail(400,'Enter matching eight-digit PINs.');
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
const configured=env=>env.DB&&env.GALLERIES&&env.AUTH_LIMIT&&env.RESEND_API_KEY&&env.PORTAL_AUTH_SECRET?.length>=32&&validEmail(email(env.PORTAL_ADMIN_EMAIL));
async function readJson(req){if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON required');if(Number(req.headers.get('Content-Length')||0)>10000)fail(413,'Request too large');const t=await req.text();if(t.length>10000)fail(413,'Request too large');try{return JSON.parse(t)}catch{fail(400,'Invalid request')}}
async function hmac(env,value){const k=await crypto.subtle.importKey('raw',enc.encode(env.PORTAL_AUTH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(value)))}
const eq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
async function rate(env,key){return (await env.AUTH_LIMIT.limit({key})).success}
async function mail(env,to,subject,heading,body,action=null,idem=null,otp=false){
 const b=escaped(body),link=action?'<p style="margin:28px 0"><a style="padding:14px 22px;background:#22241f;color:#f1efe5;text-decoration:none;display:inline-block" href="'+escaped(action)+'">Open your client portal</a></p>':'';
 const html='<!doctype html><html><body style="margin:0;background:#e3e1d4;color:#22241f;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" style="max-width:620px;background:#f1efe5"><tr><td align="center" style="background:#22241f;color:#f1efe5;padding:32px"><p style="font-size:11px;letter-spacing:2px">EST. 2026 · LONG ISLAND, NY</p><h1 style="font:normal 30px Georgia">LONG ISLAND PHOTO CO.</h1></td></tr><tr><td style="padding:32px"><h2 style="font:normal 30px Georgia">'+escaped(heading)+'</h2><p style="line-height:1.7">'+b+'</p>'+link+'<p>Kevin Catizone-Casciano<br>Long Island Photo Co.</p></td></tr><tr><td align="center" style="padding:24px;background:#22241f;color:#f1efe5">inquiry@longislandphotoco.com</td></tr></table></td></tr></table></body></html>';
 const payload=JSON.stringify({from:'Long Island Photo Co. <'+FROM+'>',to:[to],reply_to:FROM,subject,html,text:heading+'\n\n'+body+(action?'\n\n'+action:'')+'\n\nKevin Catizone-Casciano\nLong Island Photo Co.'});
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
async function startAuth(req,env,role){
 const data=await readJson(req),addr=email(data.email),id=uuid();
 if(!validEmail(addr))fail(400,'Enter a valid email address.');
 const ip=req.headers.get('CF-Connecting-IP')||'unknown';
 // Real rate-limit feedback, independent of whether the submitted address is registered.
 if(!await rate(env,'start:ip:'+ip)||!await rate(env,'start:email:'+await sha(addr)))fail(429,'Too many code requests. Wait a minute, then try again.');
 const window=Math.floor(Date.now()/HOUR),key=await sha(role+'|'+addr);
 const gate=await run(env,'INSERT INTO auth_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 WHERE count<8',key,window);
 if(gate.meta.changes!==1)fail(429,'Too many code requests. Try again after the next hour.');
 const allowed=role==='admin'?addr===email(env.PORTAL_ADMIN_EMAIL):!!await first(env,"SELECT id FROM galleries WHERE client_email=? AND state!='revoked' LIMIT 1",addr);
 if(!allowed)return json({challenge:id}); // Do not reveal whether a client exists.
 // Rejection sampling for unbiased 6 digit codes.
 let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0]}while(n>=4294000000);
 const code=String(n%1000000).padStart(6,'0'),now=Date.now(),digest=await hmac(env,id+'|'+role+'|'+addr+'|'+code);
 await run(env,'INSERT INTO challenges(id,email,role,digest,expires_at) VALUES(?,?,?,?,?)',id,addr,role,digest,now+10*60000);
 const start=Date.now();
 try{
  const providerId=await mail(env,addr,'Your secure sign-in code | Long Island Photo Co.','Your sign-in code: '+code,'Enter this six-digit code in the '+(role==='admin'?'administrator':'client')+' portal. It expires in 10 minutes. If you did not request this code, ignore this email.',null,'portal-auth-'+id,true);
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
 if(role==='client'&&!await first(env,"SELECT id FROM galleries WHERE client_email=? AND state!='revoked' LIMIT 1",c.email))fail(403,'Access denied.');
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
 total:p['Final project price']?.number??null,received:p['Total received']?.number??null,payment:p['Payment status']?.select?.name||'Pending',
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
async function checkPayment(env,g){
 if(g.test)return validEmail(email(env.PORTAL_TEST_EMAIL))&&g.client_email===email(env.PORTAL_TEST_EMAIL);
 if(env.PORTAL_DELIVERY_ENABLED!=='yes'||!/^rk_live_/.test(env.STRIPE_PORTAL_READ_KEY||''))return false;
 const info=await getProject(env,g),id=rt(info.properties['Stripe invoice ID']);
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
export function available(g,now=Date.now()){return g.state==='released'&&g.expires_at>now&&g.verified_at>now-60*60000}
async function syncReady(env,g){
 if(g.test)return;
 const info=await getProject(env,g);
 const existing=info.properties.Gallery?.url;
 if(existing&&existing!==galleryUrl(g))fail(409,'Existing gallery link differs; review Notion before continuing.');
 await notion(env,'pages/'+g.project_id,'PATCH',{properties:{'Gallery ready':{checkbox:true},Gallery:{url:galleryUrl(g)}}});
 await run(env,'UPDATE galleries SET synced_at=? WHERE id=?',Date.now(),g.id);
}
async function advance(env,g,now=Date.now()){
 if(!['ready','released'].includes(g.state))return;
 await run(env,'UPDATE galleries SET checked_at=? WHERE id=?',now,g.id);
 if(g.expires_at&&g.expires_at<=now)return;
 if(g.state==='ready'&&!g.test&&!g.synced_at){try{await syncReady(env,g)}catch{await run(env,"UPDATE galleries SET note='Notion sync failed. Review connection.' WHERE id=?",g.id);return}}
 let ok=false;
 try{ok=await checkPayment(env,g)}catch{await run(env,"UPDATE galleries SET verified_at=NULL,note='Payment verification unavailable.' WHERE id=?",g.id);return}
 if(!ok){await run(env,"UPDATE galleries SET verified_at=NULL,note='Awaiting verified payment or delivery activation.' WHERE id=?",g.id);return}
 await run(env,"UPDATE galleries SET state='released',released_at=COALESCE(released_at,?),expires_at=COALESCE(expires_at,?),verified_at=?,note='' WHERE id=? AND state IN ('ready','released')",now,now+90*DAY,now,g.id);
 const fresh=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);
 if(!fresh||!available(fresh,now))return;
 if(!fresh.notified_at){
  try{await mail(env,fresh.client_email,(fresh.test?'TEST — ':'')+'Your photographs are ready | Long Island Photo Co.','Your photographs are ready.','Your gallery is now available. Sign in to view and download your images. Access is available for 90 days from release.',galleryUrl(fresh),'portal-delivery-'+fresh.id);
   await run(env,'UPDATE galleries SET notified_at=? WHERE id=?',now,fresh.id);
  }catch{await run(env,"UPDATE galleries SET note='Delivery email failed. Will retry.' WHERE id=?",fresh.id)}
 }
 const sent=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);
 if(!sent.test&&sent.notified_at&&!sent.delivered_synced_at&&available(sent,now)){
  try{
   const info=await getProject(env,sent);
   if(info.properties.Gallery?.url!==galleryUrl(sent))throw Error('Gallery URL changed');
   const stage=info.properties.Stage?.select?.name;
   await notion(env,'pages/'+sent.project_id,'PATCH',{properties:{'Gallery delivered on':{date:{start:new Date(sent.notified_at).toISOString()}},'Gallery expires':{date:{start:new Date(sent.expires_at).toISOString()}},'Archive until':{date:{start:new Date(sent.released_at+365*DAY).toISOString()}},...(['Shot','Editing'].includes(stage)?{Stage:{select:{name:'Delivered'}}}:{})}});
   await run(env,'UPDATE galleries SET delivered_synced_at=? WHERE id=?',now,sent.id);
  }catch{await run(env,"UPDATE galleries SET note='Delivery email sent; Notion delivery-date sync pending.' WHERE id=?",sent.id)}
 }
 if(sent.notified_at&&!fresh.reminder_at&&fresh.expires_at-now<=7*DAY){
  try{await mail(env,fresh.client_email,(fresh.test?'TEST — ':'')+'Gallery access ends soon | Long Island Photo Co.','A reminder to download your photographs.','Your gallery access ends within seven days. Please download your files and keep a personal backup.',galleryUrl(fresh),'portal-expiry-'+fresh.id);await run(env,'UPDATE galleries SET reminder_at=? WHERE id=?',now,fresh.id)}catch{}
 }
}
async function job(env){
 if(!configured(env))return;const now=Date.now();
 await run(env,'DELETE FROM challenges WHERE expires_at<=?',now);
 await run(env,'DELETE FROM sessions WHERE expires_at<=?',now);
 await run(env,'DELETE FROM auth_limits WHERE window<?',Math.floor(now/HOUR)-1);
 await run(env,'DELETE FROM trusted_admin_devices WHERE expires_at<=?',now);
 // Prioritize oldest verification across active galleries; no repeated notification after expiry.
 const gs=await all(env,"SELECT * FROM galleries WHERE state IN ('ready','released') AND (expires_at IS NULL OR expires_at>?) ORDER BY COALESCE(checked_at,0),created_at LIMIT 8",now);
 for(const g of gs)try{await advance(env,g,now)}catch{console.error('Portal gallery job failed')}
}
function view(g){return {id:g.id,title:g.title,client_name:g.client_name,state:g.state,available:available(g),expires_at:g.expires_at,test:!!g.test}}
async function clientRoute(req,env,s,path){
 if(path==='/api/galleries'&&req.method==='GET'){
  const gs=await all(env,"SELECT * FROM galleries WHERE client_email=? AND state!='revoked' ORDER BY created_at DESC",s.email);
  return json({galleries:gs.map(view)});
 }
 const m=path.match(/^\/api\/galleries\/([a-f0-9-]{36})(?:\/(.*))?$/i);if(!m||!validId(m[1]))fail(404,'Not found.');
 const g=await first(env,"SELECT * FROM galleries WHERE id=? AND client_email=? AND state!='revoked'",m[1],s.email);if(!g)fail(404,'Gallery not found.');
 const sub=m[2]||'';
 if(g.test&&g.client_email!==email(env.PORTAL_TEST_EMAIL))fail(404,'Gallery not found.');
 if(!sub&&req.method==='GET'){
  let details=null;if(!g.test)try{const p=await getProject(env,g);details={date:p.date,total:p.total,received:p.received,payment:p.payment,contract:p.contract,invoice:p.invoice,agreement:p.agreement}}catch{}
  const photos=available(g)&&(g.test||env.PORTAL_DELIVERY_ENABLED==='yes')?await all(env,'SELECT p.id,p.filename,p.original_size,EXISTS(SELECT 1 FROM favorites f WHERE f.gallery_id=p.gallery_id AND f.photo_id=p.id AND f.client_email=?) AS favorite FROM photos p WHERE p.gallery_id=? ORDER BY p.created_at,p.id',s.email,g.id):[];
  return json({gallery:{...view(g),available:available(g)&&(g.test||env.PORTAL_DELIVERY_ENABLED==='yes')},details,photos});
 }
 if(!available(g)||(!g.test&&env.PORTAL_DELIVERY_ENABLED!=='yes'))fail(403,'Gallery is not available for download.');
 const photo=sub.match(/^photos\/([a-f0-9-]{36})\/(original|web|favorite)$/i);
 if(photo&&validId(photo[1])){
  const p=await first(env,'SELECT * FROM photos WHERE id=? AND gallery_id=?',photo[1],g.id);if(!p)fail(404,'Image not found.');
  if(photo[2]==='favorite'&&req.method==='POST'){const {favorite}=await readJson(req);if(favorite===true)await run(env,'INSERT OR IGNORE INTO favorites(gallery_id,photo_id,client_email) VALUES(?,?,?)',g.id,p.id,s.email);else await run(env,'DELETE FROM favorites WHERE gallery_id=? AND photo_id=? AND client_email=?',g.id,p.id,s.email);return json({ok:true})}
  if(['original','web'].includes(photo[2])&&req.method==='GET'){
   const obj=await env.GALLERIES.get(p[photo[2]+'_key']);if(!obj)fail(404,'Image unavailable.');
   return response(obj.body,200,{'Content-Type':'image/jpeg','Content-Length':String(obj.size),'Content-Disposition':photo[2]==='original'||new URL(req.url).searchParams.has('download')?'attachment; filename="'+p.filename.replace(/[^a-zA-Z0-9._ -]/g,'_')+'"':'inline'});
  }
 }
 const zip=sub.match(/^download\/(original|web)(?:\/(\d+))?$/);if(zip&&req.method==='GET'){
  const ps=await all(env,'SELECT * FROM photos WHERE gallery_id=? ORDER BY created_at,id',g.id);
  if(!ps.length)fail(404,'No photos.');
  const part=Number(zip[2]||1);if(!Number.isInteger(part)||part<1||part>Math.ceil(ps.length/40))fail(404,'Download part not found.');
  const file=makeZip(zipEntries(ps.slice((part-1)*40,part*40),zip[1]),env.GALLERIES);
  return response(file.body,200,{'Content-Type':'application/zip','Content-Length':String(file.size),'Content-Disposition':'attachment; filename="LIPC-'+zip[1]+'-gallery-part-'+part+'.zip"'});
 }
 fail(404,'Not found.');
}
const validFile=async(f,max)=>f&&typeof f.arrayBuffer==='function'&&f.size>=4&&f.size<=max&&f.type==='image/jpeg'&&((b)=>b[0]===255&&b[1]===216&&b[2]===255)(new Uint8Array(await f.slice(0,3).arrayBuffer()));
const crcValid=x=>typeof x==='string'&&/^\d{1,10}$/.test(x)&&Number(x)<=0xffffffff;
async function adminRoute(req,env,s,path){
 if(path==='/api/galleries'&&req.method==='GET'){
  const gs=await all(env,'SELECT g.*, (SELECT COUNT(*) FROM photos p WHERE p.gallery_id=g.id) AS photo_count FROM galleries g ORDER BY created_at DESC LIMIT 200');
  return json({galleries:gs.map(g=>({...view(g),client_email:g.client_email,project_id:g.project_id,photo_count:g.photo_count,note:g.note,notified_at:g.notified_at}))});
 }
 if(path==='/api/projects'&&req.method==='GET'){
  const result=await notion(env,'data_sources/'+PROJECTS+'/query','POST',{filter:{or:[{property:'Booking status',select:{equals:'Confirmed'}},{property:'Booking status',select:{equals:'Rescheduled'}}]},page_size:50,sorts:[{timestamp:'last_edited_time',direction:'descending'}]},true);
  return json({projects:result.results.map(projectInfo).filter(Boolean).map(({properties,...p})=>p)});
 }
 if(path==='/api/galleries'&&req.method==='POST'){
  const data=await readJson(req);let p,test=0;
  if(data.test===true){test=1;const addr=email(env.PORTAL_TEST_EMAIL);if(!validEmail(addr))fail(503,'Set the test recipient first.');p={id:null,client_email:addr,client_name:'Test client',title:'TEST — Client gallery'}}
  else{if(!validId(data.project_id))fail(400,'Choose a valid Notion project.');p=projectInfo(await notion(env,'pages/'+data.project_id));if(!p||!['Confirmed','Rescheduled'].includes(p.booking))fail(400,'Select a confirmed project.');}
  const exists=p.id&&await first(env,'SELECT id FROM galleries WHERE project_id=?',p.id);if(exists)return json({id:exists.id});
  const id=uuid();await run(env,'INSERT INTO galleries(id,project_id,client_email,client_name,title,test,created_at) VALUES(?,?,?,?,?,?,?)',id,p.id,p.client_email,p.client_name,p.title,test,Date.now());return json({id},201);
 }
 const m=path.match(/^\/api\/galleries\/([a-f0-9-]{36})(?:\/(.*))?$/i);if(!m||!validId(m[1]))fail(404,'Not found.');
 const g=await first(env,'SELECT * FROM galleries WHERE id=?',m[1]);if(!g)fail(404,'Gallery not found.');
 const sub=m[2]||'';
 if(!sub&&req.method==='GET'){const ps=await all(env,'SELECT id,filename,original_size,(SELECT COUNT(*) FROM favorites f WHERE f.photo_id=p.id) AS favorite FROM photos p WHERE gallery_id=? ORDER BY created_at,id',g.id);return json({gallery:{...view(g),project_id:g.project_id,client_email:g.client_email,note:g.note,notified_at:g.notified_at},photos:ps,link:galleryUrl(g)})}
 if(sub==='upload'&&req.method==='POST'){
  if(g.state!=='draft')fail(409,'Only draft galleries accept uploads.');
  const len=Number(req.headers.get('Content-Length'));if(!Number.isFinite(len)||len<=0||len>60_000_000)fail(413,'Maximum upload size is 60 MB.');
  const form=await req.formData(),orig=form.get('original'),web=form.get('web'),oc=form.get('original_crc'),wc=form.get('web_crc');
  if(!await validFile(orig,50_000_000)||!await validFile(web,5_000_000)||!crcValid(oc)||!crcValid(wc))fail(400,'Upload a JPEG plus its web-size JPEG.');
  const stats=await first(env,'SELECT COUNT(*) AS count,COALESCE(SUM(original_size+web_size),0) AS size FROM photos WHERE gallery_id=?',g.id);
  if(stats.count>=MAX_PHOTOS||stats.size+orig.size+web.size>MAX_BYTES)fail(413,'Gallery limit: 500 photos or 2 GB.');
  const id=uuid(),o='g/'+g.id+'/'+id+'-original.jpg',w='g/'+g.id+'/'+id+'-web.jpg',name=clean(orig.name,120).replace(/[^a-zA-Z0-9._ -]/g,'_').replace(/\.jpe?g$/i,'')+'.jpg';
  try{await env.GALLERIES.put(o,orig,{httpMetadata:{contentType:'image/jpeg'}});await env.GALLERIES.put(w,web,{httpMetadata:{contentType:'image/jpeg'}});
   const added=await run(env,"INSERT INTO photos(id,gallery_id,filename,original_key,web_key,original_size,web_size,original_crc,web_crc,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM galleries WHERE id=? AND state='draft') AND (SELECT COUNT(*) FROM photos WHERE gallery_id=?)<? AND (SELECT COALESCE(SUM(original_size+web_size),0) FROM photos WHERE gallery_id=?)+?<=?",id,g.id,name,o,w,orig.size,web.size,Number(oc),Number(wc),Date.now(),g.id,g.id,MAX_PHOTOS,g.id,orig.size+web.size,MAX_BYTES);
   if(added.meta.changes!==1)throw new Failure(409,'Gallery changed or limit reached.');
  }catch(e){await Promise.allSettled([env.GALLERIES.delete(o),env.GALLERIES.delete(w)]);throw e}
  return json({ok:true,id},201);
 }
 if(sub==='ready'&&req.method==='POST'){
  if(g.state!=='draft')fail(409,'Gallery is not a draft.');
  if(!await first(env,'SELECT id FROM photos WHERE gallery_id=? LIMIT 1',g.id))fail(400,'Upload photographs first.');
  if(!g.test)await getProject(env,g);
  await run(env,"UPDATE galleries SET state='ready' WHERE id=? AND state='draft'",g.id);
  const fresh=await first(env,'SELECT * FROM galleries WHERE id=?',g.id);await advance(env,fresh);return json({ok:true});
 }
 if(sub==='recheck'&&req.method==='POST'){await advance(env,g);return json({ok:true})}
 if(sub==='revoke'&&req.method==='POST'){await run(env,"UPDATE galleries SET state='revoked',verified_at=NULL WHERE id=?",g.id);return json({ok:true})}
 const remove=sub.match(/^photos\/([a-f0-9-]{36})\/remove$/i);
 if(remove&&req.method==='POST'){
  if(g.state!=='draft')fail(409,'Only draft photos can be removed.');
  const p=await first(env,'SELECT * FROM photos WHERE id=? AND gallery_id=?',remove[1],g.id);if(!p)fail(404,'Image unavailable.');
  const result=await run(env,"DELETE FROM photos WHERE id=? AND gallery_id=? AND EXISTS(SELECT 1 FROM galleries WHERE id=? AND state='draft')",p.id,g.id,g.id);
  if(result.meta.changes!==1)fail(409,'Gallery changed.');
  await Promise.allSettled([env.GALLERIES.delete(p.original_key),env.GALLERIES.delete(p.web_key)]);
  return json({ok:true});
 }
 const preview=sub.match(/^photos\/([a-f0-9-]{36})\/web$/i);
 if(preview&&req.method==='GET'){const p=await first(env,'SELECT * FROM photos WHERE id=? AND gallery_id=?',preview[1],g.id);if(!p)fail(404,'Image unavailable.');const o=await env.GALLERIES.get(p.web_key);if(!o)fail(404,'Image unavailable.');return response(o.body,200,{'Content-Type':'image/jpeg','Content-Length':String(o.size)})}
 fail(404,'Not found.');
}
export default {async fetch(req,env){
 try{
  const url=new URL(req.url),role=url.hostname===ADMIN?'admin':url.hostname===CLIENT?'client':null,path=url.pathname;
  if(!role)return response('Not found',404);
  if(path==='/robots.txt')return response('User-agent: *\nDisallow: /\n',200,{'Content-Type':'text/plain'});
  if(path==='/')return response(shell(role),200,{'Content-Type':'text/html; charset=utf-8'});
  if(path==='/portal.css')return response(css,200,{'Content-Type':'text/css; charset=utf-8'});
  if(path==='/portal.js')return response(script,200,{'Content-Type':'text/javascript; charset=utf-8'});
  if(!path.startsWith('/api/'))return response('Not found',404);
  if(!configured(env))fail(503,'Portal setup is not complete.');
  if(req.method!=='GET'&&req.headers.get('Origin')!==url.origin)fail(403,'Invalid request origin.');
  if(path==='/api/sign-in'&&req.method==='POST')return await startAuth(req,env,role);
  if(path==='/api/verify'&&req.method==='POST')return await finishAuth(req,env,role);
  if(path==='/api/admin-pin/login'&&req.method==='POST'&&role==='admin')return await pinSignIn(req,env);
  const s=await session(req,env,role);
  if(path==='/api/session'&&req.method==='GET'){
   if(role!=='admin')return json({signed_in:!!s,role});
   const addr=email(env.PORTAL_ADMIN_EMAIL),settings=await pinSettings(env,addr);
   return json({signed_in:!!s,role,pin_available:!!await trustedDevice(req,env,addr,settings),...(s?{pin_configured:!!settings,pin_setup_allowed:!!s.email_verified_at&&s.email_verified_at>Date.now()-10*60000}:{})});
  }
  if(!s)fail(401,'Sign in to continue.');
  if(path==='/api/admin-pin/setup'&&role==='admin'&&req.method==='POST')return await setAdminPin(req,env,s);
  if(path==='/api/sign-out'&&req.method==='POST'){await run(env,'DELETE FROM sessions WHERE digest=?',s.digest);return json({ok:true},200,{'Set-Cookie':cookie('',0)})}
  return await (role==='admin'?adminRoute:clientRoute)(req,env,s,path);
 }catch(e){if(e instanceof Failure)return json({error:e.message},e.status);console.error('Portal request failed');return json({error:'Something went wrong. Please try again or contact us.'},502)}
},async scheduled(controller,env,ctx){ctx.waitUntil(job(env).catch(()=>console.error('Portal scheduled job failed')))}};

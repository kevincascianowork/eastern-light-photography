const DS='426985ec-6c41-81a6-906a-000b5934bc6c';
const types={headshots:['Individual headshots','Portraits & Headshots'],'personal-branding':['Personal branding','Portraits & Headshots'],'residential-listing':['Residential listing photography','Architecture & Real Estate'],'larger-residential':['Larger residential properties','Architecture & Real Estate'],'event-coverage':['Event coverage','Events'],'commercial-half-day':['Half-day production','Commercial Photography'],consultation:['Project consultation','Other'],'internal-payment-test-8f29':['INTERNAL PAYMENT TEST — not a real session','Other']};
const prices={headshots:[200,50],'personal-branding':[350,100],'residential-listing':[200,50],'larger-residential':[300,75],'event-coverage':[450,100],'commercial-half-day':[950,250],consultation:[0,0],'internal-payment-test-8f29':[2,1]};
const rt=v=>({rich_text:[{text:{content:String(v).slice(0,1500)}}]});
const sel=name=>({select:{name}});
const date=start=>({date:{start}});
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const safe=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const getText=p=>p?.rich_text?.map(t=>t.plain_text??t.text?.content??'').join('')||'';
async function notion(env,path,method,body){
 const res=await fetch('https://api.notion.com/v1/'+path,{method,headers:{Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Notion status '+res.status);
 return res.json();
}
async function find(env,uid){
 const r=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{property:'Booking UID',rich_text:{equals:uid}},page_size:2});
 if(r.results.length>1)throw Error('Duplicate booking UID');
 return r.results[0];
}
async function signed(request,env,raw){
 const sig=request.headers.get('X-Cal-Signature-256')||'';
 if(!/^[a-f0-9]{64}$/i.test(sig))return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.CAL_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),new TextEncoder().encode(raw));
}
export async function bookingWebhook(request,env){
 if(request.method==='GET')return json({ready:Boolean(env.CAL_WEBHOOK_SECRET&&env.NOTION_TOKEN)});
 if(request.method!=='POST')return json({ok:false},405);
 if(!env.CAL_WEBHOOK_SECRET||!env.NOTION_TOKEN)return json({ok:false,code:'CONFIGURATION_REQUIRED'},503);
 if(Number(request.headers.get('content-length')||0)>100000)return json({ok:false},413);
 try{
 const raw=await request.text();if(raw.length>100000)return json({ok:false},413);
 if(!await signed(request,env,raw))return json({ok:false,code:'INVALID_SIGNATURE'},401);
 const event=JSON.parse(raw),p=event.payload||{},kind=event.triggerEvent;
 if(!['BOOKING_CREATED','BOOKING_RESCHEDULED','BOOKING_CANCELLED','BOOKING_CONFIRMED','BOOKING_PAID'].includes(kind))return json({ok:true,ignored:true});
 const uid=String(p.uid||'');if(!/^[a-zA-Z0-9_-]{1,200}$/.test(uid))return json({ok:false,code:'INVALID_UID'},400);
 const old=String(p.rescheduleUid||p.rescheduledFromUid||p.rescheduleFromUid||'');
 let current=await find(env,uid);
 if(!current&&kind==='BOOKING_RESCHEDULED'&&old&&old!==uid)current=await find(env,old);
 const stamp=new Date(event.createdAt||Date.now());if(!Number.isFinite(stamp.getTime()))return json({ok:false,code:'INVALID_DATE'},400);
 const prev=current?.properties?.['Booking updated']?.date?.start;
 const paid=kind==='BOOKING_PAID';
 if(paid&&p.status!=='ACCEPTED')return json({ok:true,ignored:true});
 if(!paid&&prev&&new Date(prev)>=stamp)return json({ok:true,ignored:true});
 const canceled=kind==='BOOKING_CANCELLED',a=p.attendees?.[0]||{},slug=String(p.type||p.eventType?.slug||'');
 const key=types[slug]?slug:Object.keys(types).find(k=>types[k][0].toLowerCase()===slug.toLowerCase());
 const [label,category]=types[key]||[String(p.title||'Photography session').slice(0,150),'Other'];
 const props={'Booking UID':rt(uid),'Booking status':sel(canceled?'Canceled':kind==='BOOKING_RESCHEDULED'?'Rescheduled':'Confirmed'),'Booking updated':date(stamp.toISOString())};
 const rate=prices[key],existingPayment=current?.properties?.['Payment status']?.select?.name;
 if(paid){
  // A signed accepted booking-paid notification is the payment confirmation.
  // The configured fixed Cal.com deposit is used; never count a booking-created event as payment.
  if(!rate||!rate[1]||!p.paymentId)return json({ok:false,code:'PAYMENT_DETAILS_REQUIRED'},400);
  const reference=String(p.metadata?.externalId||'cal-payment-'+p.paymentId);
  if(existingPayment==='Refunded'||existingPayment==='Paid in full'||existingPayment==='Deposit paid')return json({ok:true,ignored:true});
  Object.assign(props,{'Deposit':{number:rate[1]},'Total received':{number:rate[1]},'Payment status':sel('Deposit paid'),'Payment reference':rt(reference),'Deposit paid on':date(stamp.toISOString())});
  // A late payment event must not reopen a canceled booking or overwrite rescheduled details.
  if(current){
   delete props['Booking UID'];delete props['Booking status'];delete props['Booking updated'];
   await notion(env,'pages/'+current.id,'PATCH',{properties:props});
   return json({ok:true});
  }
 }
 if(!canceled){
 const start=new Date(p.startTime),end=new Date(p.endTime);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||!validEmail(a.email))return json({ok:false,code:'INVALID_BOOKING'},400);
 Object.assign(props,{'Shoot date':{date:{start:start.toISOString(),end:end.toISOString()}},'Client email':{email:a.email},'Client name':rt(a.name||'Client'),'Session type':rt(label),Service:sel(category)});
 if(!current||current.properties?.['Shoot date']?.date?.start!==start.toISOString())Object.assign(props,{'24h reminder sent':{date:null},'2h reminder sent':{date:null}});
 if(!current){props.Project={title:rt(label+' — '+(a.name||'Client')).rich_text};props.Stage=sel('Booked');props['Contract status']=sel('Not sent');if(rate){props.Quote={number:rate[0]};props.Deposit={number:rate[1]};if(!paid){props['Payment status']=sel(rate[1]?'Deposit pending':'Not requested');props['Total received']={number:0};}}}
 }else{
 if(!current)return json({ok:true,ignored:true});
 if(['Planning','Booked'].includes(current.properties?.Stage?.select?.name))props.Stage=sel('Closed');
 }
 if(current){if(!canceled&&current.properties?.Stage?.select?.name==='Closed'&&kind==='BOOKING_RESCHEDULED')props.Stage=sel('Booked');await notion(env,'pages/'+current.id,'PATCH',{properties:props});}
 else await notion(env,'pages','POST',{parent:{type:'data_source_id',data_source_id:DS},properties:props});
 return json({ok:true});
 }catch(e){console.error('Booking synchronization failed',e?.message?.startsWith('Notion status')?e.message:e?.name);return json({ok:false,code:'SYNC_FAILED'},502);}
}
function reminderMessage(label,start,hours){
 const when=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'full',timeStyle:'short'}).format(new Date(start))+' ET';
 const subject='Session reminder | Long Island Photo Co.';
 const text='Long Island Photo Co.\n\nYour '+label+' is coming up in approximately '+hours+' hours.\n'+when+'\n\nPlease refer to your booking confirmation for location and rescheduling details. Reply to this email with any questions.\n\nKevin Casciano\nLong Island Photo Co.';
 const html='<html><body style="margin:0;background:#e3e1d4;color:#20231f;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" style="max-width:600px;background:#f5f3ed" cellpadding="0" cellspacing="0"><tr><td style="background:#20231f;color:#f5f3ed;padding:32px;text-align:center"><p style="letter-spacing:2px;font-size:11px">LONG ISLAND, NY / EST. 2026</p><h1 style="font:normal 30px Georgia,serif">LONG ISLAND PHOTO CO.</h1></td></tr><tr><td style="padding:28px"><p style="letter-spacing:2px;font-size:11px">SESSION REMINDER</p><h2 style="font:normal 32px Georgia,serif">See you soon.</h2><p>Your session is coming up in approximately '+hours+' hours.</p><div style="background:#e3e1d4;padding:20px"><strong>'+safe(label)+'</strong><p>'+safe(when)+'</p></div><p style="line-height:1.6">Please refer to your booking confirmation for location and rescheduling details. Reply to this email with any questions.</p><p>Kevin Casciano<br>Long Island Photo Co.</p></td></tr><tr><td style="background:#20231f;color:#f5f3ed;padding:20px;text-align:center"><a style="color:#f5f3ed" href="https://longislandphotoco.com">longislandphotoco.com</a></td></tr></table></td></tr></table></body></html>';
 return {subject,text,html};
}
async function sendSessionReminders(env,now=Date.now()){
 if(!env.NOTION_TOKEN||!env.RESEND_API_KEY||!env.CAL_WEBHOOK_SECRET)return;
 for(const hours of [24,2]){
 const field=hours+'h reminder sent',upper=new Date(now+hours*3600000).toISOString(),lower=new Date(now+(hours-1)*3600000).toISOString();
 let cursor;
 do{
 const r=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{and:[{or:[{property:'Booking status',select:{equals:'Confirmed'}},{property:'Booking status',select:{equals:'Rescheduled'}}]},{property:'Shoot date',date:{on_or_before:upper}},{property:'Shoot date',date:{after:lower}},{property:field,date:{is_empty:true}}]},page_size:50,...(cursor?{start_cursor:cursor}:{})});
 for(const row of r.results){
 try{
 const p=row.properties,start=p['Shoot date']?.date?.start,email=p['Client email']?.email,uid=getText(p['Booking UID']),label=getText(p['Session type']);
 if(!uid||!start||!validEmail(email)||!label||label.startsWith('INTERNAL')||new Date(start)<=now)continue;
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'booking-'+uid+'-'+new Date(start).getTime()+'-'+hours},body:JSON.stringify({from:'Long Island Photo Co. <inquiry@longislandphotoco.com>',to:[email],reply_to:'inquiry@longislandphotoco.com',...reminderMessage(label,start,hours)}),signal:AbortSignal.timeout(10000)});
 if(res.ok)await notion(env,'pages/'+row.id,'PATCH',{properties:{[field]:date(new Date(now).toISOString())}});
 else console.error('Reminder email rejected',res.status);
 }catch(e){console.error('Reminder failed',e?.name);}
 }
 cursor=r.has_more?r.next_cursor:null;
 }while(cursor);
 }
}

/* SignWell contract automation. Disabled unless explicitly configured.
   Single scheduled writer; drafts are recorded before sending; ambiguous creation
   is parked for manual reconciliation instead of creating another document. */
const SW='https://www.signwell.com/api/v1/';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function signwell(env,path,method='GET',body){
 const response=await fetch(SW+path,{method,headers:{'X-Api-Key':env.SIGNWELL_API_KEY,Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 if(!response.ok){
  const detail=(await response.text().catch(()=>'' )).toLowerCase();
  const hints=[['placeholder','recipient placeholder'],['recipient','recipient validation'],['template_fields','template field validation'],['api_id','field identifier'],['template','template validation'],['email','email validation']].filter(([key])=>detail.includes(key)).map(([,label])=>label);
  throw Error('SignWell status '+response.status+(hints.length?' ('+hints.join(', ')+')':''));
 }
 return response.json();
}
const swText=(p,k)=>getText(p[k]);
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const contractDate=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'full',timeStyle:'short'}).format(new Date(t))+' ET';
function contractData(p){
 const start=p['Shoot date']?.date?.start,end=p['Shoot date']?.date?.end;
 const quote=p.Quote?.number,deposit=p.Deposit?.number,received=p['Total received']?.number;
 const name=swText(p,'Client name'),service=swText(p,'Session type'),email=p['Client email']?.email,uid=swText(p,'Booking UID');
 if(!uid||!name||!service||!validEmail(email)||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||Date.parse(end)<=Date.parse(start)||![quote,deposit,received].every(Number.isFinite)||quote<=0||deposit<=0||received<deposit||received>quote)return null;
 return {uid,name,service,email,start,end,quote,deposit,received};
}
function fingerprint(d){return JSON.stringify([d.name,d.email,d.service,d.start,d.end,d.quote,d.deposit,d.received]);}
async function patchContract(env,row,properties){await notion(env,'pages/'+row.id,'PATCH',{properties});}
async function syncContract(env,row,now,mode){
 let p=row.properties,d=contractData(p),id=swText(p,'Contract document ID'),note=swText(p,'Contract automation note'),state=p['Contract status']?.select?.name;
 const active=['Confirmed','Rescheduled'].includes(p['Booking status']?.select?.name)&&['Deposit paid','Paid in full'].includes(p['Payment status']?.select?.name);
 const test=swText(p,'Session type').startsWith('INTERNAL CONTRACT TEST');
 if(mode==='test'&&(!test||p['Client email']?.email!==env.SIGNWELL_TEST_EMAIL))return;
 if(mode==='live'&&(test||swText(p,'Session type').startsWith('INTERNAL')))return;
 if(id){
  if(!uuid(id))throw Error('Invalid stored contract ID');
  const doc=await signwell(env,'documents/'+id);
  const isolated=mode==='test'&&test&&d?.uid==='internal-contract-test-20261128-02'&&id==='454b637e-ef88-49b2-b3af-94dad650e7cc'&&doc.metadata?.test_run===d.uid;
  if(doc.id!==id||(!isolated&&doc.metadata?.notion_page_id!==row.id))throw Error('Contract identity mismatch');
  if(isolated&&active&&d&&!swText(p,'Contract booking fingerprint')&&String(doc.status).toLowerCase()==='draft'){
   await patchContract(env,row,{'Contract booking fingerprint':rt(fingerprint(d))});
   p['Contract booking fingerprint']=rt(fingerprint(d));
  }
  const status=String(doc.status||'').toLowerCase();
  if(status==='completed'){
    if(state!=='Signed')await patchContract(env,row,{'Contract status':sel('Signed'),'Contract signed':date(new Date(doc.completed_at||now).toISOString()),'Contract automation note':rt('Completed in SignWell; signed PDF and audit trail retained under document ID.'),'Contract reviewed on':date(new Date(now).toISOString())});
    if(!active||!d||swText(p,'Contract booking fingerprint')!==fingerprint(d))await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: signed agreement retained; booking/payment terms changed. Review amendment or cancellation in SignWell.')});
    return;
  }
  if(!active||!d||swText(p,'Contract booking fingerprint')!==fingerprint(d)){
    if(!note.startsWith('REVIEW REQUIRED'))await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: booking/payment terms changed. Do not reuse this agreement; cancel or amend it in SignWell.')});
    return;
  }
  if(['declined','canceled','cancelled','expired','error'].includes(status)){await patchContract(env,row,{'Contract status':sel(status==='declined'?'Declined':state||'Not sent'),'Contract automation note':rt('REVIEW REQUIRED: SignWell document '+status+'.')});return;}
  if(status==='draft'){
    // Never retry an ambiguous send automatically. Owner can inspect the stored draft.
    if(note==='Sending: review if this remains unchanged.')return;
    await patchContract(env,row,{'Contract automation note':rt('Sending: review if this remains unchanged.')});
    await signwell(env,'documents/'+id+'/send','POST',{test_mode:mode==='test',reminders:mode==='live',allow_reassign:false});
    await patchContract(env,row,{'Contract status':sel('Sent'),'Contract sent on':date(new Date(now).toISOString()),'Contract automation note':rt('Awaiting signature in SignWell.')});
  }else if(['sent','pending','viewed','in_progress'].includes(status)&&state==='Not sent'){
    await patchContract(env,row,{'Contract status':sel('Sent'),'Contract sent on':date(new Date(now).toISOString()),'Contract automation note':rt('Awaiting signature in SignWell.')});
  }
  return;
 }
 if(mode==='test'&&note==='Creating: review if this remains unchanged.'&&active&&d){
  try{
   await signwell(env,'document_templates/'+env.SIGNWELL_TEMPLATE_ID);
   await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: previous creation outcome unknown; template API access verified. Check SignWell for existing draft before retry.')});
  }catch(e){
   await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: template check failed: '+(e.message?.startsWith('SignWell status')?e.message:'network or response error')+'. Previous creation outcome unknown.')});
  }
  return;
 }
 if(!active||!d||state!=='Not sent'||note||Date.parse(d.start)<=now)return;
 if(mode==='live'&&(!Number.isFinite(Date.parse(env.SIGNWELL_LIVE_FROM))||Date.parse(p['Deposit paid on']?.date?.start)<Date.parse(env.SIGNWELL_LIVE_FROM)||!Number.isFinite(Date.parse(p['Deposit paid on']?.date?.start))))return;
 if(!uuid(env.SIGNWELL_TEMPLATE_ID))return;
 const senderEmail=mode==='test'?'longislandphotoco+photographer@gmail.com':env.SIGNWELL_SENDER_EMAIL;
 if(!validEmail(senderEmail)||senderEmail.toLowerCase()===d.email.toLowerCase())return;
 const fields={client_name:d.name,client_email:d.email,service:d.service,session_start:contractDate(d.start),session_end:contractDate(d.end),quote:money(d.quote),deposit:money(d.deposit),balance:money(d.quote-d.received)};
 await patchContract(env,row,{'Contract automation note':rt('Creating: review if this remains unchanged.')});
 const doc=await signwell(env,'document_templates/documents','POST',{test_mode:mode==='test',draft:true,template_id:env.SIGNWELL_TEMPLATE_ID,name:'Long Island Photo Co. | '+d.service+' | '+d.name,subject:'Your photography agreement | Long Island Photo Co.',message:'Thank you for booking. Please review and sign your photography agreement before your session.',recipients:[{id:'1',placeholder_name:'Client',name:d.name,email:d.email},{id:'2',placeholder_name:'Document Sender',name:'Kevin Casciano',email:senderEmail}],template_fields:Object.entries(fields).map(([api_id,value])=>({api_id,value})),metadata:{notion_page_id:row.id,booking_uid:d.uid},allow_reassign:false});
 if(!uuid(doc.id))throw Error('Missing document ID');
 await patchContract(env,row,{'Contract document ID':rt(doc.id),'Contract booking fingerprint':rt(fingerprint(d)),'Contract automation note':rt('Draft created; awaiting next scheduled send.')});
}
export async function syncContracts(env,now=Date.now()){
 const mode=env.SIGNWELL_MODE;
 if(!['test','live'].includes(mode)||!env.SIGNWELL_API_KEY||!env.NOTION_TOKEN||!uuid(env.SIGNWELL_TEMPLATE_ID))return;
 let cursor;
 do{
 const result=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{or:[{property:'Contract document ID',rich_text:{is_not_empty:true}},{and:[{property:'Contract status',select:{equals:'Not sent'}},{property:'Payment status',select:{equals:'Deposit paid'}},{property:'Booking status',select:{does_not_equal:'Canceled'}}]}]},page_size:20,...(cursor?{start_cursor:cursor}:{})});
 for(const row of result.results){try{await syncContract(env,row,now,mode);}catch(e){const safe=e.message?.startsWith('SignWell status')?e.message:'network or processing error';console.error('Contract sync failed',safe);
 if(mode==='test'&&swText(row.properties,'Session type').startsWith('INTERNAL CONTRACT TEST')&&row.properties['Client email']?.email===env.SIGNWELL_TEST_EMAIL){try{await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: '+safe+'. Check SignWell before retrying; automatic retry blocked.')});}catch{console.error('Could not persist contract diagnostic');}}}}
 cursor=result.has_more?result.next_cursor:null;
 }while(cursor);
}

export async function sendDueReminders(env,now=Date.now()){
 const results=await Promise.allSettled([sendSessionReminders(env,now),syncContracts(env,now)]);
 for(const result of results)if(result.status==='rejected')console.error('Scheduled job failed',result.reason?.name);
}


export async function sendVerifiedInternalTest(request,env){
 if(request.method!=='POST'||Date.now()>1795891996449||env.SIGNWELL_MODE!=='test'||env.SIGNWELL_TEST_EMAIL!=='longislandphotoco@gmail.com')return json({ok:false},404);
 const auth=request.headers.get('Authorization')||'';if(!/^Bearer [a-f0-9]{64}$/.test(auth))return json({ok:false},403);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(auth.slice(7)));
 if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!=='162c1215d0966ed8250d30147301a1cfad637e884f306ddda97ecf1d0840cf82')return json({ok:false},403);
 try{
 const row=await notion(env,'pages/426985ec-6c41-8184-a8fc-e06ab82587c2','GET');
 if(swText(row.properties,'Booking UID')!=='internal-contract-test-20261128-02'||swText(row.properties,'Contract document ID')!=='454b637e-ef88-49b2-b3af-94dad650e7cc'||row.properties['Client email']?.email!==env.SIGNWELL_TEST_EMAIL)return json({ok:false,code:'TEST_ID_MISMATCH'},409);
 const doc=await signwell(env,'documents/454b637e-ef88-49b2-b3af-94dad650e7cc');
 const d=contractData(row.properties);
 const valid=doc.id==='454b637e-ef88-49b2-b3af-94dad650e7cc'&&doc.metadata?.test_run==='internal-contract-test-20261128-02'&&d&&doc.recipients?.length===2&&doc.recipients.every(r=>['longislandphotoco@gmail.com','longislandphotoco+photographer@gmail.com'].includes(r.email))&&row.properties['Booking status']?.select?.name==='Confirmed'&&row.properties['Payment status']?.select?.name==='Deposit paid';
 if(!valid)return json({ok:false,code:'TEST_VALIDATION_FAILED'},409);
 if(String(doc.status).toLowerCase()!=='draft'||swText(row.properties,'Contract automation note').startsWith('Sending:'))return json({ok:false,code:'ALREADY_SENT_OR_LOCKED',status:doc.status},409);
 try{await patchContract(env,row,{'Contract booking fingerprint':rt(fingerprint(d)),'Contract automation note':rt('Sending: review if this remains unchanged.')});}catch(e){return json({ok:false,stage:'notion-lock',code:/^Notion status/.test(e.message)?e.message:e.name},502);}
 try{await signwell(env,'documents/'+doc.id+'/send','POST',{test_mode:true,reminders:false,allow_reassign:false});}catch(e){return json({ok:false,stage:'signwell-send',code:/^SignWell status/.test(e.message)?e.message:e.name},502);}
 try{await patchContract(env,row,{'Contract status':sel('Sent'),'Contract sent on':date(new Date().toISOString()),'Contract automation note':rt('Awaiting signature in SignWell.')});}catch(e){return json({ok:false,stage:'notion-save',code:/^Notion status/.test(e.message)?e.message:e.name},502);}
 return json({ok:true,status:'Sent'});
 }catch(e){const safe=/^(SignWell status|Notion status) \d{3}/.test(e.message)?e.message:'network or processing error';return json({ok:false,code:safe},502);}
}

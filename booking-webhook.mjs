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
export async function sendDueReminders(env,now=Date.now()){
 if(!env.NOTION_TOKEN||!env.RESEND_API_KEY||!env.CAL_WEBHOOK_SECRET)return;
 for(const hours of [24,2]){
 const field=hours+'h reminder sent',upper=new Date(now+hours*3600000).toISOString(),lower=new Date(now+(hours-1)*3600000).toISOString();
 let cursor;
 do{
 const r=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{and:[{or:[{property:'Booking status',select:{equals:'Confirmed'}},{property:'Booking status',select:{equals:'Rescheduled'}}]},{property:'Shoot date',date:{on_or_before:upper}},{property:'Shoot date',date:{after:lower}},{property:field,date:{is_empty:true}}]},page_size:50,...(cursor?{start_cursor:cursor}:{})});
 for(const row of r.results){
 try{
 const p=row.properties,start=p['Shoot date']?.date?.start,email=p['Client email']?.email,uid=getText(p['Booking UID']),label=getText(p['Session type']);
 if(!uid||!start||!validEmail(email)||!label||label.startsWith('INTERNAL PAYMENT TEST')||new Date(start)<=now)continue;
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'booking-'+uid+'-'+new Date(start).getTime()+'-'+hours},body:JSON.stringify({from:'Long Island Photo Co. <inquiry@longislandphotoco.com>',to:[email],reply_to:'inquiry@longislandphotoco.com',...reminderMessage(label,start,hours)}),signal:AbortSignal.timeout(10000)});
 if(res.ok)await notion(env,'pages/'+row.id,'PATCH',{properties:{[field]:date(new Date(now).toISOString())}});
 else console.error('Reminder email rejected',res.status);
 }catch(e){console.error('Reminder failed',e?.name);}
 }
 cursor=r.has_more?r.next_cursor:null;
 }while(cursor);
 }
}

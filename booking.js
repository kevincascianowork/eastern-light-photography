(function (C,A,L){let p=function(a,ar){a.q.push(ar);};let d=C.document;C.Cal=C.Cal||function(){let cal=C.Cal;let ar=arguments;if(!cal.loaded){cal.ns={};cal.q=cal.q||[];d.head.appendChild(d.createElement("script")).src=A;cal.loaded=true;}if(ar[0]===L){const api=function(){p(api,arguments);};const namespace=ar[1];api.q=api.q||[];if(typeof namespace==="string"){cal.ns[namespace]=cal.ns[namespace]||api;p(cal.ns[namespace],ar);p(cal,["initNamespace",namespace]);}else p(cal,ar);return;}p(cal,ar);};})(window,"https://app.cal.com/embed/embed.js","init");
const sessions={"headshots":{"title":"Individual headshots","duration":"30 min","price":"From $200"},"personal-branding":{"title":"Personal branding","duration":"1 hour","price":"From $350"},"commercial-half-day":{"title":"Half-day production","duration":"4 hours","price":"From $950"},"consultation":{"title":"Project consultation","duration":"15 min","price":"Discuss your project"}};
const requested=new URLSearchParams(location.search).get("session");
const slug=Object.hasOwn(sessions,requested)?requested:"headshots";
const session=sessions[slug];
document.getElementById("session-title").textContent=session.title;
document.getElementById("session-meta").textContent=session.duration+" · "+session.price;
document.getElementById("cal-fallback").href="https://cal.com/easternlightphoto/"+slug;
document.querySelector('[data-session="'+slug+'"]').setAttribute("aria-current","true");
Cal("init","booking",{origin:"https://app.cal.com"});
// Cal reports a new booking submission; this is not proof of payment or owner confirmation.
const trackedBookings=new Set();
Cal.ns.booking("on",{action:"bookingSuccessfulV2",callback:(e)=>{
 const uid=e?.detail?.data?.uid;
 if(typeof uid!=="string"||!uid||trackedBookings.has(uid))return;
 trackedBookings.add(uid);
 window.easternLightTrack?.("booking_submitted",{session_type:slug});
}});
Cal.ns.booking("inline",{elementOrSelector:"#cal-inline",calLink:"easternlightphoto/"+slug,config:{layout:"month_view",theme:"light",useSlotsViewOnSmallScreen:"true"}});
Cal.ns.booking("ui",{theme:"light",layout:"month_view",hideEventTypeDetails:true,cssVarsPerTheme:{light:{"cal-brand":"#20231f"}}});

const compForm=document.getElementById('complimentary-form'),compStatus=document.getElementById('complimentary-status');
if(slug==='consultation')document.getElementById('complimentary-offer').hidden=true;
compForm.addEventListener('submit',async e=>{
 e.preventDefault();const btn=compForm.querySelector('button');btn.disabled=true;compStatus.textContent='Checking code…';
 try{const form=new FormData(compForm);const options={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:form.get('code'),email:form.get('email'),session:slug})};let response=await fetch('/api/complimentary-code',options),result=await response.json();if(response.status===400&&!result.ok){response=await fetch('/api/booking-discount',options);result=await response.json()}if(!response.ok||!result.ok)throw new Error(result.message||'Unable to apply this code. Contact the studio.');const url=new URL(result.url);if(url.origin!=='https://cal.com')throw new Error('Invalid booking URL.');compStatus.textContent=result.partial?result.message:'100% discount applied — $0 deposit, $0 balance. Opening your complimentary booking request…';location.assign(url.href);}
 catch(err){compStatus.textContent=err.message||'Unable to check the code.';btn.disabled=false;}
});

const returningForm=document.getElementById('returning-client-form');returningForm?.addEventListener('submit',e=>{e.preventDefault();const d=new FormData(returningForm),url=new URL('https://cal.com/easternlightphoto/'+slug);url.searchParams.set('name',String(d.get('name')).trim());url.searchParams.set('email',String(d.get('email')).trim());url.searchParams.set('attendeePhoneNumber',String(d.get('phone')).trim());location.assign(url.href)});

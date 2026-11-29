const text=p=>p?.rich_text?.map(x=>x.plain_text??x.text?.content??"").join("").trim()||"";
export function isComplimentary(p){
 const uid=text(p['Booking UID']),gross=p['Price before discount']?.number;
 return !!(uid&&text(p['Complimentary booking authorization'])==='cal-comp-v1:'+uid&&Number.isFinite(Date.parse(p['Complimentary approved on']?.date?.start))&&p['Payment status']?.select?.name==='Not requested'&&p['Final project price']?.number===0&&p.Deposit?.number===0&&p['Total received']?.number===0&&Number.isFinite(gross)&&gross>0&&p['Discount amount']?.number===gross&&/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(text(p['Discount code']))&&text(p['Discount status'])==='Applied'&&text(p['Discount terms'])==='100% off agreed project total'&&!text(p['Stripe invoice ID'])&&!p['Invoice link']?.url&&!text(p['Payment reference'])&&!p['Deposit paid on']?.date?.start);
}
const termsFields={'Location':'location','Scope of work':'scope','Deliverables':'deliverables','Usage license':'usage_license','Licensing restrictions':'license_restrictions','Delivery timeframe':'delivery_timeframe','Special agreements':'special_agreements'};
export async function signedComplimentary(p){
 if(!isComplimentary(p)||p['Contract status']?.select?.name!=='Signed'||!text(p['Contract document ID'])||/^REVIEW REQUIRED/i.test(text(p['Contract automation note']))||!Number.isFinite(Date.parse(p['Contract signed']?.date?.start)))return false;
 const terms={};for(const [property,k] of Object.entries(termsFields)){const v=text(p[property]);if(!v||v.length>1500)return false;terms[k]=v;}
 const start=new Date(p['Shoot date']?.date?.start),end=new Date(p['Shoot date']?.date?.end);
 if(!Number.isFinite(+start)||!Number.isFinite(+end)||end<=start)return false;
 const discount={code:text(p['Discount code']),terms:text(p['Discount terms']),before:p['Price before discount'].number,amount:p['Discount amount'].number};
 // Must match exactly the approved SignWell agreement data in the main worker.
 const data=JSON.stringify(['2026-11-28-v3',text(p['Booking UID']),text(p['Client name']),p['Client email']?.email,text(p['Session type']),start.toISOString(),end.toISOString(),0,0,0,terms,discount]);
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
 return text(p['Contract booking fingerprint'])==='v3:'+Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}

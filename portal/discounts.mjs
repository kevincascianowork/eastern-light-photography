// Discount values are represented as integer cents or basis points, never floating-point dollars.
export const SERVICES=['Portraits & Headshots','Commercial Photography','Events','Architecture & Real Estate','Film & Creative Production','Other'];
export const normalizeCode=v=>typeof v==='string'?v.trim().toUpperCase():'';
export const validCode=v=>/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(v);
export const amountCents=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1_000_000&&Math.abs(n*100-Math.round(n*100))<1e-6?Math.round(n*100):NaN;
export const nyDay=(now=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
const dateValid=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function newCode(data,now=Date.now()){
 const code=normalizeCode(data?.code),kind=data?.kind,value=amountCents(data?.value),service=data?.service||null,expires=data?.expires_on||null,max=data?.max_uses??0;
 if(!validCode(code))throw Error('Use 3–32 letters, numbers or hyphens.');
 if(!['percent','fixed'].includes(kind)||!Number.isInteger(value)||value<=0||(kind==='percent'&&value>10000))throw Error('Enter a positive dollar amount or a percentage up to 100.');
 if(service!==null&&!SERVICES.includes(service))throw Error('Choose a valid service.');
 if(expires!==null&&(!dateValid(expires)||expires<nyDay(now)))throw Error('Choose an expiration date today or later.');
 if(!Number.isInteger(max)||max<0||max>100000)throw Error('Enter a whole-number redemption limit or 0 for unlimited.');
 return {code,kind,value,service,expires_on:expires,max_uses:max};
}
export const terms=r=>r.kind==='percent'?(r.value/100)+'% off agreed project total':'$'+(r.value/100).toFixed(2)+' off agreed project total';
export function discountedPrice(gross,received,kind,value){
 const before=amountCents(gross),paid=amountCents(received);
 if(!Number.isInteger(before)||!Number.isInteger(paid)||before<=0||!['fixed','percent'].includes(kind)||!Number.isInteger(value)||value<=0||(kind==='percent'&&value>10000))throw Error('Enter a valid agreed pre-discount price.');
 const discount=kind==='percent'?Math.round(before*value/10000):value,after=before-discount;
 if(discount<=0||after<=0||after<=paid)throw Error('A discount must leave a positive balance after the existing deposit. Confirm the price or use a different discount.');
 return {before,discount,after};
}

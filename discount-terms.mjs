import {isComplimentary} from './complimentary.mjs';
// Presence of a discount reservation blocks contract approval until the agreed net price is calculated.
// Existing non-discount projects preserve their exact v3 approval fingerprint.
const text=p=>p?.rich_text?.map(x=>x.plain_text??x.text?.content??'').join('').trim()||'';
const cents=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&Math.abs(n*100-Math.round(n*100))<1e-6?Math.round(n*100):NaN;
export function discountTerms(p){
 const code=text(p['Discount code']),status=text(p['Discount status']),description=text(p['Discount terms']),gross=p['Price before discount']?.number,amount=p['Discount amount']?.number;
 if(!code&&!status&&!description&&gross==null&&amount==null)return {valid:true,discount:null};
 if(status!=='Applied'||!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code)||!description)return {valid:false};
 const before=cents(gross),saved=cents(amount),total=cents(p['Final project price']?.number);
 if(!Number.isSafeInteger(before)||!Number.isSafeInteger(saved)||!Number.isSafeInteger(total)||before<=0||saved<=0||(total===0&&!isComplimentary(p))||before-saved!==total)return {valid:false};
 // Make sure the recorded discount math agrees with the immutable offer terms.
 const percent=description.match(/^(\d+(?:\.\d{1,2})?)% off agreed project total$/),fixed=description.match(/^\$(\d+\.\d{2}) off agreed project total$/);
 if(percent){const rate=cents(Number(percent[1]));if(!Number.isInteger(rate)||rate<=0||rate>10000||Math.round(before*rate/10000)!==saved)return {valid:false}}
 else if(fixed){if(cents(Number(fixed[1]))!==saved)return {valid:false}}
 else return {valid:false};
 return {valid:true,discount:{code,terms:description,before:before/100,amount:saved/100}};
}

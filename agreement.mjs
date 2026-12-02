import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';

export const PHOTOGRAPHER_CONTACT_EMAIL='kevin@easternlightphoto.com';
export const AGREEMENT_VERSION='2026-12-01-v4';
const ink=rgb(.13,.14,.12),muted=rgb(.36,.38,.33),rule=rgb(.78,.78,.73);
const fmtMoney=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const fmtDate=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'full',timeStyle:'short'}).format(new Date(t))+' ET';
const clean=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ');
export const CANCELLATION='The client may cancel at least 24 hours before the scheduled session start for a refund of the deposit. For cancellations received less than 24 hours before the scheduled start, or if the client fails to attend, the booking deposit is nonrefundable, subject to applicable law and to the extent permitted as reasonable compensation for the reserved time and losses. One complimentary reschedule is available with at least 24 hours’ notice, subject to availability. Weather and safety changes are handled by mutual agreement. If the photographer cancels, amounts paid for undelivered services will be refunded or the session rescheduled by mutual consent.';
const clauses=[
 ['Fees and payment','The deposit is credited against the final invoice. The balance is due before release of final deliverables unless otherwise agreed in writing. Additional work, travel or revisions require written agreement on price and schedule before charges are incurred.'],
 ['Cancellation and rescheduling',CANCELLATION],
 ['Client responsibilities and creative work','The client provides accurate details, timely access and required permissions for locations and subjects, and discloses any photography restrictions. The photographer may decline unsafe or unlawful work and coordinate alternatives. The photographer controls artistic technique consistent with the agreed brief. RAW files are not included unless agreed in writing.'],
 ['Copyright and usage rights','The photographer retains copyright unless a separate written assignment applies. The client receives the agreed license after payment in full. The license does not imply permission to use third-party likenesses or property. Portfolio or marketing use involving identifiable clients or their images requires separate, optional written permission.'],
 ['Delivery and contingencies','Additional revisions require written approval of price and schedule. The client should retain copies after delivery. If illness, weather, equipment failure or other events prevent performance, the parties will seek a reasonable reschedule or remedy. Nothing in this agreement waives rights that cannot legally be waived.'],
 ['Electronic signatures','By signing electronically, both parties intend to sign this agreement and consent to electronic records. Each party receives a copy of the signed agreement.']
];
export async function agreementPDF(d,{photographer,testMode,withFields=false}){
 const pdf=await PDFDocument.create();pdf.setTitle('Photography Services Agreement | Eastern Light Photography');pdf.setAuthor('Eastern Light Photography');pdf.setSubject('Finalized project terms and photography agreement');
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),serif=await pdf.embedFont(StandardFonts.TimesRoman);
 const W=612,H=792,M=54,WIDTH=W-2*M;let page,y;
 function newPage(){page=pdf.addPage([W,H]);y=H-53;page.drawText('EASTERN LIGHT PHOTOGRAPHY',{x:M,y,size:11,font:bold,color:ink});page.drawText(testMode?'DRAFT FOR REVIEW / TEST ONLY':'PHOTOGRAPHY AGREEMENT',{x:M,y:y-15,size:8,font:normal,color:muted});page.drawLine({start:{x:M,y:y-25},end:{x:W-M,y:y-25},thickness:.6,color:rule});y-=46;}
 function keep(height){if(y-height<54)newPage();}
 function wrap(value,font,size){const lines=[];for(const para of clean(value).split('\n')){if(!para){lines.push('');continue;}let line='';for(const word of para.split(/ +/)){let trial=line?line+' '+word:word;if(font.widthOfTextAtSize(trial,size)<=WIDTH){line=trial;continue;}if(line)lines.push(line);line='';for(const ch of word){if(font.widthOfTextAtSize(line+ch,size)>WIDTH){lines.push(line);line='';}line+=ch;}}lines.push(line);}return lines;}
 function para(value,font=normal,size=10.5,leading=14){for(const line of wrap(value,font,size)){keep(leading);if(line)page.drawText(line,{x:M,y,size,font,color:ink});y-=leading;}y-=7;}
 function heading(s){keep(46);y-=6;page.drawText(s,{x:M,y,size:12,font:bold,color:ink});y-=19;}
 function field(label,value){const lines=wrap(value,normal,10.5);keep(32);page.drawText(label.toUpperCase(),{x:M,y,size:8,font:bold,color:muted});y-=15;para(value);}
 newPage();para('Photography Services Agreement',serif,24,29);if(testMode)para('DRAFT FOR REVIEW — synthetic test only. Not for live signature or legal reliance.',bold,10,14);
 heading('Parties and project');field('Photographer',photographer);field('Photographer business email',PHOTOGRAPHER_CONTACT_EMAIL);field('Photographer business phone','(631) 672-1217');field('Client legal name',d.name);field('Client email',d.email);field('Service and booking ID',d.service+' / '+d.uid);field('Session start',fmtDate(d.start));field('Session end',fmtDate(d.end));field('Session location',d.terms.location);field('Scope of work and coverage',d.terms.scope);field('Deliverables, editing and revisions',d.terms.deliverables);field('Delivery method and timeframe',d.terms.delivery_timeframe);field('Usage license (purpose, media, territory, term)',d.terms.usage_license);field('Licensing restrictions',d.terms.license_restrictions);field('Special agreements (including applicable taxes or exceptions)',d.terms.special_agreements);
 keep(100);heading('Agreed fees and payment');para((d.discount?'Agreed price before discount: '+fmtMoney(d.discount.before)+'\nDiscount ('+d.discount.code+'): -'+fmtMoney(d.discount.amount)+'\n':'')+'Total agreed project price: '+fmtMoney(d.quote)+'\nBooking deposit credited: '+fmtMoney(d.deposit)+'\nTotal received: '+fmtMoney(d.received)+'\nRemaining balance: '+fmtMoney(d.quote-d.received));
 for(const [title,body] of clauses){heading(title);para(d.quote===0&&d.discount&&title==='Fees and payment'?'The agreed scope is complimentary. No deposit, balance, or other payment is due for this scope. Any additional paid work requires a separate written agreement before charges are incurred.':body);}
 para('The following signing page applies to the entire agreement and finalized project terms above.',normal,10,14);
 let signatureFields;
 if(withFields){
  newPage();para('Signatures',serif,24,29);para('Both parties must sign the agreement. Each signature applies to the complete project terms.');
  const clientY=180,photographerY=340;
  page.drawText('CLIENT SIGNATURE',{x:M,y:H-clientY+14,size:10,font:bold,color:ink});
  page.drawText(d.name,{x:M,y:H-clientY-55,size:10,font:normal,color:muted});
  page.drawText('PHOTOGRAPHER SIGNATURE',{x:M,y:H-photographerY+14,size:10,font:bold,color:ink});
  page.drawText(photographer,{x:M,y:H-photographerY-55,size:10,font:normal,color:muted});
  const pageNumber=pdf.getPageCount();
  signatureFields=[[{api_id:'ClientSignature',type:'signature',recipient_id:'1',page:pageNumber,required:true,x:M,y:clientY,width:250,height:40},{api_id:'PhotographerSignature',type:'signature',recipient_id:'2',page:pageNumber,required:true,x:M,y:photographerY,width:250,height:40}]];
 }
 const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawLine({start:{x:M,y:39},end:{x:W-M,y:39},thickness:.6,color:rule});p.drawText('EASTERN LIGHT PHOTOGRAPHY  |  '+AGREEMENT_VERSION,{x:M,y:25,size:8,font:normal,color:muted});let label='Page '+(i+1)+' of '+pages.length;p.drawText(label,{x:W-M-normal.widthOfTextAtSize(label,8),y:25,size:8,font:normal,color:muted});});
 const pdfBase64=await pdf.saveAsBase64({dataUri:false});return withFields?{pdfBase64,fields:signatureFields}:pdfBase64;
}

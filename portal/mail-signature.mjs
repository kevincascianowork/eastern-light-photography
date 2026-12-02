// Shared account identity for studio mail and automated notifications.
const identities={"kevin":["Kevin Catizone-Casciano","Owner & Photographer"],"inquiry":["Eastern Light Photography","Client Inquiries"],"help":["Eastern Light Photography","Client Support"],"scheduling":["Eastern Light Photography","Scheduling"]};
export const signatureText=address=>{
 const key=String(address).split('@')[0], identity=identities[key];
 if(!identity)throw new Error('Unknown studio sender');
 return [...identity,...(key==='kevin'?['Eastern Light Photography']:[]),address,'(631) 672-1217','https://easternlightphoto.com'].join('\n');
};
export const signatureMap=Object.fromEntries(Object.keys(identities).map(k=>[k+'@easternlightphoto.com',signatureText(k+'@easternlightphoto.com')]));
export const signedText=(body,address)=>String(body).trimEnd()+'\n\n-- \n'+signatureText(address);
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const signatureHtml=address=>'<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px;border-top:1px solid #d4d1c4;padding-top:16px"><tr><td style="vertical-align:top;padding-right:14px"><div style="background:#242820;color:#f1efe5;font:normal 22px Georgia;padding:12px 9px;letter-spacing:1px">EL</div></td><td style="font:13px/1.55 Arial,sans-serif;color:#34392e">'+signatureText(address).split('\n').map((line,i)=>i===0?'<strong>'+escape(line)+'</strong>':line.startsWith('https://')?'<a href="'+escape(line)+'" style="color:#53694c">'+escape(line)+'</a>':escape(line)).join('<br>')+'</td></tr></table>';
export const signedHtml=(body,address)=>'<div style="font:14px/1.65 Arial,sans-serif;color:#30362b;white-space:pre-wrap">'+escape(body).replace(/\n/g,'<br>')+'</div>'+signatureHtml(address);

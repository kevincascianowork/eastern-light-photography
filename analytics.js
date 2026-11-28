/* Consent-based measurement; never forward contact or inquiry data. */
(() => {
const ID="G-B14W60Q699", KEY="lipc.analytics.v1";
let active=false;
const path=location.origin+location.pathname;
const ref=(()=>{try{const u=new URL(document.referrer);return u.origin+u.pathname;}catch{return "";}})();
function choice(){try{return localStorage.getItem(KEY)}catch{return null}}
function save(value){try{localStorage.setItem(KEY,value)}catch{}}
function activate(){
 if(active)return;active=true;
 window.dataLayer=window.dataLayer||[];
 window.gtag=function(){window.dataLayer.push(arguments)};
 gtag("js",new Date());
 gtag("config",ID,{page_location:path,page_referrer:ref,allow_google_signals:false,allow_ad_personalization_signals:false});
 const script=document.createElement("script");script.async=true;script.src="https://www.googletagmanager.com/gtag/js?id="+ID;document.head.appendChild(script);
}
window.lipcTrack=(name,params={})=>{if(active&&typeof window.gtag==="function")window.gtag("event",name,params)};
const allowed=new Set(["headshots","personal-branding","residential-listing","larger-residential","event-coverage","commercial-half-day","consultation"]);
document.addEventListener("click",e=>{
 const a=e.target.closest?.("a[href]");if(!a)return;
 const u=new URL(a.href,location.origin);
 if(u.origin===location.origin&&u.pathname==="/booking/"){
  const session=u.searchParams.get("session");
  window.lipcTrack("booking_click",allowed.has(session)?{session_type:session}:{});
 }else if(u.hostname==="cal.com"&&u.pathname.startsWith("/longislandphotoco/")){
  const session=u.pathname.split("/")[2];
  window.lipcTrack("booking_calendar_open",allowed.has(session)?{session_type:session}:{});
 }
});
const panel=document.createElement("section");panel.className="analytics-consent";panel.hidden=true;panel.setAttribute("aria-label","Analytics preferences");
panel.innerHTML='<div><strong>Website analytics</strong><p>Optional analytics helps us improve the site. Inquiry details are never sent to Google Analytics.</p></div><div class="analytics-actions"><button type="button" data-choice="no">No thanks</button><button type="button" data-choice="yes">Allow analytics</button></div>';
document.body.insertBefore(panel,document.querySelector('footer'));
function hide(){panel.hidden=true}
panel.addEventListener("click",e=>{
 const value=e.target.closest?.("[data-choice]")?.dataset.choice;if(!value)return;save(value);hide();
 if(value==="yes")activate();else if(active){window["ga-disable-"+ID]=true;active=false;document.cookie.split(";").forEach(c=>{const name=c.split("=")[0].trim();if(name==="_ga"||name.startsWith("_ga_")){document.cookie=name+"=; Max-Age=0; path=/";document.cookie=name+"=; Max-Age=0; path=/; domain="+location.hostname;}});location.reload();}
});
document.getElementById("analytics-settings")?.addEventListener("click",()=>{panel.hidden=false;panel.scrollIntoView({block:"nearest"});panel.querySelector("button").focus({preventScroll:true})});
if(choice()==="yes")activate();else if(choice()!=="no")panel.hidden=false;
})();

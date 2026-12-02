import {signatureMap} from './mail-signature.mjs';
export function shell(role){
 const admin=role==='admin';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+(admin?'Studio management':'Client portal')+' | Eastern Light Photography</title><link rel="stylesheet" href="/portal.css"><script src="/portal.js" defer></script></head><body data-role="'+role+'"><a class="skip" href="#main">Skip to content</a><header class="site-header"><div class="frame header-inner"><a class="wordmark" href="https://easternlightphoto.com/" aria-label="Eastern Light Photography home">EASTERN LIGHT<span>PHOTOGRAPHY</span></a><div class="header-nav"><span class="header-label">'+(admin?'Studio management':'Client portal')+'</span><button class="quiet hidden" id="logout">Sign out</button></div></div></header><main id="main" aria-busy="true"><div class="frame loading"><p class="kicker">PRIVATE ACCESS</p><h1>Loading your portal.</h1></div></main><footer><div class="frame footer-inner"><div><a class="wordmark" href="https://easternlightphoto.com/">EASTERN LIGHT<span>PHOTOGRAPHY</span></a><p>Smithtown, NY · Serving Long Island</p></div><div class="footer-contact"><a href="mailto:inquiry@easternlightphoto.com">inquiry@easternlightphoto.com</a><br><a href="tel:+16316721217">(631) 672-1217</a><p>© 2026 Eastern Light Photography</p></div></div></footer><noscript>JavaScript is required to use the private portal.</noscript></body></html>'
}
export const css=`
.email-body{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.6}
/* LIPC editorial portal v2 — same palette and typography as the public site. */
:root{
 --ink:#20231f;--paper:#f5f3ed;--white:#fff;--muted:#666b5f;--line:#d5d3c9;
 --gold:#b9ab83;--dark:#30342d;--light:#c2c3b9;--error:#8b3d31;--gap:clamp(18px,2.5vw,32px);
 --gutter:clamp(20px,6vw,84px);--serif:Georgia,"Times New Roman",serif
}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 Arial,Helvetica,sans-serif;min-height:100vh;display:flex;flex-direction:column}
main{flex:1;min-width:0}
.frame{width:min(1440px,100%);margin-inline:auto;padding-inline:var(--gutter)}
.site-header{background:var(--ink);color:var(--paper);border-bottom:1px solid #414339}
.header-inner{min-height:76px;display:flex;align-items:center;justify-content:space-between;gap:20px}
.header-nav{display:flex;align-items:center;gap:26px}
.wordmark{display:inline-block;font-size:12px;font-weight:800;letter-spacing:.17em;line-height:1.45;text-decoration:none}
.wordmark span{display:block;letter-spacing:.26em;font-size:12px}
.header-label{font-size:13px;color:var(--light)}
footer{background:#181b17;color:var(--light);font-size:11px}
.footer-inner{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;padding-block:27px}
.footer-inner p{margin:7px 0 0}
.footer-contact{text-align:right}
a{color:inherit;text-underline-offset:3px}
a:hover{text-decoration:underline}
button,input,select{font:inherit}
button,a.button,summary{cursor:pointer}
button:disabled{opacity:.48;cursor:not-allowed}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #ae935d;outline-offset:3px}
.skip{position:absolute;left:-9999px;z-index:30}
.skip:focus{left:8px;top:8px;background:white;padding:12px}
h1,h2,h3,p{margin:0}
h1,h2{font-family:var(--serif);font-weight:400;letter-spacing:-.045em;line-height:1.09}
h1{font-size:clamp(39px,5vw,68px)}
h2{font-size:clamp(28px,3vw,40px)}
h3{font-size:16px;line-height:1.35}
p{margin:0 0 12px}
p:last-child{margin-bottom:0}
.kicker,.eyebrow,.label{font-size:11px;text-transform:uppercase;letter-spacing:.19em;font-weight:700;color:var(--muted)}
.kicker{margin-bottom:13px}
.muted{color:var(--muted);font-size:14px}
.hidden{display:none!important}
.loading{padding-block:80px}
.page-hero{background:var(--ink);color:var(--paper)}
.hero-inner>div:first-child{min-width:0}.hero-inner{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding-block:42px 38px}
.page-hero h1{max-width:100%;overflow-wrap:anywhere}
.page-hero .kicker,.page-hero .muted{color:var(--light)}
.page-hero .muted{margin-top:13px;max-width:850px;font-size:15px}
.hero-actions{display:flex;gap:9px;flex-wrap:wrap;align-items:center;flex-shrink:0}
.content{padding-block:32px 72px}
.section{margin-top:32px}
.row{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.button,button{display:inline-flex;justify-content:center;align-items:center;gap:8px;min-height:42px;padding:10px 16px;background:var(--ink);color:var(--paper);border:1px solid var(--ink);text-decoration:none;font-size:13px;font-weight:600;line-height:1.35;text-align:center;border-radius:0}
.button:hover,button:hover{background:#414739;text-decoration:none}
.secondary{border-color:#a5a69b;background:transparent;color:var(--ink)}
.secondary:hover{background:#e6e4db}
.quiet{background:transparent;border-color:#858778;color:inherit;font-weight:400}
.quiet:hover{background:rgba(186,188,174,.14)}
.page-hero .secondary{color:var(--paper);border-color:#858778}
.page-hero .secondary:hover{background:#3b4037}
.page-hero .inverse{color:var(--ink);background:#e3e0d3;border-color:#e3e0d3}
.page-hero .inverse:hover{background:#fff}
.text-button{background:none;border:0;border-bottom:1px solid currentColor;color:inherit;padding:4px 0;min-height:30px;font-weight:500}
.text-button:hover{background:none;color:var(--muted)}
.page-hero .text-button:hover{color:#d1c9b5}
.danger{color:var(--error);border-color:#b58b81;background:transparent}
.danger:hover{color:#6a2c24;background:#f3e4df}
.full{width:100%;margin-top:12px}
input:not([type=checkbox]),select{width:100%;min-width:0;min-height:43px;padding:10px 12px;border:1px solid #b9bbaf;background:var(--white);color:var(--ink);border-radius:0;line-height:1.35}
input[type=file]{font-size:13px}
label{display:block;font-size:13px;font-weight:600}
.trust-check{width:17px;height:17px;margin:0;accent-color:var(--ink);flex:none}
.trust-label,.backup-label{display:flex;align-items:center;gap:10px;font-weight:400;font-size:13px}
.notice{padding:12px 14px;background:#e9e6da;border-left:3px solid #a89b71;margin:12px 0;font-size:14px;overflow-wrap:anywhere}
.notice:empty{display:none}
.error{background:#f3e3df;color:#782d24;border-color:#a7503b}
.panel{padding:var(--gap);border:1px solid var(--line);background:#fff}
.panel h2{margin-bottom:12px}
.panel h3{margin-bottom:8px}
.panel .muted{margin-bottom:14px}
.auth-layout{display:grid;grid-template-columns:1fr 1fr;min-height:calc(100vh - 191px)}
.auth-intro{display:flex;flex-direction:column;justify-content:center;padding:clamp(38px,6vw,100px) var(--gutter);background:var(--ink);color:var(--paper);border-right:1px solid #414339}
.auth-intro h1{max-width:600px;font-size:clamp(43px,5.3vw,76px);margin-bottom:20px}
.auth-intro .kicker,.auth-intro .muted{color:var(--light)}
.auth-intro .muted{font-size:16px;max-width:430px}
.auth-intro .auth-rule{height:1px;background:#606558;width:70px;margin:24px 0}
.auth-form{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:clamp(32px,6vw,90px) var(--gutter)}
.login{width:min(100%,440px)}
.login h2{font-size:clamp(35px,4vw,49px);margin-bottom:12px}
.login .muted{margin-bottom:20px}
.login form label{margin:16px 0 6px}
.login form .trust-label{margin:15px 0 8px}
.login form input[autocomplete=one-time-code]{font-size:23px;letter-spacing:.25em}
.login form .button,.login form button{margin-top:18px}
.login .help{font-size:13px;color:var(--muted);margin-top:24px}
.login .help a{text-decoration:underline}
.auth-back{width:min(100%,440px);margin-bottom:20px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(142px,1fr));border-block:1px solid var(--line);margin-bottom:28px}
.stat{padding:18px 20px;border-right:1px solid var(--line);min-width:0}
.stat:first-child{padding-left:0}
.stat:last-child{border-right:0}
.stat small{display:block;color:var(--muted);font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.105em;margin-bottom:5px}
.stat strong{font-size:23px;line-height:1.22;font-weight:600;overflow-wrap:anywhere}
.stat .small-value{font-size:17px}
.toolbar{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:12px}
.toolbar h2{margin:0}
.filter-controls{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}
.filter-controls>div{min-width:155px}
.filter-controls label{margin-bottom:5px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.filter-controls .search-field{flex:1;min-width:200px}
.count{font-size:12px;color:var(--muted);margin-bottom:10px}
.status-pill{display:inline-flex;gap:6px;align-items:center;font-size:11px;font-weight:600;line-height:1.2;padding:5px 8px;background:#eae8df;color:#53594e;white-space:normal}
.status-pill::before{content:'';width:6px;height:6px;background:currentColor;flex:none;border-radius:50%}
.status-good{background:#e2e9df;color:#38543c}
.status-wait{background:#efe7d5;color:#705a2a}
.status-alert{background:#f3e3df;color:var(--error)}
.table{border-collapse:collapse;width:100%;font-size:14px;table-layout:auto}
.table th{text-transform:uppercase;letter-spacing:.09em;font-size:10px;font-weight:700;color:var(--muted);background:#ebe9e0;text-align:left;padding:12px 14px;white-space:nowrap}
.table td{padding:17px 14px;border-bottom:1px solid var(--line);vertical-align:middle;overflow-wrap:anywhere}
.table td:first-child{width:32%}
.table tr:hover td{background:#eeece3}
.table .project-title{display:inline-flex;justify-content:flex-start;text-align:left;padding:0;border:none;min-height:auto;background:none;color:var(--ink);font-size:16px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
.table .project-title:hover{text-decoration:underline;text-underline-offset:4px}
.table .project-sub{margin-top:4px;color:var(--muted);font-size:12px}
.table .table-open{font-size:17px;line-height:1;padding:4px 0;min-height:30px;color:var(--muted);border:0;background:none}
.table .table-open:hover{color:var(--ink)}
.table td[data-label=Open]{width:32px}
.empty{padding:32px;border:1px dashed #c4c4b8;text-align:center;color:var(--muted);font-size:14px}
.empty h3{color:var(--ink);margin-bottom:8px}
.disclosure{border-block-end:1px solid var(--line);padding-block:16px}
.disclosure summary,.download-group summary{display:flex;justify-content:space-between;align-items:center;gap:10px;list-style:none;font-size:14px;font-weight:600}
summary::-webkit-details-marker{display:none}
.disclosure summary::after,.download-group summary::after{content:'+';font-size:19px;font-weight:400;color:var(--muted)}
.disclosure[open] summary::after,.download-group[open] summary::after{content:'−'}
.disclosure-body{padding-top:18px}
.create-panel{margin-bottom:28px;border:1px solid var(--line);background:var(--white);padding:16px 20px}
.create-panel summary{font-size:16px}
.create-panel .form-grid{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:end}
.create-panel .form-grid label{margin-bottom:5px}
.create-panel .actions{margin-top:12px}
.storage-note{font-size:12px;color:var(--muted);margin-top:-14px;margin-bottom:28px}
.workspace{display:grid;grid-template-columns:minmax(0,1fr) minmax(270px,330px);gap:var(--gap);align-items:start}
.workspace>section,.workspace>aside{min-width:0}
.side-panel{border-top:2px solid var(--ink)}
.side-panel .control-section{padding:20px 0;border-bottom:1px solid var(--line)}
.side-panel h2{font-size:27px;margin-bottom:12px}
.side-panel h3{margin-bottom:8px}.retention-title{display:block;font-family:var(--serif);font-size:27px;line-height:1.12;letter-spacing:-.035em;font-weight:400}.control-section .kicker{display:block;margin-bottom:9px}.control-section .status-pill+.muted{margin-top:12px}
.side-panel .actions{align-items:stretch}
.side-panel .actions .button,.side-panel .actions button{flex:auto}
.control-section .muted{font-size:13px;margin-bottom:12px}
.extend-row{display:flex;gap:8px;align-items:center;margin:8px 0}
.extend-row input{max-width:88px}
.danger-zone{padding-top:18px;border-top:1px solid #cba39b;margin-top:16px}
.danger-zone input[type=text]{max-width:220px;display:block;margin:7px 0}
.backup-label{margin:12px 0}
.upload-box{border:1px dashed #b9bbaf;background:#eeece3;padding:20px;margin:14px 0}
.upload-box label{margin-bottom:7px}
.upload-box .actions{margin:12px 0 0}
.progress{width:100%;height:10px;accent-color:var(--ink);margin-top:12px}
.gallery-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:16px}
.gallery-card{display:flex;flex-direction:column;align-items:stretch;text-align:left;justify-content:space-between;gap:24px;padding:24px;border:1px solid var(--line);background:#fff;color:var(--ink);min-height:185px}
.gallery-card:hover{background:#eae8df;border-color:#aaa99c}
.gallery-card h3{font-family:var(--serif);font-size:30px;font-weight:400;letter-spacing:-.035em;overflow-wrap:anywhere;margin:12px 0 7px}
.gallery-card .status-pill{align-self:flex-start}
.gallery-card .card-action{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding-top:13px;font-size:13px;font-weight:600}
.gallery-card .muted{font-size:12px}
.delivery-band{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;padding:0 0 20px;border-bottom:1px solid var(--line);margin-bottom:25px}
.delivery-band .status-pill{margin-bottom:7px}
.delivery-band .muted{font-size:13px}
.gallery-head{margin-bottom:18px}
.downloads{display:flex;align-items:flex-start;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.download-group{position:relative;border:1px solid #a5a69b;background:#fff;padding:10px 13px;min-width:175px}
.download-group .actions{margin-top:10px}
.download-group a{flex:1}
.photos{columns:3;column-gap:16px}
.workspace .photos{columns:2}
.photo{display:inline-block;vertical-align:top;width:100%;break-inside:avoid;margin:0 0 18px;border:0;background:transparent;min-width:0}
.photo-preview{display:block;width:100%;padding:0;border:0;background:#e1ded2;min-height:0;overflow:hidden}
.photo-preview:hover{background:#e1ded2;opacity:.95}
.photo img{width:100%;height:auto;max-height:660px;object-fit:contain;display:block}
.photo-body{padding:10px 0 12px;border-bottom:1px solid var(--line)}
.photo-name{font-size:12px;overflow-wrap:anywhere;line-height:1.4;margin:0 0 7px;color:var(--muted)}
.photo .actions{gap:14px}
.photo .actions button,.photo .button,.photo .actions a{font-size:12px;min-height:32px;padding:4px 0;background:none;border:none;color:var(--ink);font-weight:500;text-decoration:underline;text-underline-offset:3px}
.photo .actions a.photo-download{min-height:42px;padding:10px 16px;background:var(--ink);color:var(--paper);border:1px solid var(--ink);font-weight:600;text-decoration:none}
.photo .actions a.photo-download:hover{background:#414739}
.download-group summary.button::after{color:inherit}
.photo .actions [aria-pressed=true]{font-weight:700;color:#37543b}
.photo .actions button.danger{color:var(--error)}
.photo .actions button:hover,.photo .actions a:hover{color:var(--muted)}
.photo .muted{font-size:12px;margin-bottom:6px}
.project-details{background:#fff;border:1px solid var(--line);padding:20px 24px;margin:0 0 28px}
.project-details .stats{margin:16px 0;border-top:0}
.project-details .stat strong{font-size:20px}
.project-details summary{font-family:var(--serif);font-size:26px;font-weight:400;letter-spacing:-.03em}
.project-details .actions{margin-top:14px}
dialog{border:1px solid #65685d;color:var(--paper);background:var(--ink);max-width:96vw;max-height:96vh;padding:16px}
dialog::backdrop{background:#181b17ee}
dialog img{display:block;object-fit:contain;max-width:91vw;max-height:82vh;margin:auto}
.lightbox-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:12px;font-size:13px}
.lightbox-toolbar .quiet{min-height:32px}
@media(max-width:1050px){.stats{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}.workspace{grid-template-columns:minmax(0,1fr) minmax(255px,280px)}.table td,.table th{padding-inline:10px}.hero-inner{align-items:flex-start}.hero-actions{flex-shrink:1}}
@media(max-width:760px){
 .header-inner{min-height:66px}.header-nav{gap:12px}.header-label{font-size:12px}.header-nav button{min-height:36px;padding:7px 12px}
 .hero-inner{display:block;padding-block:31px}.hero-actions{margin-top:20px}
 .auth-layout{grid-template-columns:1fr;min-height:0}.auth-intro{padding:35px var(--gutter);border-right:0}.auth-intro h1{font-size:clamp(39px,8vw,58px);margin-bottom:10px}.auth-intro .auth-rule{display:none}.auth-intro .muted{font-size:14px;margin-bottom:0}.auth-form{padding:35px var(--gutter) 50px;align-items:flex-start}.auth-form .login{width:100%}
 .content{padding-block:24px 48px}.stats{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:20px}.stat{padding:13px 12px;border-bottom:1px solid var(--line)}.stat:nth-child(odd){padding-left:0}.stat:nth-child(even){border-right:0}.stat:last-child{border-bottom:0}.stat:nth-last-child(2):nth-child(odd){border-bottom:0}.stat strong{font-size:20px}
 .toolbar{display:block}.filter-controls{margin-top:16px}.filter-controls>div,.filter-controls .search-field{min-width:0;flex:1}.filter-controls>div:first-child{flex:1.2}
 .table,.table tbody{display:block}.table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 .table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 16px;border-block-end:1px solid var(--line);padding:16px 0}
 .table td{padding:0!important;border:0!important;min-width:0}.table td:first-child{width:auto;grid-column:1/-1}.table td[data-label]:not([data-label=Open]):not([data-label=Project])::before{content:attr(data-label);display:block;font-size:10px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-bottom:3px}.table td[data-label=Open]{display:none}.table tr:hover td{background:none}.table .project-title{font-size:17px}.table td[colspan]{grid-column:1/-1}
 .workspace{display:flex;flex-direction:column}.workspace>aside,.workspace>section{width:100%}.workspace>aside{order:-1}.side-panel{display:block}.photos,.workspace .photos{columns:2;column-gap:14px}.photo{margin-bottom:12px}.photo .actions{gap:9px}.photo img{max-height:480px}
 .delivery-band{align-items:flex-start}.downloads{justify-content:flex-start}.project-details{padding:18px}.create-panel .form-grid{grid-template-columns:1fr}.footer-contact{text-align:left}
}
@media(max-width:420px){.header-label{display:none}.photos,.workspace .photos{columns:1}.photo img{max-height:580px}.filter-controls{display:grid;grid-template-columns:1fr}.gallery-card{min-height:150px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}

.prep-layout{display:grid;grid-template-columns:minmax(240px,0.8fr) minmax(0,1.5fr);gap:clamp(24px,5vw,72px);align-items:start}
.prep-guide,.prep-questionnaire,.proof-panel{border-top:1px solid var(--line,#677063);padding-top:24px}
.prep-list{padding-left:1.3rem;line-height:1.6;display:grid;gap:16px}
.prep-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:24px 0}
.prep-field{min-width:0;display:flex;flex-direction:column;gap:8px}
.prep-field textarea{font:inherit;color:inherit;background:transparent;border:1px solid var(--line,#777);padding:12px;min-height:100px;resize:vertical;width:100%;box-sizing:border-box}
.prep-response{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6}
.proof-panel{margin:32px 0 44px}
.proof-controls{align-items:end;margin:20px 0}
.proof-controls input{max-width:150px}
.proof-selected{outline:2px solid #b5bc9d;outline-offset:2px}
@media(max-width:760px){.prep-layout,.prep-fields{grid-template-columns:1fr}.proof-controls{align-items:stretch}}

.discount-panel{margin-bottom:26px;padding:18px 0;border-top:1px solid var(--line)}
.discount-panel .discount-form input{max-width:320px}
.discount-claims{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:20px}
.discount-claim{border:1px solid var(--line);padding:22px;background:var(--paper)}
.discount-claim input{max-width:220px}
.discount-claim .actions{flex-wrap:wrap}
.discount-form .actions{flex-wrap:wrap}
/* Eastern Light correspondence — editorial, compact, independent mailbox design. */
.mail-workspace{max-width:1600px;margin:26px auto 48px;padding:0 24px;font-size:14px}
.mail-header{display:grid;grid-template-columns:minmax(180px,1fr) minmax(260px,2fr) auto;align-items:center;gap:24px;padding:8px 0 22px;border-bottom:1px solid var(--line)}
.mail-header h1{font-size:38px;margin:0}.mail-header .kicker{font-size:9px;margin:0 0 7px}
.mail-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #cbcabe;padding:5px 10px;max-width:720px}
.mail-search span{font-size:24px;color:#736f60}.mail-search input{border:0!important;background:transparent!important;min-height:34px!important;padding:6px!important;outline:none}
.mail-search-btn{min-height:34px;background:#e9e6dc;border:0;color:#35382f;padding:6px 12px}
.mail-header-status{display:flex;align-items:center;gap:7px;color:#666b5e;font-size:12px;white-space:nowrap}
.mail-status-dot{width:7px;height:7px;border-radius:50%;background:#5b795c}
.mail-grid{display:grid;grid-template-columns:235px minmax(0,1fr);min-height:calc(100vh - 240px);border:1px solid var(--line);border-top:0;background:#fff}
.mail-sidebar{background:#f0eee6;border-right:1px solid #d8d5c9;padding:20px 12px;display:flex;flex-direction:column;gap:3px}
.mail-section-label{font-size:10px;font-weight:700;letter-spacing:.15em;color:#74766c;padding:13px 10px 6px}
.mail-compose-button{margin:2px 4px 12px;background:#2b3027;color:#f8f6ef;border:0;min-height:44px;justify-content:flex-start;padding-left:18px;font-size:14px}
.mail-account,.mail-folder{border:0;background:transparent;color:#4a4d42;justify-content:flex-start;gap:9px;text-align:left;padding:8px 10px;min-height:40px;font-weight:500}
.mail-account:hover,.mail-folder:hover,.mail-folder.active,.mail-account.active{background:#deddd0;color:#22251e}
.mail-account.active,.mail-folder.active{box-shadow:inset 3px 0 #777b62;font-weight:700}
.mail-avatar{display:inline-flex;width:29px;height:29px;min-width:29px;align-items:center;justify-content:center;border:1px solid #c1bca8;background:#dcd7c5;color:#4c4d40;font:600 12px Arial}
.mail-account-name{flex:1;min-width:0;line-height:1.15;text-transform:capitalize}.mail-account-name small{display:block;font-size:9px;letter-spacing:-.03em;color:#757868;font-weight:400;text-transform:none;margin-top:3px}
.mail-count{font-size:11px;color:#50624c}.mail-folder-icon{font-size:18px;width:23px;color:#777a69;text-align:center}
.mail-sidebar-foot{margin-top:auto;padding:16px 9px 4px;border-top:1px solid #d6d3c6;display:grid;gap:8px}.mail-sidebar-foot>span{font-size:9px;letter-spacing:.15em;color:#787a6e}.mail-provider-link{font-size:12px;text-decoration:underline;color:#555b4c}.mail-back{background:transparent;border:0;padding:8px 0;color:#4a5043;justify-content:flex-start;font-size:12px}
.mail-main{min-width:0;background:#fff}.mail-pane{min-height:100%;display:flex;flex-direction:column}.mail-list-heading{padding:24px 26px 18px;display:flex;justify-content:space-between;align-items:center;gap:10px}.mail-list-heading h2{font-size:34px;margin:0}.mail-list-heading .kicker{font-size:10px;margin:0 0 6px}.mail-list-count{font-size:12px;color:#777a70}
.mail-toolbar{background:#f8f7f2;border-top:1px solid #e0ded4;border-bottom:1px solid #e0ded4;padding:8px 18px;display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;min-height:50px}.mail-toolbar-group{display:flex;gap:4px;align-items:center;flex-wrap:wrap}.mail-tool{background:transparent;border:1px solid #d1d0c4;color:#4a4e43;min-height:32px;padding:5px 10px;font-size:12px;font-weight:500}.mail-tool:hover{background:#e6e5da}.mail-primary{background:#30362b;border:0;color:white;min-height:38px;padding:8px 18px}.mail-toolbar-meta,.mail-selected{color:#6b6f63;font-size:12px}
.mail-list-labels{display:grid;grid-template-columns:68px minmax(130px,1.1fr) minmax(160px,2.2fr) 75px;gap:12px;padding:10px 20px;background:#faf9f5;color:#777b70;font-size:10px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;border-bottom:1px solid #e6e5dc}
.mail-list input[type=checkbox]{accent-color:#666f58;width:16px;height:16px;margin:0;cursor:pointer}.mail-row{display:flex;align-items:center;gap:10px;padding:0 20px;border-bottom:1px solid #e9e8e0;min-height:59px;background:#f9f9f6}.mail-row.unread{background:#fff;border-left:3px solid #75836a;padding-left:17px}.mail-row:hover{background:#f1f0e9}.mail-row-tools{display:flex;align-items:center;gap:7px;width:58px;flex-shrink:0}.mail-star{min-height:28px;width:27px;padding:0;background:transparent;color:#8b8c81;border:0;font-size:22px}.mail-star.starred{color:#9a793b}
.mail-row-content{width:100%;display:grid;grid-template-columns:minmax(130px,1.1fr) minmax(160px,2.2fr) 75px;gap:12px;align-items:center;justify-content:stretch;text-align:left;min-height:58px;padding:10px 0;border:0;background:transparent;color:#33372d;font-weight:400}
.mail-row.unread .mail-row-person,.mail-row.unread .mail-row-subject>span{font-weight:700}.mail-row-person,.mail-row-subject{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mail-row-person small{display:block;color:#777c70;font-size:10px;font-weight:400;margin-top:3px}.mail-row-subject>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mail-row-date{text-align:right;font-size:12px;color:#6c7065}.mail-state{display:inline-block;margin-left:6px;font-size:9px;color:#6b755f;padding:2px 4px;background:#e9ebe2}
.mail-label{display:inline-flex;background:#ece9d9;color:#646450;gap:4px;padding:2px 6px;margin:2px 4px;font-size:11px;border:0;min-height:20px}.mail-empty{min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;gap:10px;color:#787a6e}.mail-empty>span{font-size:30px}.mail-empty h3{font:400 27px var(--serif);color:#41473a;margin:0}.mail-empty p{max-width:420px;margin:0}
.mail-pagination{display:flex;align-items:center;gap:8px;padding:16px 20px;flex-wrap:wrap;color:#828477}.mail-pagination small{margin-left:auto;font-size:11px}
.mail-reading-content{padding:28px 34px;max-width:1050px}.mail-reading-content h2{font-size:36px;margin:5px 0 22px;overflow-wrap:anywhere}.mail-reading .mail-toolbar{justify-content:flex-start}.mail-sender{display:flex;align-items:flex-start;gap:12px;border-bottom:1px solid #e3e1d7;padding:0 0 18px;flex-wrap:wrap}.mail-sender p{font-size:12px;color:#6b6e64;margin:2px 0}.mail-reading-date{margin-left:auto;color:#787b6c}.mail-label-row{display:flex;align-items:center;gap:5px;margin-top:12px;flex-wrap:wrap}.mail-label-row input{max-width:150px;min-height:32px!important;font-size:12px}.mail-message-body{font:14px/1.7 Arial,Helvetica,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;margin:24px 0;color:#30362f;min-height:100px}.mail-reply-actions,.mail-compose-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:18px;border-top:1px solid #e5e2d8}.mail-attachments{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.mail-attachments h3{width:100%;font-size:12px;letter-spacing:.1em;text-transform:uppercase}.mail-attachment{background:#f0eee4;border:1px solid #d8d3c4;color:#444a3e;font-size:12px}
.mail-compose-fields{padding:0 26px 26px}.mail-compose-field{display:grid;grid-template-columns:64px 1fr;align-items:center;border-bottom:1px solid #deddd4;gap:10px;color:#73776b;padding:4px 0;font-size:12px}.mail-compose-field input,.mail-compose-field select{background:white!important;border:0!important;min-height:36px!important}.mail-compose-body{width:100%;border:0;background:#fff;resize:vertical;font:15px/1.7 Arial,Helvetica,sans-serif;padding:18px 8px;color:#30362f;min-height:290px;outline-color:#a9ad9b}.mail-file-label{display:flex;align-items:center;gap:10px;color:#75796d;font-size:12px;flex-wrap:wrap}.mail-file-label input{width:auto!important;max-width:100%;font-size:12px}.mail-remove{font-size:12px;color:#626454;background:transparent;border:0;min-height:16px;padding:0 4px}
.mail-row-person{position:relative;padding-left:16px}.mail-row-person::before{content:"";position:absolute;left:0;top:5px;width:8px;height:8px;border-radius:50%;background:transparent}.mail-row.unread .mail-row-person::before{background:#53694c}
.mail-brand-avatar{background:#242820;color:#f1efe5;border-color:#242820;border-radius:50%;font:normal 13px Georgia;letter-spacing:-.5px}.mail-signature-block{display:flex;gap:14px;align-items:flex-start;border-top:1px solid #deddd4;padding:16px 8px;margin-bottom:16px}.mail-signature-preview{font:13px/1.55 Arial,sans-serif;color:#4a5043;white-space:pre-wrap;margin:0}
/* Mail controls must override the shared dark-green button hover. */
.mail-workspace .mail-row-content:hover,.mail-workspace .mail-row-content:focus-visible{background:transparent;color:#25291f}
.mail-workspace .mail-star:hover,.mail-workspace .mail-star:focus-visible,.mail-workspace .mail-back:hover,.mail-workspace .mail-remove:hover,.mail-workspace .mail-label:hover,.mail-workspace .mail-attachment:hover,.mail-workspace .mail-search-btn:hover,.mail-workspace .mail-tool:hover{background:#e4e3d8;color:#30362b}
.mail-workspace .mail-account:hover,.mail-workspace .mail-folder:hover{background:#deddd0;color:#22251e}
.mail-workspace .mail-compose-button:hover,.mail-workspace .mail-primary:hover{background:#414739;color:#fff}
.mail-workspace button:focus-visible{outline:2px solid #777b62;outline-offset:2px}

@media(max-width:800px){.mail-workspace{padding:0 12px;margin-top:14px}.mail-header{grid-template-columns:1fr auto;gap:12px}.mail-search{grid-column:1/-1;grid-row:2}.mail-grid{grid-template-columns:1fr}.mail-sidebar{border-right:0;border-bottom:1px solid #d8d5c9;display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;padding:8px;gap:4px}.mail-section-label,.mail-account-name small,.mail-account .mail-avatar{display:none}.mail-sidebar-foot{display:flex;margin:0;padding:0;border:0}.mail-sidebar-foot>span,.mail-provider-link{display:none}.mail-compose-button{margin:0;min-height:36px;padding:8px 12px}.mail-account,.mail-folder{min-height:32px;padding:5px 8px;font-size:12px}.mail-folder-icon{display:none}.mail-list-heading{padding:18px 14px}.mail-list-heading h2,.mail-header h1{font-size:29px}.mail-list-labels{display:none}.mail-row{padding:0 12px;gap:5px}.mail-row.unread{padding-left:9px}.mail-row-tools{width:43px;gap:3px}.mail-row-content{grid-template-columns:minmax(0,1fr) 55px;gap:5px;min-height:75px}.mail-row-subject{grid-row:2;grid-column:1}.mail-row-date{grid-column:2;grid-row:1}.mail-reading-content{padding:20px 16px}.mail-reading-content h2{font-size:28px}.mail-compose-fields{padding:0 15px 20px}.mail-pagination small{margin-left:0}}
`;
export const script=String.raw`
'use strict';
const main=document.getElementById('main'),logout=document.getElementById('logout'),role=document.body.dataset.role;
let current=null,challenge=null,pinAvailable=false;
const el=(tag,attrs={},...children)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v!==null&&v!==undefined)n.setAttribute(k,v);}for(const c of children.flat()){if(c!==undefined&&c!==null)n.append(c instanceof Node?c:document.createTextNode(String(c)))}return n};
const button=(label,fn,style='')=>el('button',{type:'button',class:style,onclick:fn},label);
const link=(label,href,style='button')=>el('a',{href,class:style,rel:'noreferrer'},label);
const notice=(msg='',error=false)=>el('p',{class:'notice'+(error?' error':''),role:'status'},msg);
const money=v=>typeof v==='number'?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v):'Not finalized';
const day=v=>v?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'America/New_York'}).format(new Date(v)):'Not set';
const state=g=>g.available?'Ready for delivery':g.state==='revoked'?'Revoked':g.expires_at&&g.expires_at<Date.now()?'Expired':g.state==='released'?'Temporarily unavailable':g.state==='ready'?'Awaiting verified payment':'Preparing your gallery';
function clear(...nodes){main.replaceChildren(...nodes.flat());main.setAttribute('aria-busy','false');window.scrollTo(0,0)}
const frame=(...children)=>el('div',{class:'frame content'},children);
function hero(kicker,title,description='',actions=[]){
 return el('section',{class:'page-hero'},el('div',{class:'frame hero-inner'},el('div',{},el('p',{class:'kicker'},kicker),el('h1',{},title),description?el('p',{class:'muted'},description):null),actions.length?el('div',{class:'hero-actions'},actions):null))
}
function authPage(content,back=null){
 const studio=role==='admin';
 clear(el('div',{class:'auth-layout'},el('section',{class:'auth-intro'},el('p',{class:'kicker'},studio?'PRIVATE / STUDIO MANAGEMENT':'PRIVATE / CLIENT GALLERIES'),el('h1',{},studio?'Your studio, in one place.':'Your photographs.'),el('div',{class:'auth-rule','aria-hidden':'true'}),el('p',{class:'muted'},studio?'Manage projects, delivery and private galleries.':'A private space to view, select and download your photographs.')),el('section',{class:'auth-form'},back?el('div',{class:'auth-back'},back):null,content)))
}
function stat(label,value){return el('div',{class:'stat'},el('small',{},label),el('strong',{class:String(value).length>18?'small-value':''},value))}
const stats=(...items)=>el('div',{class:'stats'},items);
function pill(value){const mood=/^(Delivered|Released|Ready for delivery|Available)$/.test(value)?'status-good':/^(Awaiting|Preparing|Access on hold|Temporarily)/.test(value)?'status-wait':/^(Expired|Revoked|Deletion pending)$/.test(value)?'status-alert':'';
 return el('span',{class:'status-pill '+mood},value)
}
const empty=(heading,description)=>el('div',{class:'empty'},el('h3',{},heading),el('p',{},description));
async function api(path,method='GET',data){const opts={method,credentials:'same-origin',cache:'no-store'};if(data instanceof FormData)opts.body=data;else if(data!==undefined){opts.headers={'Content-Type':'application/json'};opts.body=JSON.stringify(data)}
 const r=await fetch('/api'+path,opts),ret=await r.json().catch(()=>({error:'Service unavailable'}));if(!r.ok)throw Error(ret.error||'Request failed');return ret}
function login(forceEmail=false){logout.classList.add('hidden');
 if(role==='client'&&!forceEmail)return clientAccessLogin();
 if(role==='admin'&&!forceEmail&&pinAvailable)return pinLogin();
 const status=notice(),email=el('input',{type:'email',name:'email',id:'email',autocomplete:'email',required:'',placeholder:'you@example.com'}),submit=el('button',{type:'submit',class:'full'},'Send secure code');
 const form=el('form',{onsubmit:async e=>{e.preventDefault();submit.disabled=true;status.textContent='Sending…';try{const res=await api('/sign-in','POST',{email:email.value});challenge=res.challenge;verifyView(email.value)}catch(err){status.textContent=err.message;status.classList.add('error');submit.disabled=false}}},el('label',{for:'email'},'Email address'),email,submit,status);
 authPage(el('section',{class:'login'},el('p',{class:'kicker'},'SECURE SIGN IN'),el('h2',{},'Sign in.'),el('p',{class:'muted'},'Enter your '+(role==='admin'?'studio email address.':'project email address. We’ll send you a secure sign-in code.') ),form,role==='admin'&&pinAvailable?button('Use permanent PIN',pinLogin,'secondary full'):role==='client'?button('Use my access code',()=>login(),'secondary full'):null,el('p',{class:'help'},'Need help? ',link('Contact us','mailto:inquiry@easternlightphoto.com',''),' · ',link('Call (631) 672-1217','tel:+16316721217',''))))}
function clientAccessLogin(){logout.classList.add('hidden');
 const gallery=new URL(location.href).searchParams.get('gallery'),linked=Boolean(gallery);
 const status=notice(),email=el('input',{type:'email',name:'email',id:'email',autocomplete:'username',required:'',placeholder:'you@example.com'}),code=el('input',{type:'password',name:'access-code',id:'access-code',autocomplete:'current-password',maxlength:32,required:'',placeholder:'XXXX-XXXX-XXXX-XXXX'}),submit=el('button',{type:'submit',class:'full'},linked?'Open your gallery':'Sign in');
 const form=el('form',{onsubmit:async e=>{e.preventDefault();submit.disabled=true;status.classList.remove('error');try{await api('/client-access/login','POST',{...(linked?{gallery}:{email:email.value}),code:code.value});code.value='';await home()}catch(err){status.textContent=err.message;status.classList.add('error');submit.disabled=false}}},linked?null:el('label',{for:'email'},'Booking email'),linked?null:email,el('label',{for:'access-code'},'Client access code'),code,submit,status);
 authPage(el('section',{class:'login'},el('p',{class:'kicker'},'PRIVATE CLIENT ACCESS'),el('h2',{},linked?'Open your gallery.':'Sign in.'),el('p',{class:'muted'},linked?'Enter the private access code from your gallery email. No email address required.':'Use the reusable access code included in your preparation, proof or gallery email.'),form,button('Need an access code?',()=>login(true),'secondary full'),el('p',{class:'help'},'Need help? ',link('Contact us','mailto:inquiry@easternlightphoto.com',''),' · ',link('Call (631) 672-1217','tel:+16316721217',''))))}

function pinField(id,autocomplete){return el('input',{id,name:id,type:'password',inputmode:'numeric',autocomplete,pattern:'[0-9]{6}',maxlength:6,minlength:6,required:''})}
function pinLogin(){logout.classList.add('hidden');const status=notice(),email=el('input',{type:'email',name:'email',id:'email',autocomplete:'username',required:'',placeholder:'you@example.com'}),pin=pinField('pin','current-password'),submit=el('button',{type:'submit',class:'full'},'Sign in');
 const form=el('form',{onsubmit:async e=>{e.preventDefault();submit.disabled=true;try{await api('/admin-pin/login','POST',{email:email.value,pin:pin.value});pin.value='';await home()}catch(err){pin.value='';status.textContent=err.message;status.classList.add('error');submit.disabled=false}}},el('label',{for:'email'},'Studio email'),email,el('label',{for:'pin'},'Six-digit PIN'),pin,submit,status);
 authPage(el('section',{class:'login'},el('p',{class:'kicker'},'TRUSTED BROWSER'),el('h2',{},'Welcome back.'),el('p',{class:'muted'},'Sign in using your permanent PIN on this trusted browser.'),form,button('Use an email code instead',()=>login(true),'secondary full')))}
function verifyView(addr){let activeChallenge=challenge;const status=notice(),code=el('input',{id:'code',name:'code',inputmode:'numeric',autocomplete:'one-time-code',pattern:'[0-9]{6}',maxlength:6,required:'',placeholder:'000000'}),submit=el('button',{type:'submit',class:'full'},'Sign in'),trust=el('input',{type:'checkbox',id:'trust-browser',class:'trust-check'});
 const resend=button('Resend email code',async()=>{resend.disabled=submit.disabled=true;status.classList.remove('error');status.textContent='Requesting a new code…';try{const res=await api('/sign-in','POST',{email:addr,previous_challenge:activeChallenge});activeChallenge=res.challenge;code.value='';status.textContent='A new code has been requested. Use the newest email.';code.focus()}catch(err){status.textContent=err.message;status.classList.add('error')}finally{resend.disabled=submit.disabled=false}},'secondary full');
 const form=el('form',{onsubmit:async e=>{e.preventDefault();resend.disabled=submit.disabled=true;status.classList.remove('error');try{await api('/verify','POST',{challenge:activeChallenge,code:code.value,...(role==='admin'?{trust:trust.checked}:{})});if(role==='admin')pinAvailable=(await api('/session')).pin_available;await home()}catch(err){status.textContent=err.message;status.classList.add('error');resend.disabled=submit.disabled=false}}},el('label',{for:'code'},'Six-digit code'),code,role==='admin'?el('label',{for:'trust-browser',class:'trust-label'},trust,' Trust this browser for 30 days'):null,submit,status);
 authPage(el('section',{class:'login'},el('p',{class:'kicker'},'EMAIL VERIFICATION'),el('h2',{},'Check your email.'),el('p',{class:'muted'},'If '+addr+' has access, your sign-in code is on its way. It expires in 10 minutes. Check Spam or Junk if needed.'),form,resend,button('Use a different email',()=>login(true),'text-button full')));code.focus()}
async function pinSetup(){
 const info=await api('/session'),status=notice();
 const back=button('Back to galleries',adminHome,'secondary');
 if(!info.pin_setup_allowed){
  authPage(el('section',{class:'login'},el('h2',{},'PIN security.'),el('p',{},'For your protection, setting or changing your permanent PIN requires a fresh email verification code.'),button('Verify by email',async()=>{try{await api('/sign-out','POST',{});login(true)}catch(e){status.textContent=e.message}},'full'),status),back);return;
 }
 const pin=pinField('new-pin','new-password'),confirmPin=pinField('confirm-pin','new-password'),submit=el('button',{type:'submit',class:'full'},'Save permanent PIN');
 const form=el('form',{onsubmit:async e=>{e.preventDefault();if(pin.value!==confirmPin.value){status.textContent='PINs must match.';status.classList.add('error');return}submit.disabled=true;try{await api('/admin-pin/setup','POST',{pin:pin.value,confirm_pin:confirmPin.value});pin.value=confirmPin.value='';pinAvailable=true;authPage(el('section',{class:'login'},el('h2',{},'PIN saved.'),el('p',{},'This browser is trusted for 30 days. You can now use your studio email and permanent PIN to sign in.'),el('p',{class:'muted'},'Changing the PIN invalidates previously trusted browsers. Use an email code any time to regain access.')),back)}catch(err){pin.value=confirmPin.value='';status.textContent=err.message;status.classList.add('error');submit.disabled=false}}},el('label',{for:'new-pin'},'Six-digit PIN'),pin,el('label',{for:'confirm-pin'},'Confirm PIN'),confirmPin,submit,status);
 authPage(el('section',{class:'login'},el('h2',{},info.pin_configured?'Change your PIN.':'Set your PIN.'),el('p',{class:'muted'},'Use an six-digit PIN that you have not shared. Saving a PIN trusts this browser for 30 days and invalidates any previous PIN devices.'),form),back)
}
async function home(){logout.classList.remove('hidden');try{if(role==='admin'){const params=new URL(location.href).searchParams;if(params.has('discounts'))await adminDiscounts();else if(params.has('gallery'))await adminGallery(params.get('gallery'));else await adminHome()}else{const params=new URL(location.href).searchParams,id=params.get('gallery'),prep=params.get('prepare');if(prep)await clientPreparation(prep);else if(id)await clientGallery(id);else await clientHome()}}catch(e){clear(hero('PRIVATE ACCESS','Portal unavailable.'),frame(notice(e.message,true),button('Try again',home,'secondary')))}}
logout.onclick=async()=>{try{await api('/sign-out','POST',{});history.replaceState(null,'','/');if(role==='admin'){adminFilter='active';adminQuery=''}if(role==='admin')pinAvailable=(await api('/session')).pin_available;login()}catch(e){alert(e.message)}};
function setGallery(id){history.replaceState(null,'','/?gallery='+encodeURIComponent(id))}
function safeNavigate(fn){return (...args)=>Promise.resolve().then(()=>fn(...args)).catch(e=>alert(e.message))}
async function clientHome(){
 history.replaceState(null,'','/');
 const {galleries}=await api('/galleries');
 let projects=[],prepError=false;try{({projects}=await api('/preparation'))}catch{prepError=true}
 const prepCards=projects.map(p=>el('button',{type:'button',class:'gallery-card',onclick:safeNavigate(()=>clientPreparation(p.id))},el('div',{},pill(p.submitted?'Submitted':'Preparation ready'),el('h3',{},p.title),el('p',{class:'muted'},day(p.date))),el('span',{class:'card-action'},'Prepare for session',el('span',{'aria-hidden':'true'},'→'))));
 const cards=galleries.map(g=>el('button',{type:'button',class:'gallery-card',onclick:safeNavigate(()=>clientGallery(g.id))},
  el('div',{},pill(g.proof_state==='open'?'Proofing open':g.proof_state==='submitted'?'Selections submitted':g.available?'Available':state(g)),el('h3',{},g.title),el('p',{class:'muted'},g.available?'Available until '+day(g.expires_at):'Project details and delivery status')),
  el('span',{class:'card-action'},'Open project',el('span',{'aria-hidden':'true'},'→'))));
 clear(hero('CLIENT / PRIVATE GALLERIES','Your projects.','Everything for your session, in one private place.'),
  frame(prepCards.length?el('section',{class:'section'},el('div',{class:'toolbar'},el('h2',{},'Upcoming sessions')),el('div',{class:'gallery-grid'},prepCards)):prepError?notice('Session preparation is temporarily unavailable.'):null,el('div',{class:'toolbar'},el('h2',{},'Your galleries'),el('p',{class:'muted'},galleries.length+' '+(galleries.length===1?'project':'projects'))),
   cards.length?el('div',{class:'gallery-grid'},cards):empty('No galleries yet.','Your photographs and project information will appear here once your gallery has been created.')))
}
async function clientPreparation(id){
 history.replaceState(null,'','/?prepare='+encodeURIComponent(id));
 const {project:p,response}=await api('/preparation/'+id),g=p.guide,status=notice();
 const heading=hero('CLIENT / SESSION PREPARATION',g.title+' preparation',p.title+' · '+day(p.date),[button('All projects',safeNavigate(clientHome),'secondary')]);
 const guide=el('section',{class:'prep-guide'},el('p',{class:'kicker'},'01 / PREPARE'),el('h2',{},'Before your session'),el('ol',{class:'prep-list'},g.guide.map(t=>el('li',{},t))));
 const inputs={};
 const fields=g.fields.map(f=>{const input=el('textarea',{id:'prep-'+f.id,name:f.id,rows:3,maxlength:1000,required:f.required?'':null,placeholder:f.hint});inputs[f.id]=input;return el('div',{class:'prep-field'},el('label',{for:'prep-'+f.id},f.label+(f.required?' *':'')),input)});
 const submit=el('button',{type:'submit'},p.submitted?'Replace questionnaire':'Submit questionnaire');
 const form=el('form',{class:'prep-form',onsubmit:async e=>{
  e.preventDefault();if(p.submitted&&!confirm('Replace your previous questionnaire with these new answers?'))return;
  submit.disabled=true;status.textContent='Saving your answers…';status.classList.remove('error');
  try{await api('/preparation/'+id,'POST',{answers:Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]))});await clientPreparation(id)}catch(e){status.textContent=e.message;status.classList.add('error');submit.disabled=false}
 }},el('div',{class:'prep-fields'},fields),el('p',{class:'muted'},'Your answers are used for planning only. Final location, price, licensing and other terms are agreed separately. * Required.'),submit,status);
 const questionnaire=el('section',{class:'prep-questionnaire'},el('p',{class:'kicker'},'02 / QUESTIONNAIRE'),el('h2',{},'Tell us about your session.'),p.submitted?el('div',{},pill('Submitted'),el('p',{class:'muted'},'Received '+day(p.submitted)+'.'),el('details',{class:'disclosure'},el('summary',{},'View your submitted answers'),el('pre',{class:'prep-response'},response)),el('details',{class:'disclosure'},el('summary',{},'Replace answers'),form)):form);
 let discountPanel=null;try{discountPanel=await clientDiscountPanel(id)}catch{discountPanel=notice('Discount code entry is temporarily unavailable. Contact the studio if needed.')}
 clear(heading,frame(discountPanel,el('div',{class:'prep-layout'},guide,questionnaire),el('p',{class:'muted'},'Questions? ',link('Email the studio','mailto:inquiry@easternlightphoto.com','text-button'))))
}
async function clientProofGallery(id,head,details){
 const {proof,photos}=await api('/galleries/'+id+'/proof'),root='/api/galleries/'+id+'/proof',chosen=new Set(proof.selected),status=notice(),count=el('p',{class:'count','aria-live':'polite'}),list=el('div',{class:'photos'}),locked=proof.state==='submitted';
 const submit=button('Submit selections',async()=>{if(!confirm('Submit these '+chosen.size+' selections for editing? You cannot change them unless the studio reopens proofing.'))return;submit.disabled=true;try{await api('/galleries/'+id+'/proof/submit','POST',{ids:[...chosen],version:proof.version});await clientGallery(id)}catch(e){status.textContent=e.message;status.classList.add('error');submit.disabled=false}});
 const controls=[];
 function refresh(){count.textContent=chosen.size+' of '+proof.limit+' selections'+(locked?' submitted':'');submit.disabled=locked||!chosen.size;for(const {b,p} of controls){const sel=chosen.has(p.id);b.disabled=locked||(!sel&&chosen.size>=proof.limit);b.textContent=sel?'Selected':'Select';b.setAttribute('aria-pressed',String(sel));b.closest('.photo').classList.toggle('proof-selected',sel)}}
 for(const p of photos){const b=button('Select',()=>{if(chosen.has(p.id))chosen.delete(p.id);else if(chosen.size<proof.limit)chosen.add(p.id);refresh()},'secondary');controls.push({b,p});list.append(el('article',{class:'photo'},photoPreview(root+'/'+p.id,p.filename),el('div',{class:'photo-body'},el('p',{class:'photo-name'},p.filename),b)))}
 refresh();
 clear(head,frame(el('section',{class:'delivery-band'},el('div',{},pill(locked?'Selections submitted':'Proofing open'),el('h2',{},locked?'Thank you for your selections.':'Choose your favorites.'),el('p',{class:'muted'},locked?'The studio will review your selection and prepare your final edits.':'Choose up to '+proof.limit+' photographs for editing. These watermarked previews are not final downloads.')),el('div',{},count,locked?null:submit)),status,clientDetails(details,false),list))
}

const discountLabel=r=>r.kind==='percent'?(r.value/100)+'% off':money(r.value/100)+' off';
async function clientDiscountPanel(id){
 const {editable,redemption:r}=await api('/discounts/'+id);
 const status=notice(),input=el('input',{id:'discount-code',type:'text',maxlength:32,autocomplete:'off',placeholder:'Enter code',value:r?.code||''}),submit=el('button',{type:'submit'},r?'Retry code sync':'Redeem code');
 const form=el('form',{class:'discount-form',onsubmit:async e=>{e.preventDefault();submit.disabled=true;status.textContent='Checking code…';status.classList.remove('error');try{await api('/discounts/'+id,'POST',{code:input.value});await clientPreparation(id)}catch(e){status.textContent=e.message;status.classList.add('error');submit.disabled=false}}},el('label',{for:'discount-code'},'Discount code'),el('div',{class:'actions'},input,submit),status);
 if(r)return el('section',{class:'discount-panel'},el('p',{class:'kicker'},'YOUR OFFER'),el('h2',{},r.code),pill(r.state==='applied'?'Applied':r.synced?'Reserved':'Sync pending'),el('p',{},r.terms),r.state==='applied'?stats(stat('Agreed price',money(r.price)),stat('Discount',money(r.discount)),stat('Final project total',money(r.total))):el('p',{class:'muted'},'Your studio will confirm the discounted final price before the contract is sent. Your booking deposit is unchanged.'),editable&&r.state==='pending'&&!r.synced?form:null);
 if(!editable)return null;
 return el('details',{class:'disclosure discount-panel'},el('summary',{},'Have a discount code?'),el('div',{class:'disclosure-body'},el('p',{class:'muted'},'Redeem a code after booking and before contract approval. Discounts apply to your agreed project total, not your deposit. One code per project.'),form));
}
async function adminDiscounts(){
 history.replaceState(null,'','/?discounts=1');
 const {codes,redemptions,services,today}=await api('/discounts'),status=notice(),code=el('input',{id:'new-code',required:'',maxlength:32,placeholder:'WELCOME10',autocomplete:'off'}),kind=el('select',{id:'discount-type'},el('option',{value:'percent'},'Percentage'),el('option',{value:'fixed'},'Fixed dollar amount')),value=el('input',{id:'discount-value',type:'number',required:'',min:0.01,step:0.01,placeholder:'10'}),service=el('select',{id:'discount-service'},el('option',{value:''},'All services'),services.map(s=>el('option',{value:s},s))),expires=el('input',{id:'discount-expiry',type:'date',min:today}),max=el('input',{id:'discount-limit',type:'number',min:0,step:1,value:0});
 const submit=el('button',{type:'submit'},'Create discount code');
 const field=(name,id,control,hint='')=>el('div',{class:'prep-field'},el('label',{for:id},name),control,hint?el('p',{class:'muted'},hint):null);
 const form=el('form',{class:'prep-form',onsubmit:async e=>{e.preventDefault();submit.disabled=true;status.textContent='Saving…';status.classList.remove('error');try{await api('/discounts','POST',{code:code.value,kind:kind.value,value:Number(value.value),service:service.value,expires_on:expires.value,max_uses:Number(max.value)});await adminDiscounts()}catch(e){status.textContent=e.message;status.classList.add('error');submit.disabled=false}}},
  el('div',{class:'prep-fields'},field('Code','new-code',code,'3–32 letters, numbers or hyphens.'),field('Discount type','discount-type',kind),field('Value','discount-value',value,'Enter 10 for 10% or $10, depending on type.'),field('Eligible service','discount-service',service),field('Expiration (ET)','discount-expiry',expires,'Blank = no expiry; valid through the selected day.'),field('Maximum total redemptions','discount-limit',max,'0 = unlimited. One use per client per code.')),submit,status);
 const codeRows=codes.map(c=>{
  const label=!c.active?'Disabled':c.expires_on&&c.expires_on<today?'Expired':c.max_uses&&c.uses>=c.max_uses?'Limit reached':'Active';
  const copy=button('Copy',async()=>{try{await navigator.clipboard.writeText(c.code);copy.textContent='Copied'}catch{alert(c.code)}},'secondary');
  const disable=c.active?button('Disable',async()=>{if(!confirm('Disable '+c.code+' for future redemptions? Existing reserved discounts will be honored.'))return;try{await api('/discounts/codes/'+encodeURIComponent(c.code)+'/disable','POST',{});await adminDiscounts()}catch(e){alert(e.message)}},'danger'):null;
  return el('tr',{},el('td',{'data-label':'Code'},el('strong',{},c.code),el('p',{class:'muted'},discountLabel(c))),el('td',{'data-label':'Service'},c.service||'All'),el('td',{'data-label':'Uses'},c.uses+' / '+(c.max_uses||'Unlimited')),el('td',{'data-label':'Expires'},c.expires_on||'Never'),el('td',{'data-label':'Status'},pill(label)),el('td',{'data-label':'Actions'},el('div',{class:'actions'},copy,disable)))
 });
 const table=el('table',{class:'table'},el('thead',{},el('tr',{},['Code','Service','Uses','Expires','Status','Actions'].map(x=>el('th',{scope:'col'},x)))),el('tbody',{},codeRows));
 const claims=redemptions.map(r=>{
  const gross=el('input',{type:'number',min:0.01,step:0.01,placeholder:'Agreed price before discount',value:r.gross_cents==null?'':(r.gross_cents/100).toFixed(2),id:'gross-'+r.id,disabled:r.state==='applying'?'':null}),preview=notice(),local=notice();
  const recalc=()=>{const n=Number(gross.value),d=r.kind==='percent'?Math.round(n*100*r.value/10000)/100:r.value/100;preview.textContent=n>0&&n-d>0?'Discount '+money(d)+' · Net total '+money(n-d):'Enter the agreed total (including any applicable charges) before the discount.'};gross.addEventListener('input',recalc);recalc();
  const apply=button(r.state==='applying'?'Retry application':r.state==='applied'?'Recalculate before approval':'Apply discount',async()=>{const n=Number(gross.value);if(r.state!=='applying'&&(!Number.isFinite(n)||n<=0)){local.textContent='Enter the project price before discount.';return}if(!confirm('Update the final project price in Notion using '+r.code+'? Existing deposits remain credited. Review the contract terms afterward.'))return;apply.disabled=true;local.textContent='Saving…';try{await api('/discounts/redemptions/'+r.id+'/apply','POST',{gross:n});await adminDiscounts()}catch(e){local.textContent=e.message;local.classList.add('error');apply.disabled=false}},'secondary');
  const decline=r.state==='pending'||r.state==='voiding'?button(r.state==='voiding'?'Retry decline':'Decline request',async()=>{if(!confirm('Decline this pending discount request? The reserved use will be released.'))return;try{await api('/discounts/redemptions/'+r.id+'/void','POST',{});await adminDiscounts()}catch(e){local.textContent=e.message;local.classList.add('error')}},'danger'):null;
  return el('article',{class:'discount-claim'},el('div',{class:'toolbar'},el('div',{},el('h3',{},r.project_title),el('p',{class:'muted'},r.client_name+' · '+r.client_email)),pill(r.state==='applied'?'Applied':r.state==='applying'?'Applying':r.state==='voiding'?'Declining':'Reserved')),el('p',{},r.code+' · '+discountLabel(r)),r.state==='applied'?stats(stat('Before discount',money(r.gross_cents/100)),stat('Discount',money(r.discount_cents/100)),stat('Agreed total',money(r.net_cents/100))):null,el('label',{for:'gross-'+r.id},'Agreed project price before discount'),gross,preview,el('div',{class:'actions'},r.state!=='voiding'?apply:null,decline,link('Open project in Notion','https://app.notion.com/p/'+r.project_id.replaceAll('-',''),'button secondary')),local)
 });
 clear(hero('STUDIO / DISCOUNTS','Discount codes.','Build offers, reserve codes for verified bookings, then approve the discounted project total.',[button('Gallery management',safeNavigate(adminHome),'secondary')]),frame(stats(stat('Codes',codes.length),stat('Reserved',redemptions.filter(r=>r.state==='pending'||r.state==='applying').length),stat('Applied',redemptions.filter(r=>r.state==='applied').length)),el('details',{class:'disclosure',open:codes.length?null:''},el('summary',{},'Create a discount code'),el('div',{class:'disclosure-body'},form)),el('section',{},el('h2',{},'Your codes'),codes.length?table:empty('No discount codes yet.','Create an offer above. No discounts are active until you create one.')),el('section',{},el('h2',{},'Project redemptions'),el('p',{class:'muted'},'Use the actual agreed project price before discount, not a starting quote. Recalculate only before contract approval. The contract and balance invoice use the net total.'),claims.length?el('div',{class:'discount-claims'},claims):empty('No redemptions yet.','Client requests appear here once a code is reserved.'))))
}

function showPhoto(url,name){
 const d=el('dialog',{'aria-label':'Photograph preview'},el('div',{class:'lightbox-toolbar'},el('span',{},name),button('Close',()=>d.close(),'quiet')),el('img',{src:url,alt:name}));
 d.addEventListener('close',()=>d.remove());d.addEventListener('click',e=>{if(e.target===d)d.close()});document.body.append(d);d.showModal()
}
function photoPreview(url,name){
 return el('button',{type:'button',class:'photo-preview','aria-label':'View '+name,onclick:()=>showPhoto(url,name)},el('img',{src:url,alt:name,loading:'lazy',decoding:'async'}))
}
function clientDetails(details,expanded){
 if(!details)return null;
 const balance=typeof details.total==='number'&&typeof details.received==='number'?money(Math.max(0,details.total-details.received)):'Not finalized';
 const links=[];if(details.invoice)links.push(link('View Stripe invoice',details.invoice,'button secondary'));if(details.agreement)links.push(link('View signed agreement',details.agreement,'button secondary'));
 return el('details',{class:'disclosure project-details',open:expanded?'':null},
  el('summary',{},'Session & payment details'),
  el('div',{class:'disclosure-body'},el('p',{class:'muted'},'Session date: '+day(details.date)+' · Contract: '+(details.contract||'Pending')),
   stats(stat('Final price',money(details.total)),stat('Total received',money(details.received)),stat('Balance due',balance)),
   links.length?el('div',{class:'actions'},links):null))
}
function downloadControls(root,photos){
 const count=photos.length,parts=Math.ceil(count/40);if(!parts)return null;
 if(count===1)return el('div',{class:'downloads'},link('Download full resolution',root+'/photos/'+photos[0].id+'/original','button'));
 if(parts===1)return el('div',{class:'downloads'},link('Download all photographs',root+'/download/original/1','button'));
 return el('div',{class:'downloads'},el('details',{class:'download-group'},el('summary',{class:'button'},'Download all photographs'),el('p',{class:'muted'},'Full-resolution photographs are split into '+parts+' ZIP files. Download each part.'),el('div',{class:'actions'},Array.from({length:parts},(_,i)=>link('Download part '+(i+1),root+'/download/original/'+(i+1),'button')))));
}
async function clientGallery(id){
 setGallery(id);current=id;
 const {gallery:g,details,photos,receipt_acknowledged}=await api('/galleries/'+id);
 const head=hero(g.test?'TEST / PRIVATE GALLERY':'CLIENT / PRIVATE GALLERY',g.title,'Welcome, '+g.client_name+'.',[button('All projects',safeNavigate(clientHome),'secondary')]);
 if(['open','submitted'].includes(g.proof_state)&&!g.available){await clientProofGallery(id,head,details);return}
 if(!g.available){
  const expired=g.expires_at&&g.expires_at<=Date.now();
  clear(head,frame(el('section',{class:'delivery-band'},el('div',{},pill(state(g)),el('h2',{},expired?'Gallery access has expired.':'Your gallery is not available yet.'),
   el('p',{class:'muted'},expired?'Contact us if you need another copy.':'Your photographs will appear here when your gallery is ready and final payment has been verified.')),link('Contact us','mailto:inquiry@easternlightphoto.com','button secondary')),
   clientDetails(details,true)));
  return
 }
 const root='/api/galleries/'+g.id,list=el('div',{class:'photos'}),visible=el('p',{class:'count','aria-live':'polite'}),noFavorites=empty('No favorites selected.','Select Favorite below the photographs you want to save to this list.');
 let favoritesOnly=false;
 const entries=[];
 const filter=button('Show favorites',()=>{favoritesOnly=!favoritesOnly;refresh()},'secondary');
 function refresh(){
  const chosen=entries.filter(e=>e.selected).length;
  filter.textContent=favoritesOnly?'Show all photographs':'Show favorites ('+chosen+')';
  filter.setAttribute('aria-pressed',String(favoritesOnly));
  entries.forEach(e=>e.tile.classList.toggle('hidden',favoritesOnly&&!e.selected));
  noFavorites.classList.toggle('hidden',!favoritesOnly||chosen>0);
  visible.textContent=(favoritesOnly?chosen:photos.length)+' '+((favoritesOnly?chosen:photos.length)===1?'photograph':'photographs');
 }
 for(const p of photos){
  const web=root+'/photos/'+p.id+'/web',orig=root+'/photos/'+p.id+'/original',entry={selected:!!p.favorite,tile:null};
  const fav=button(entry.selected?'Selected':'Favorite',async()=>{
   fav.disabled=true;try{await api('/galleries/'+g.id+'/photos/'+p.id+'/favorite','POST',{favorite:!entry.selected});entry.selected=!entry.selected;fav.textContent=entry.selected?'Selected':'Favorite';fav.setAttribute('aria-pressed',String(entry.selected));refresh()}catch(e){alert(e.message)}finally{fav.disabled=false}
  },'text-button');
  fav.setAttribute('aria-pressed',String(entry.selected));
  entry.tile=el('article',{class:'photo'},photoPreview(web,p.filename),el('div',{class:'photo-body'},el('p',{class:'photo-name'},p.filename),el('div',{class:'actions'},photos.length>1?link('Download',orig,'button photo-download'):null,fav)));
  entries.push(entry);list.append(entry.tile)
 }
 const gallery=el('section',{},el('div',{class:'toolbar gallery-head'},el('div',{},el('h2',{},'Your photographs'),visible),photos.length?filter:null),photos.length?list:empty('No photographs yet.','This gallery does not contain any images.'),noFavorites);
 refresh();
 clear(head,frame(el('section',{class:'delivery-band'},el('div',{},pill('Available'),el('p',{},'Access through '+day(g.expires_at)),el('p',{class:'muted'},'Download your full-resolution photographs and keep a personal backup.')),downloadControls(root,photos)),
  clientDetails(details,false),el('section',{class:'control-section'},el('h2',{},'Confirm receipt'),el('p',{class:'muted'},receipt_acknowledged?'Receipt acknowledged on '+day(receipt_acknowledged)+'.':'After receiving your photographs, you may confirm receipt. This is optional and does not change your access or payment status. Download activity is recorded for delivery and security verification.'),receipt_acknowledged?null:button('I confirm I received my photographs',async()=>{if(!confirm('Confirm that you have received your photographs?'))return;try{await api('/galleries/'+id+'/receipt','POST',{confirm:true});await clientGallery(id)}catch(e){alert(e.message)}},'secondary')),gallery))
}
const bytes=n=>{n=Number(n)||0;return n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':n>=1e3?(n/1e3).toFixed(1)+' KB':n+' B'};
const adminStatus=g=>g.deleting_at?'Deletion pending':g.archived_at?'Archived':g.test_retired?'Retired test':g.state==='revoked'?'Revoked':g.state==='draft'?'Draft':g.expires_at&&g.expires_at<=Date.now()?'Expired':g.access_override==='hold'?'Access on hold':g.state==='ready'?'Awaiting payment':g.available?(g.notified_at?'Delivered':'Released'):'Access on hold';
const filters=[['active','Active galleries'],['all','All galleries'],['Draft','Draft'],['Awaiting payment','Awaiting payment'],['Delivered','Delivered'],['Released','Released'],['Expired','Expired'],['Archived','Archived'],['Retired test','Retired test'],['Revoked','Revoked'],['Access on hold','Access on hold'],['Deletion pending','Deletion pending']];
let adminFilter='active',adminQuery='';
const studioSignatures=${JSON.stringify(signatureMap)};
const studioAccounts=['kevin','inquiry','help','scheduling'].map(x=>x+'@easternlightphoto.com');
const studioFolders=[['inbox','Inbox','▣'],['unread','Unread','●'],['starred','Starred','☆'],['sent','Sent','↗'],['drafts','Drafts','▤'],['all','All mail','≡'],['archive','Archive','↓'],['spam','Spam','!'],['trash','Trash','×']];
let mailView={account:'all',folder:'inbox',q:'',offset:0,after:null},mailGeneration=0,mailData=null,mailSelected=new Map(),mailDetail=null;
const mailAddress=a=>a==='all'?'All accounts':a.split('@')[0];
const mailPath=m=>'/email/workspace/message/'+m.direction+'/'+m.id+'?account='+encodeURIComponent(m.account);
const mailActionPath=(m,action)=>'/email/workspace/message/'+m.direction+'/'+m.id+'/'+action+'?account='+encodeURIComponent(m.account);
const mailStamp=v=>{try{const d=new Date(v);return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'}).format(d)}catch{return ''}};
const mailPerson=m=>m.direction==='out'||m.direction==='draft'?(m.to||[]).join(', ')||'No recipient':m.from||'Unknown sender';
const mailKey=m=>m.direction+'|'+m.id+'|'+m.account;
const mailBtn=(label,fn,kind='mail-tool')=>button(label,safeNavigate(fn),kind);
function mailSwitch(patch){mailView={...mailView,...patch,offset:0,after:null};mailSelected.clear();mailDetail=null;return adminInbox()}
function mailSidebar(counts={}){
 return el('aside',{class:'mail-sidebar'},
  el('div',{class:'mail-section-label'},'WORKSPACE'),
  mailBtn('+  Compose',()=>mailCompose(), 'mail-compose-button'),
  el('div',{class:'mail-section-label'},'ACCOUNTS'),
  ...['all',...studioAccounts].map(a=>el('button',{type:'button',class:'mail-account '+(mailView.account===a?'active':''),onclick:safeNavigate(()=>mailSwitch({account:a})), 'aria-current':mailView.account===a?'page':null},el('span',{class:'mail-avatar mail-brand-avatar','aria-label':'Eastern Light'},'EL'),el('span',{class:'mail-account-name'},mailAddress(a),a==='all'?null:el('small',{},'@easternlightphoto.com')),el('span',{class:'mail-count'},a==='all'?Object.values(counts).reduce((n,v)=>n+v,0)||'':counts[a]||''))),
  el('div',{class:'mail-section-label'},'MAILBOX'),
  ...studioFolders.map(([id,name,icon])=>el('button',{type:'button',class:'mail-folder '+(mailView.folder===id?'active':''),onclick:safeNavigate(()=>mailSwitch({folder:id})), 'aria-current':mailView.folder===id?'page':null},el('span',{class:'mail-folder-icon','aria-hidden':'true'},icon),name)),
  el('div',{class:'mail-sidebar-foot'},el('span',{},'PRIVATE STUDIO MAIL'),link('Resend dashboard','https://resend.com/inboxes','mail-provider-link'),mailBtn('← Gallery management',adminHome,'mail-back'))
 );
}
function mailShell(content,counts={}){
 const search=el('input',{type:'search','aria-label':'Search mail',placeholder:'Search sender, recipient, subject or label',value:mailView.q});
 const form=el('form',{class:'mail-search',onsubmit:e=>{e.preventDefault();mailSwitch({q:search.value.trim()})}},el('span',{'aria-hidden':'true'},'⌕'),search,button('Search',()=>mailSwitch({q:search.value.trim()}),'mail-search-btn'));
 clear(el('section',{class:'mail-workspace'},el('header',{class:'mail-header'},el('div',{},el('p',{class:'kicker'},'EASTERN LIGHT / CORRESPONDENCE'),el('h1',{},'Studio mail.')),form,el('div',{class:'mail-header-status'},el('span',{class:'mail-status-dot'}),'Private mailbox')),
 el('div',{class:'mail-grid'},mailSidebar(counts),el('section',{class:'mail-main'},content))));
}
function mailToolbar(){
 const n=mailSelected.size;
 return el('div',{class:'mail-toolbar'},
 el('div',{class:'mail-toolbar-group'},mailBtn('↻ Refresh',()=>{mailView={...mailView,offset:0,after:null};return adminInbox()}),n?el('span',{class:'mail-selected'},n+' selected'):null,
 ...(!n?[]:[mailBtn('Archive',()=>mailBulk({folder:'archive'})),mailBtn('Trash',()=>mailBulk({folder:'trash'})),mailBtn('Mark read',()=>mailBulk({seen:true})),mailBtn('Mark unread',()=>mailBulk({seen:false})),mailBtn('Spam',()=>mailBulk({folder:'spam'})),mailView.folder==='trash'||mailView.folder==='spam'||mailView.folder==='archive'?mailBtn('Restore',()=>mailBulk({folder:'inbox'})):null])),
 el('span',{class:'mail-toolbar-meta'},mailView.q?'Search: '+mailView.q:mailAddress(mailView.account)));
}
async function mailBulk(patch){
 const selected=Array.from(mailSelected.values());if(!selected.length)return;
 if(patch.folder==='trash'&&!confirm('Move '+selected.length+' message(s) to Trash? They can be restored.'))return;
 for(const m of selected)await api(mailActionPath(m,'state'),'POST',patch);
 mailSelected.clear();await adminInbox();
}
async function mailUpdate(m,patch){await api(mailActionPath(m,'state'),'POST',patch);Object.assign(m,patch);return adminInbox()}
function mailRows(data){
 const title=studioFolders.find(x=>x[0]===mailView.folder)?.[1]||'Inbox';
 const toolbar=el('div',{}),rows=el('div',{class:'mail-list'});
 function refreshToolbar(){toolbar.replaceChildren(mailToolbar())}
 refreshToolbar();
 const head=el('div',{class:'mail-list-heading'},el('div',{},el('p',{class:'kicker'},mailAddress(mailView.account)),el('h2',{},title)),el('span',{class:'mail-list-count'},data.messages.length+' messages'));
 const isDraft=mailView.folder==='drafts';
 if(!isDraft&&data.messages.length){
  const toggle=el('input',{type:'checkbox','aria-label':'Select all messages',onchange:e=>{mailSelected.clear();if(e.target.checked)for(const m of data.messages)mailSelected.set(mailKey(m),m);draw();refreshToolbar()}});
  rows.append(el('div',{class:'mail-list-labels'},toggle,el('span',{},'Sender / recipient'),el('span',{},'Subject'),el('span',{},'Date')));
 }
 const body=el('div',{});rows.append(body);
 function draw(){body.replaceChildren(...data.messages.map(m=>{
  const checked=mailSelected.has(mailKey(m));
  const check=isDraft?null:el('input',{type:'checkbox','aria-label':'Select '+m.subject,...(checked?{checked:''}:{}),onchange:e=>{if(e.target.checked)mailSelected.set(mailKey(m),m);else mailSelected.delete(mailKey(m));refreshToolbar()}});
  const star=isDraft?null:el('button',{type:'button',class:'mail-star '+(m.starred?'starred':''),'aria-label':m.starred?'Unstar message':'Star message',onclick:safeNavigate(async()=>{await api(mailActionPath(m,'state'),'POST',{starred:!m.starred});m.starred=!m.starred;draw()})},m.starred?'★':'☆');
  const open=()=>isDraft?mailCompose(m.id):mailOpen(m);
  return el('div',{class:'mail-row '+(!m.seen&&!isDraft?'unread':'')},el('div',{class:'mail-row-tools'},check,star),el('button',{type:'button',class:'mail-row-content',onclick:safeNavigate(open),'aria-label':'Open '+m.subject+(!m.seen&&!isDraft?' (Unread)':'')},el('span',{class:'mail-row-person'},mailPerson(m),el('small',{},mailAddress(m.account)+(m.direction==='out'?' · Sent':''))),el('span',{class:'mail-row-subject'},el('span',{},m.subject),...(m.labels||[]).map(l=>el('small',{class:'mail-label'},l)),m.last_event?el('small',{class:'mail-state'},m.last_event):null,m.state==='sending'?el('small',{class:'mail-state'},'Send pending review'):null),el('span',{class:'mail-row-date'},mailStamp(m.created_at))));
 }))}
 draw();return el('div',{class:'mail-pane'},head,toolbar,data.messages.length?rows:el('div',{class:'mail-empty'},el('span',{},'✉'),el('h3',{},mailView.q?'No matching messages.':'Nothing here yet.'),el('p',{},mailView.q?'Try a different search or load older messages.':'Messages will appear here as your mailbox is updated.')),el('div',{class:'mail-pagination'},mailView.offset?mailBtn('Previous page',()=>{mailView.offset=Math.max(0,mailView.offset-100);return adminInbox()}):null,data.more?mailBtn('Next page',()=>{mailView.offset+=100;return adminInbox()}):null,data.next?mailBtn('Load older messages',()=>{mailView.after=data.next;mailView.offset=0;return adminInbox()}):null,mailView.after?mailBtn('Refresh latest',()=>{mailView.after=null;mailView.offset=0;return adminInbox()}):null,el('small',{},'Search covers synced message metadata.')));
}
async function adminInbox(){
 const generation=++mailGeneration,params=new URLSearchParams({account:mailView.account,folder:mailView.folder,q:mailView.q,offset:String(mailView.offset),...(mailView.after?{after:mailView.after}:{})});
 mailDetail=null;
 mailShell(el('div',{class:'mail-empty'},el('h3',{},'Loading mail…')),mailData?.counts);
 try{const data=await api('/email/workspace?'+params);if(generation!==mailGeneration)return;mailData=data;mailShell(mailRows(data),data.counts)}catch(e){if(generation!==mailGeneration)return;mailShell(el('div',{class:'mail-empty'},el('h3',{},'Inbox unavailable.'),notice(e.message,true),mailBtn('Retry',()=>adminInbox()),link('Open Resend inboxes','https://resend.com/inboxes','button secondary')),mailData?.counts)}
}
async function mailOpen(m){
 const g=++mailGeneration;mailShell(el('div',{class:'mail-empty'},el('h3',{},'Opening message…')),mailData?.counts);
 try{
  const detail=await api(mailPath(m));if(g!==mailGeneration)return;mailDetail=detail;m.seen=true;
  const action=(label,patch)=>mailBtn(label,()=>mailUpdate(m,patch)),label=el('input',{placeholder:'Add label','aria-label':'Add label',maxlength:40}),status=notice();
  const attachments=(detail.attachments||[]).map(x=>el('button',{type:'button',class:'mail-attachment',onclick:safeNavigate(async()=>{const f=await api(mailActionPath(m,'attachment/'+x.id));const anchor=el('a',{href:f.url,rel:'noreferrer',target:'_blank'});document.body.append(anchor);anchor.click();anchor.remove()})},'↓ '+x.filename));
  mailShell(el('article',{class:'mail-pane mail-reading'},el('div',{class:'mail-toolbar'},mailBtn('← Back to mail',()=>adminInbox()),action(m.starred?'Unstar':'Star',{starred:!m.starred}),action('Mark unread',{seen:false}),action('Archive',{folder:'archive'}),action('Trash',{folder:'trash'}),action('Spam',{folder:'spam'}),m.folder!=='inbox'?action('Restore',{folder:'inbox'}):null),
   el('div',{class:'mail-reading-content'},el('p',{class:'kicker'},mailAddress(m.account)),el('h2',{},detail.subject),el('div',{class:'mail-sender'},el('span',{class:'mail-avatar'},(detail.from||'?')[0].toUpperCase()),el('div',{},el('strong',{},detail.from),el('p',{},'To: '+(detail.to||[]).join(', ')),detail.cc?.length?el('p',{},'Cc: '+detail.cc.join(', ')):null),el('span',{class:'mail-reading-date'},mailStamp(detail.created_at))),
   el('div',{class:'mail-label-row'},...(m.labels||[]).map(l=>el('button',{type:'button',class:'mail-label',onclick:safeNavigate(async()=>{await api(mailActionPath(m,'state'),'POST',{labels:m.labels.filter(x=>x!==l)});m.labels=m.labels.filter(x=>x!==l);await mailOpen(m)})},l+' ×')),label,mailBtn('Add label',async()=>{if(label.value.trim()){m.labels=[...new Set([...(m.labels||[]),label.value.trim()])];await api(mailActionPath(m,'state'),'POST',{labels:m.labels});await mailOpen(m)}})),
   detail.related?.length?el('section',{class:'mail-attachments'},el('h3',{},'Conversation'),...detail.related.map(x=>mailBtn(mailStamp(x.created_at)+' · '+x.subject,()=>mailOpen(x)))):null,el('pre',{class:'mail-message-body'},detail.text||'This message has no plain-text body. View its HTML in Resend.'),attachments.length?el('section',{class:'mail-attachments'},el('h3',{},'Attachments'),attachments):null,
   el('div',{class:'mail-reply-actions'},m.direction==='in'?mailBtn('↩ Reply',()=>mailCompose(null,{mode:'reply',message:detail}), 'mail-primary'):null,m.direction==='in'&&(detail.to?.length||0)+(detail.cc?.length||0)>1?mailBtn('Reply all',()=>mailCompose(null,{mode:'all',message:detail})):null,mailBtn('Forward',()=>mailCompose(null,{mode:'forward',message:detail}))),status)),mailData?.counts)
 }catch(e){if(g===mailGeneration)mailShell(el('div',{class:'mail-empty'},notice(e.message,true),mailBtn('Back to mail',()=>adminInbox())),mailData?.counts)}
}
async function mailCompose(id=null,context=null){
 ++mailGeneration;let d={id:crypto.randomUUID(),account:studioAccounts.includes(mailView.account)?mailView.account:studioAccounts[0],to:[],cc:[],bcc:[],subject:'',text:'',attachments:[]};
 if(id){try{d=await api('/email/workspace/draft/'+id)}catch(e){mailShell(el('div',{class:'mail-empty'},notice(e.message,true),mailBtn('Back to mail',()=>adminInbox())),mailData?.counts);return}}
 if(context){
  const m=context.message,forward=context.mode==='forward',recipient=(m.reply_to?.[0]||m.from||'').match(/<([^>]+)>$/)?.[1]||m.reply_to?.[0]||m.from;
  d.account=m.account;d.to=forward?[]:[recipient];d.cc=context.mode==='all'?[...new Set([...(m.to||[]),...(m.cc||[])].filter(x=>!studioAccounts.includes(x)&&x!==recipient))]:[];
  d.subject=forward?'Fwd: '+m.subject:/^re:/i.test(m.subject)?m.subject:'Re: '+m.subject;
  d.text=forward?'\n\n---------- Forwarded message ----------\nFrom: '+m.from+'\nSubject: '+m.subject+'\n\n'+m.text:'\n\nOn '+mailStamp(m.created_at)+', '+m.from+' wrote:\n'+(m.text||'').split('\n').map(x=>'> '+x).join('\n');
  if(!forward)d.reply={id:m.id,direction:m.direction};
 }
 let files=[],sending=false;const status=notice(),from=el('select',{'aria-label':'From',...(d.reply?{disabled:''}:{})},studioAccounts.map(a=>el('option',{value:a,...(a===d.account?{selected:''}:{})},a))),to=el('input',{value:(d.to||[]).join(', '),'aria-label':'To',placeholder:'recipient@example.com'}),cc=el('input',{value:(d.cc||[]).join(', '),'aria-label':'Cc'}),bcc=el('input',{value:(d.bcc||[]).join(', '),'aria-label':'Bcc'}),subject=el('input',{value:d.subject,'aria-label':'Subject',placeholder:'Subject'}),body=el('textarea',{class:'mail-compose-body','aria-label':'Message',rows:15,placeholder:'Write your message…'},d.text),fileList=el('div',{class:'mail-attachments'});
 const fileInput=el('input',{type:'file',multiple:'','aria-label':'Attach files',onchange:async e=>{const selected=Array.from(e.target.files||[]);if(files.reduce((n,x)=>n+x.size,0)+selected.reduce((n,x)=>n+x.size,0)>4*1024*1024||files.length+selected.length>10){status.textContent='Attachments total must be 4 MB or less.';return}for(const file of selected){const bytes=new Uint8Array(await file.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));files.push({filename:file.name,size:file.size,content:btoa(raw)})}drawFiles();fileInput.value=''}});
 function drawFiles(){fileList.replaceChildren(...files.map((f,i)=>el('span',{class:'mail-label'},f.filename,button('×',()=>{files.splice(i,1);drawFiles()},'mail-remove'))))}
 const split=v=>v.split(/[,;]/).map(x=>x.trim()).filter(Boolean);
 const signaturePreview=el('pre',{class:'mail-signature-preview','aria-label':'Automatic account signature'},studioSignatures[from.value||d.account]);
 from.addEventListener('change',()=>{signaturePreview.textContent=studioSignatures[from.value]});
 const getPayload=()=>({account:from.value||d.account,to:split(to.value),cc:split(cc.value),bcc:split(bcc.value),subject:subject.value,text:body.value,attachments:files.map(({filename,content})=>({filename,content})),...(d.reply?{reply:d.reply}:{})});
 const save=async()=>{await api('/email/workspace/draft/'+d.id,'POST',getPayload());status.textContent='Draft saved'+(files.length?' (attachments must be reattached when reopened).':'.')};
 const send=button('Send message',async()=>{if(sending)return;const p=getPayload();if(!p.to.length||!p.subject.trim()||!p.text.trim()&&!p.attachments.length){status.textContent='Enter a recipient, subject and message.';return}if(!confirm('Send from '+p.account+' to '+p.to.join(', ')+'?'))return;sending=true;send.disabled=true;status.textContent='Sending…';try{await api('/email/workspace/draft/'+d.id+'/send','POST',p);mailView={...mailView,account:p.account,folder:'sent',offset:0,after:null,q:''};await adminInbox()}catch(e){status.textContent=e.message;send.disabled=false;sending=false}},'mail-primary');
 const field=(name,node)=>el('label',{class:'mail-compose-field'},el('span',{},name),node);
 mailShell(el('section',{class:'mail-pane mail-compose'},el('div',{class:'mail-list-heading'},el('div',{},el('p',{class:'kicker'},'CORRESPONDENCE'),el('h2',{},id?'Edit draft.':'New message.')),mailBtn('Save & close',async()=>{await save();await adminInbox()})),el('div',{class:'mail-compose-fields'},field('From',from),field('To',to),field('Cc',cc),field('Bcc',bcc),field('Subject',subject),body,el('div',{class:'mail-signature-block'},el('span',{class:'mail-avatar mail-brand-avatar'},'EL'),el('div',{},el('p',{class:'kicker'},'AUTOMATIC SIGNATURE'),signaturePreview)),el('label',{class:'mail-file-label'},'Attach files (up to 4 MB)',fileInput),fileList,el('div',{class:'mail-compose-actions'},send,mailBtn('Save draft',save),mailBtn('Discard',async()=>{if(confirm('Discard this draft?')){await api('/email/workspace/draft/'+d.id,'DELETE');await adminInbox()}}),status))),mailData?.counts);
}
async function adminHome(){
 history.replaceState(null,'','/');
 const {galleries,storage,test_enabled,delivery_status}=await api('/galleries');
 const status=notice(),projectSelect=el('select',{id:'project'},el('option',{value:''},'Select a confirmed Notion project'));
 const load=button('Load Notion projects',async()=>{
  load.disabled=true;status.textContent='Loading projects…';
  try{const {projects}=await api('/projects');projectSelect.replaceChildren(el('option',{value:''},'Select a confirmed Notion project'),...projects.map(p=>el('option',{value:p.id},p.title+' — '+p.client_name)));status.textContent=projects.length?'':'No confirmed projects found.'}
  catch(e){status.textContent=e.message}finally{load.disabled=false}
 },'secondary');
 const create=button('Create gallery',async()=>{
  if(!projectSelect.value){status.textContent='Select a project first.';return}
  create.disabled=true;try{const r=await api('/galleries','POST',{project_id:projectSelect.value});await adminGallery(r.id)}catch(e){status.textContent=e.message;create.disabled=false}
 });
 const test=button('Create isolated test gallery',async()=>{
  test.disabled=true;try{const r=await api('/galleries','POST',{test:true});await adminGallery(r.id)}catch(e){status.textContent=e.message;test.disabled=false}
 },'secondary');
 const newGallery=el('details',{class:'disclosure create-panel'},el('summary',{},'Create a new gallery'),el('div',{class:'disclosure-body'},
  el('p',{class:'muted'},'Select a confirmed project from Notion, then upload final images.'),
  el('div',{class:'form-grid'},el('div',{},el('label',{for:'project'},'Notion project'),projectSelect),load),
  el('div',{class:'actions'},create,test_enabled?test:null),status));
 const filter=el('select',{id:'gallery-filter','aria-label':'Filter galleries'},filters.map(([value,label])=>el('option',{value},label))),search=el('input',{id:'gallery-search',type:'search',placeholder:'Search projects or clients',autocomplete:'off'}),tbody=el('tbody'),count=el('p',{class:'count','aria-live':'polite'});
 filter.value=adminFilter;search.value=adminQuery;
 const render=()=>{
  adminFilter=filter.value||'active';adminQuery=search.value||'';const q=adminQuery.toLowerCase().trim();
  const shown=galleries.filter(g=>(adminFilter==='all'||(adminFilter==='active'?!g.archived_at&&!g.deleting_at&&!g.test_retired:adminStatus(g)===adminFilter))&&(!q||[g.title,g.client_name,g.client_email].some(v=>String(v||'').toLowerCase().includes(q))));
  count.textContent=shown.length+' of '+galleries.length+' galleries';
  const rows=shown.map(g=>{
   const open=safeNavigate(()=>adminGallery(g.id)),title=button(g.title,open,'project-title'),arrow=button('→',open,'table-open');arrow.setAttribute('aria-label','Open '+g.title);
   return el('tr',{},el('td',{'data-label':'Project'},title,el('p',{class:'project-sub'},g.client_name+(g.test_retired?' · Retired test':g.test?' · Isolated test':''))),
     el('td',{'data-label':'Status'},pill(adminStatus(g))),el('td',{'data-label':'Photos'},g.photo_count),el('td',{'data-label':'Storage'},bytes(g.storage_bytes)),el('td',{'data-label':'Expires'},day(g.expires_at)),el('td',{'data-label':'Open'},arrow))
  });
  tbody.replaceChildren(...(rows.length?rows:[el('tr',{},el('td',{colspan:6},empty(galleries.length?'No matching galleries.':'No galleries yet.',galleries.length?'Try a different filter or search.':'Create a gallery using a confirmed Notion project.')))]))
 };
 filter.addEventListener('change',render);search.addEventListener('input',render);render();
 const totals=storage||{bytes:galleries.reduce((n,g)=>n+(g.storage_bytes||0),0),photos:galleries.reduce((n,g)=>n+(g.photo_count||0),0),archived:galleries.filter(g=>g.archived_at).length};
 const newButton=button('New gallery',()=>{newGallery.open=true;newGallery.scrollIntoView({block:'start'});load.focus()},'inverse');
 clear(hero('STUDIO / GALLERIES','Gallery management.','Your client projects, photography delivery and private storage.',[button('Email',safeNavigate(()=>adminInbox()),'secondary'),button('Delivery evidence',safeNavigate(adminAuditIndex),'secondary'),button('Discount codes',safeNavigate(adminDiscounts),'secondary'),button('PIN settings',safeNavigate(pinSetup),'secondary'),newButton]),
  frame(stats(stat('Galleries',galleries.length),stat('Stored photos',totals.photos),stat('Gallery storage',bytes(totals.bytes)),stat('Archived',totals.archived)),
   el('p',{class:'storage-note'},'Tracked portal storage includes originals, web-size copies, archives and tests; not the account-wide R2 bill.'),
   delivery_status&&delivery_status!=='configured'?notice(delivery_status==='paused'?'Live delivery is paused. Check the production delivery setting.':'Live delivery requires a Notion token and restricted live Stripe read key. No unpaid gallery will be released.',true):null,
   newGallery,
   el('section',{},el('div',{class:'toolbar'},el('h2',{},'Galleries'),el('div',{class:'filter-controls'},el('div',{class:'search-field'},el('label',{for:'gallery-search'},'Search'),search),el('div',{},el('label',{for:'gallery-filter'},'Status'),filter))),count,
    el('table',{class:'table'},el('thead',{},el('tr',{},['Project / client','Status','Photos','Storage','Expires','Open'].map(x=>el('th',{scope:'col'},x)))),tbody))))
}
const CRC_TABLE=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
async function crc(blob){const reader=blob.stream().getReader();let c=0xffffffff;for(;;){const {done,value}=await reader.read();if(done)break;for(const v of value)c=CRC_TABLE[(c^v)&255]^(c>>>8)}return(c^0xffffffff)>>>0}
async function resize(file){const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Unable to create web-size image')),'image/jpeg',0.86))}finally{bitmap.close()}}
async function proofResize(file){
 const bitmap=await createImageBitmap(file);try{
  const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const fs=Math.max(13,Math.round(Math.max(canvas.width,canvas.height)/33));ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(-Math.PI/6);ctx.font='600 '+fs+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';const label='EASTERN LIGHT PHOTOGRAPHY / PROOF',w=ctx.measureText(label).width,span=Math.hypot(canvas.width,canvas.height);
  for(let y=-span;y<span;y+=fs*4)for(let x=-span;x<span;x+=w+fs*3){ctx.lineWidth=2;ctx.strokeStyle='rgba(0,0,0,.55)';ctx.strokeText(label,x,y);ctx.fillStyle='rgba(255,255,255,.66)';ctx.fillText(label,x,y)}
  return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Unable to create proof')),'image/jpeg',0.78))
 }finally{bitmap.close()}
}
async function adminProofPanel(id,g,canEdit){
 if(g.test||g.archived_at||g.deleting_at||g.state==='revoked')return null;
 const {proof,photos}=await api('/galleries/'+id+'/proof'),root='/galleries/'+id+'/proof',status=notice(),input=el('input',{type:'file',accept:'image/jpeg,.jpeg,.jpg',multiple:'',id:'proof-upload'}),limit=el('input',{type:'number',id:'proof-limit',min:1,max:Math.max(1,photos.length),value:proof.limit||Math.min(10,Math.max(1,photos.length)),step:1}),chosen=new Set(proof.selected);
 const state=proof.state==='off'?(photos.length?'Not opened':'Direct delivery (default)'):proof.state==='open'?'Awaiting selections':'Selections submitted';
 const upload=button('Upload watermarked proofs',async()=>{
  const files=Array.from(input.files);if(!files.length)return;upload.disabled=true;status.classList.remove('error');
  try{let i=0;for(const f of files){status.textContent='Preparing proof '+(++i)+' of '+files.length;const b=await proofResize(f),data=new FormData();data.append('proof',b,f.name);await api(root+'/upload','POST',data)}await adminGallery(id)}catch(e){status.textContent=e.message;status.classList.add('error');upload.disabled=false}
 });
 const open=button(proof.state==='submitted'?'Reopen selections':'Open proofing & email client',async()=>{
  const n=Number(limit.value);if(!Number.isInteger(n)||n<1||n>photos.length){status.textContent='Enter a valid selection limit.';return}
  if(!confirm((proof.state==='submitted'?'Reopen selections and replace the existing selection? ':'')+'Send a private proofing invitation to '+g.client_email+'? Only watermarked previews will be visible.'))return;
  open.disabled=true;try{await api(root+'/open','POST',{limit:n});await adminGallery(id)}catch(e){status.textContent=e.message;status.classList.add('error');open.disabled=false}
 });
 const list=el('div',{class:'photos'},photos.map(p=>el('article',{class:'photo'+(chosen.has(p.id)?' proof-selected':'')},photoPreview('/api'+root+'/'+p.id,p.filename),el('div',{class:'photo-body'},el('p',{class:'photo-name'},p.filename),chosen.has(p.id)?pill('Selected'):null,canEdit&&proof.state==='off'?button('Remove',async()=>{if(!confirm('Remove this proof?'))return;try{await api(root+'/'+p.id+'/remove','POST',{});await adminGallery(id)}catch(e){alert(e.message)}},'danger'):null))));
 const selected=photos.filter(p=>chosen.has(p.id)).map(p=>p.filename);
 return el('details',{class:'disclosure proof-panel',open:proof.state!=='off'||photos.length?'':null},el('summary',{},el('span',{},el('span',{class:'kicker'},'OPTIONAL / PROOFING'),el('span',{class:'retention-title'},'Client proofing')),pill(state)),el('div',{class:'disclosure-body'},el('p',{class:'muted'},'Direct delivery is the default. Use proofing only when the client needs to choose photographs before final editing. Proof uploads are reduced and watermarked in your browser; originals are not uploaded here.'),proof.state==='open'?notice(proof.notified?'Invitation sent. Waiting for selections.':'Invitation pending. The scheduler will retry.'):null,
  proof.state==='submitted'?el('div',{class:'disclosure-body'},el('h3',{},selected.length+' selected'),el('pre',{class:'prep-response'},selected.join('\n')),button('Copy selected filenames',async()=>{try{await navigator.clipboard.writeText(selected.join('\n'));status.textContent='Copied.'}catch{status.textContent='Select and copy the list above.'}},'secondary'),el('p',{class:'muted'},proof.synced?'Selections synced to Notion.':'Notion sync pending. Delivery cannot start until selections sync.')):null,
  canEdit&&proof.state==='off'?el('div',{class:'upload-box'},el('label',{for:'proof-upload'},'Add JPEGs for review (up to 200)'),input,upload):null,
  canEdit&&photos.length&&proof.state!=='open'?el('div',{class:'actions proof-controls'},el('div',{},el('label',{for:'proof-limit'},'Maximum client selections'),limit),open):null,status,
  photos.length?el('details',{class:'disclosure',open:proof.state==='off'?'':null},el('summary',{},photos.length+' watermarked previews'),el('div',{class:'disclosure-body'},list)):empty('No proofs uploaded.','Leave this section unused to deliver final photographs directly.')));
}

async function adminAuditIndex(){
 const {galleries}=await api('/delivery-audit');
 clear(hero('STUDIO / EVIDENCE','Delivery evidence.','Authenticated download records remain available after gallery deletion.',[button('All galleries',safeNavigate(adminHome),'secondary')]),frame(galleries.length?galleries.map(g=>el('section',{class:'control-section'},el('h3',{},g.client_email),el('p',{class:'muted'},'Gallery '+g.gallery_id+' · '+g.events+' events'),button('View evidence',safeNavigate(()=>adminAuditDetail(g.gallery_id)),'secondary'),link('Export evidence','/api/delivery-audit/'+g.gallery_id+'/export','button secondary'))):empty('No delivery events yet.','Evidence begins with new downloads.')));
}
async function adminAuditDetail(id){const panel=await auditPanel(id);clear(hero('STUDIO / EVIDENCE','Delivery history.','Server stream completion is not proof of saving a file.',[button('All evidence',safeNavigate(adminAuditIndex),'secondary')]),frame(panel))}
async function auditPanel(id){
 const {summary,events}=await api('/delivery-audit/'+id);
 return el('section',{class:'control-section'},el('h2',{},'Delivery evidence'),stats(stat('Completed transfers',summary.completed_transfers),stat('First transfer',day(summary.first_download)),stat('Latest transfer',day(summary.last_download)),stat('Receipt',day(summary.receipt_acknowledged))),el('p',{class:'muted'},'Server stream completion is not proof of saving a file. Records begin when this feature is deployed.'),link('Export signed evidence (JSON)','/api/delivery-audit/'+id+'/export','button secondary'),...events.slice(-20).reverse().map(e=>el('p',{class:'muted'},e.occurred_at+' · '+(e.outcome||e.kind)+' · '+(e.bytes_streamed===undefined?'':bytes(e.bytes_streamed)))));
}
async function adminGallery(id,manageOpen=false){
 setGallery(id);
 const {gallery:g,photos,link:clientLink}=await api('/galleries/'+id),status=notice(),uploadStatus=notice(),manageStatus=notice();
 const back=button('All galleries',safeNavigate(adminHome),'secondary');
 const head=hero(g.test_retired?'STUDIO / RETIRED TEST':g.test?'STUDIO / ISOLATED TEST':'STUDIO / GALLERY',g.title,g.client_name+' · '+g.client_email,[back]);
 const summary=stats(stat('Status',adminStatus(g)),stat('Photographs',photos.length),stat('Storage',bytes(g.storage_bytes)),stat('Access expires',day(g.expires_at)),stat('Delivery email',g.notified_at?'Sent':'Not sent'));
 const upload=el('input',{type:'file',accept:'image/jpeg,.jpeg,.jpg',multiple:'',id:'upload'}),progress=el('progress',{class:'progress hidden',max:1,value:0,'aria-label':'Upload progress'});
 const up=button('Upload selected JPEGs',async()=>{
  const files=Array.from(upload.files);if(!files.length){uploadStatus.textContent='Choose JPEG photographs first.';return}
  up.disabled=true;ready.disabled=true;uploadStatus.classList.remove('error');progress.classList.remove('hidden');progress.max=files.length;progress.value=0;let done=0;
  try{for(const f of files){if(f.size>50e6)throw Error(f.name+' exceeds 50 MB. Export a smaller JPEG.');uploadStatus.textContent='Uploading '+(done+1)+' of '+files.length+': '+f.name;const web=await resize(f),data=new FormData();data.append('original',f);data.append('web',web,'web.jpg');data.append('original_crc',String(await crc(f)));data.append('web_crc',String(await crc(web)));await api('/galleries/'+id+'/upload','POST',data);progress.value=++done;}await adminGallery(id)}
  catch(e){uploadStatus.textContent=done+' uploaded. '+e.message;uploadStatus.classList.add('error');up.disabled=false;ready.disabled=!photos.length&&!done}
 });
 const ready=button('Mark gallery ready',async()=>{
  if(!confirm(g.test?'Release this test gallery to the configured test recipient?':'Confirm the session is complete and these are final, digital-only JPEGs, then mark ready in Notion? The gallery will release only after verified payment, a signed agreement and live delivery activation.'))return;
  ready.disabled=true;try{await api('/galleries/'+id+'/ready','POST',{});await adminGallery(id)}catch(e){status.textContent=e.message;status.classList.add('error');ready.disabled=false}
 });
 ready.disabled=!photos.length;
 const recheck=button('Check payment & delivery',async()=>{recheck.disabled=true;try{await api('/galleries/'+id+'/recheck','POST',{});await adminGallery(id)}catch(e){status.textContent=e.message;status.classList.add('error');recheck.disabled=false}},'secondary');
 const perform=async(action,data={},b=null)=>{
  if(b)b.disabled=true;
  try{await api('/galleries/'+id+'/'+action,'POST',data);if(action==='delete')await adminHome();else await adminGallery(id,true)}
  catch(e){manageStatus.textContent=e.message;manageStatus.classList.add('error');if(b)b.disabled=false}
 };
 const revoke=button('Revoke access',()=>{if(confirm('Revoke access to this gallery? Files remain in private storage.'))perform('revoke',{},revoke)},'danger');
 const archive=button('Archive gallery',()=>{if(confirm('Archive this gallery? Client access and reminders will pause, but photographs will stay in private storage.'))perform('archive',{},archive)},'secondary');
 const restore=button('Restore gallery',()=>{if(confirm('Restore this gallery? Client access will still require current payment verification and a valid expiration date.'))perform('restore',{},restore)},'secondary');
 const days=el('input',{type:'number',id:'extend-days',min:1,max:365,step:1,value:30});
 const extend=button('Extend access',()=>{const n=Number(days.value);if(!Number.isInteger(n)||n<1||n>365){manageStatus.textContent='Enter between 1 and 365 days.';return}if(confirm('Add '+n+' days to the later of today or the current expiration? Payment must still be verified.'))perform('extend',{days:n},extend)},'secondary');
 const canEdit=!g.test_retired&&!g.archived_at&&!g.deleting_at&&g.state==='draft',openClient=el('a',{class:'button secondary',href:clientLink,rel:'noopener noreferrer',target:'_blank'},'Open client portal');
 const accessMode=el('select',{id:'access-mode'},...['automatic','hold','release'].map(mode=>el('option',{value:mode,selected:(g.access_override||'automatic')===mode?'':null},({automatic:'Automatic — verify payment',hold:'Hold access manually',release:'Release access manually'})[mode])));
 const accessReason=el('input',{id:'access-reason',type:'text',maxlength:500,placeholder:'Reason for this change'});
 const saveAccess=button('Save access status',async()=>{
  const mode=accessMode.value,reason=accessReason.value.trim();if(!reason){status.textContent='Enter a reason for the change.';return}
  if(!confirm(mode==='release'?'Release final photographs to this client regardless of payment or Notion workflow status? Payment and contract records will not be changed.':mode==='hold'?'Place this gallery on hold and block client downloads?':'Return to automatic payment verification?'))return;
  saveAccess.disabled=true;try{await api('/galleries/'+id+'/access-status','POST',{mode,reason});await adminGallery(id)}catch(e){status.textContent=e.message;status.classList.add('error');saveAccess.disabled=false}
 },'secondary');
 const accessControl=!g.test_retired&&!g.archived_at&&!g.deleting_at&&['ready','released'].includes(g.state)?el('div',{class:'section'},el('h3',{},'Access status'),el('p',{class:'muted'},'Manual release overrides payment and Notion workflow checks. Client sign-in, gallery ownership and expiration still apply.'),el('label',{for:'access-mode'},'Access mode'),accessMode,el('label',{for:'access-reason'},'Reason'),accessReason,saveAccess,g.access_override_at?el('p',{class:'muted'},'Last change: '+day(g.access_override_at)+' · '+g.access_override_reason):null):null;
 const delivery=el('section',{class:'control-section'},
  el('p',{class:'kicker'},'01 / DELIVERY'),el('h2',{},'Delivery'),pill(adminStatus(g)),
  el('p',{class:'muted section'},g.deleting_at?'Deletion is pending. Client access is locked.':g.archived_at?'This gallery is archived. Client access and reminders are paused.':g.state==='revoked'?'Client access is revoked. Your files are still private.':g.test_retired?'Retired test gallery. Client access and automated mail are disabled. You may archive or delete these files.':g.test?'Isolated test. Delivery is limited to the configured test email.':g.state==='draft'?'Direct delivery is the default. Upload final JPEGs and mark the gallery ready. Delivery requires verified payment and a signed agreement. Client proofing is optional below.':g.access_override==='hold'?'Access manually held. Automatic checks cannot release this gallery.':g.access_override==='release'?'Manual release selected. Payment records are unchanged.':g.notified_at?'The email provider accepted the delivery email. Check the recipient’s junk folder if needed. Access remains subject to payment verification.':'Delivery is released automatically after the signed agreement and matching Stripe payment are verified.'),
  g.note?notice(g.note):null,
  canEdit?el('div',{},ready,!photos.length?el('p',{class:'muted'},'Upload at least one photograph first.'):null):!g.test_retired&&!g.archived_at&&!g.deleting_at&&g.state!=='revoked'?el('div',{class:'actions'},recheck,openClient):null,accessControl,status);
 const lifecycle=el('details',{class:'disclosure control-section',open:manageOpen||g.archived_at||g.deleting_at||g.state==='revoked'?'':null},
  el('summary',{},el('span',{},el('span',{class:'kicker'},'02 / ACCESS'),el('span',{class:'retention-title'},'Manage access & retention'))));
 const controls=el('div',{class:'disclosure-body'},
  g.deleting_at?notice('Deletion is incomplete. Access is locked; retry below to finish.',true):g.archived_at?notice('Archived on '+day(g.archived_at)+'. Client access and reminders are paused.'):el('p',{class:'muted'},'Archive a gallery to suspend access and remove it from the active gallery list. Files are retained.'),
  !g.deleting_at?el('div',{class:'actions'},!g.test_retired&&(g.archived_at||g.state==='revoked')?restore:null,!g.archived_at?archive:null,!g.archived_at&&g.state!=='revoked'&&g.state!=='draft'?revoke:null):null,
  !g.test_retired&&!g.archived_at&&!g.deleting_at&&g.state==='released'?el('div',{class:'section'},el('label',{for:'extend-days'},'Additional access days (1–365)'),el('div',{class:'extend-row'},days,extend),el('p',{class:'muted'},'Added to the later of today or the current expiration. Notion and the reminder update after verification.')):null,
  el('p',{class:'muted section'},g.retention_until?'Recommended retention through '+day(g.retention_until)+'. Keep an independent backup; archiving does not delete files.':'Keep an independent backup before permanently deleting any images.'));
 {
  const early=!!g.retention_until&&g.retention_until>Date.now(),typed=el('input',{type:'text',id:'confirm-delete',autocomplete:'off',placeholder:'DELETE'}),backup=el('input',{type:'checkbox',id:'backup-confirmed',class:'trust-check'}),earlyConfirm=el('input',{type:'checkbox',id:'early-deletion-confirmed',class:'trust-check'});
  const del=button(g.deleting_at?'Retry permanent deletion':'Permanently delete gallery',()=>{if(typed.value!=='DELETE'||!backup.checked||(early&&!earlyConfirm.checked)){manageStatus.textContent='Type DELETE and confirm your backup'+(early?' and early deletion.':'.');return}if(confirm('Permanently delete this gallery, all original, web and proof images, and favorites? This cannot be undone.'))perform('delete',{confirm:typed.value,backup_confirmed:backup.checked,early_deletion_confirmed:earlyConfirm.checked},del)},'danger');
  controls.append(el('div',{class:'danger-zone'},el('h3',{},'Permanent deletion'),el('div',{},el('p',{class:'muted'},'Removes gallery files, proofs and favorites. Client access ends immediately. Notion project, payment and contract records remain.'),early?notice('This gallery is within the recommended retention period through '+day(g.retention_until)+'. Make sure you can honor any commitments to the client.'):null,el('label',{for:'confirm-delete'},'Type DELETE to confirm'),typed,el('label',{for:'backup-confirmed',class:'backup-label'},backup,' I have an independent backup.'),early?el('label',{for:'early-deletion-confirmed',class:'backup-label'},earlyConfirm,' I authorize early deletion and accept responsibility for any retention obligations.'):null,del)))
 }
 controls.append(manageStatus);lifecycle.append(controls);
 const photoList=el('div',{class:'photos'});
 for(const p of (g.deleting_at?[]:photos)){const url='/api/galleries/'+id+'/photos/'+p.id+'/web';
  const remove=button('Remove',async()=>{if(!confirm('Remove this draft photo and its copies?'))return;remove.disabled=true;try{await api('/galleries/'+id+'/photos/'+p.id+'/remove','POST',{});await adminGallery(id)}catch(e){alert(e.message);remove.disabled=false}},'danger');remove.setAttribute('aria-label','Remove '+p.filename);
  photoList.append(el('article',{class:'photo'},photoPreview(url,p.filename),el('div',{class:'photo-body'},el('p',{class:'photo-name'},p.filename),el('div',{class:'actions'},p.favorite?pill('Favorited'):null,canEdit?remove:null))))
 }
 const images=el('section',{},el('div',{class:'toolbar'},el('h2',{},'Photographs'),el('p',{class:'muted'},photos.length+' images')),
  canEdit?el('div',{class:'upload-box'},el('label',{for:'upload'},'Add final edited JPEGs'),el('p',{class:'muted'},'Up to 50 MB per file, 500 photos or 2 GB per gallery. Web-size copies are generated automatically.'),upload,el('div',{class:'actions'},up),progress,uploadStatus):null,
  g.deleting_at?empty('Gallery access locked.','Retry permanent deletion to finish the storage cleanup.'):photos.length?photoList:empty('No photographs yet.',canEdit?'Select final edited JPEGs above to begin.':'This gallery does not contain any images.'));
 let proofPanel=null;try{proofPanel=await adminProofPanel(id,g,canEdit)}catch(e){proofPanel=notice('Proofing unavailable: '+e.message,true)}
 let audit=null;try{audit=await auditPanel(id)}catch(e){audit=notice('Delivery evidence unavailable: '+e.message,true)}
 clear(head,frame(summary,el('div',{class:'workspace'},images,el('aside',{class:'side-panel'},delivery,lifecycle)),proofPanel,audit))
}

(async()=>{try{const s=await api('/session');if(role==='admin')pinAvailable=!!s.pin_available;if(s.signed_in)await home();else login()}catch(e){authPage(el('section',{class:'login'},el('h2',{},'Portal setup.'),notice(e.message,true),button('Try again',()=>location.reload(),'secondary')))}})();
`;



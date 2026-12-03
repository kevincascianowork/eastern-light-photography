import test from 'node:test';
import assert from 'node:assert/strict';
import {script,css,shell} from '../ui.mjs';

// Lightweight DOM fixture: exercises the real UI's DOM construction and
// event handlers with synthetic responses. No production endpoints or credentials.
class Element{
 constructor(tag,text=''){this.tag=tag;this.text=text;this.children=[];this.attrs={};this.events={};this.value='';this.disabled=false;this.open=false;this.checked=false;
  this.classList={add:(...a)=>this.classes(...a),remove:(...a)=>this.classes(...a.map(v=>'-'+v)),toggle:(v,b)=>this.classes((b??!this.className.split(' ').includes(v))?v:'-'+v)};
  this.className='';
 }
 classes(...a){let values=new Set(this.className.split(' ').filter(Boolean));for(const v of a){if(v.startsWith('-'))values.delete(v.slice(1));else values.add(v)}this.className=[...values].join(' ')}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this.value=String(v);if(k==='open')this.open=true;if(k==='checked')this.checked=true}
 addEventListener(k,v){this.events[k]=v}
 append(...nodes){this.children.push(...nodes.map(n=>n instanceof Element?n:new Element('#text',String(n))))}
 replaceChildren(...nodes){this.text='';this.children=[];this.append(...nodes)}
 set textContent(v){this.text=String(v);this.children=[]}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('')}
 find(fn){return fn(this)?this:this.children.map(n=>n.find(fn)).find(Boolean)}
 all(fn){return [...(fn(this)?[this]:[]),...this.children.flatMap(n=>n.all(fn))]}
 focus(){}
 scrollIntoView(){}
 showModal(){this.open=true}
 close(){this.open=false;this.events.close?.()}
 remove(){}
}
const now=Date.now(),DAY=86400000;
const active={id:'active',title:'Headshot session',client_name:'Client One',client_email:'client@example.com',state:'released',available:true,expires_at:now+90*DAY,notified_at:now,photo_count:2,storage_bytes:1200000};
const draft={...active,id:'draft',title:'Commercial shoot',client_name:'Client Two',state:'draft',available:false,photo_count:0,expires_at:null,notified_at:null};
const archived={...active,id:'archived',title:'Family shoot',archived_at:now,available:false,test:true};
const photos=[{id:'p1',filename:'portrait.jpg',favorite:0},{id:'p2',filename:'landscape.jpg',favorite:1}];
const buttonNamed=(root,label)=>root.find(n=>n.tag==='button'&&n.textContent===label);
const linkNamed=(root,label)=>root.find(n=>n.tag==='a'&&n.textContent===label);
function fixture(role,href='https://clients.easternlightphoto.com/'){
 const main=new Element('main'),logout=new Element('button'),body=new Element('body');body.dataset={role};body.append(main,logout);
 const doc={body,getElementById:id=>id==='main'?main:logout,createElement:tag=>new Element(tag),createTextNode:t=>new Element('#text',t)};
 const requests=[],alerts=[],confirms=[],history={replaceState(){}};
 let g={...active},list=[active,draft,archived];
 const fetcher=async(path,opts)=>{
  const method=opts.method||'GET',data=opts.body?JSON.parse(opts.body):undefined;requests.push({path,method,data});
  if(path==='/api/session')return Response.json({signed_in:true,pin_available:true,pin_setup_allowed:true});
  if(path==='/api/sign-in')return Response.json({challenge:'mock-challenge'});
  if(path==='/api/client-access/login')return Response.json({ok:true});
  if(path==='/api/galleries')return Response.json({galleries:list,storage:{bytes:2400000,photos:4,archived:1}});
  if(path.startsWith('/api/email/workspace?'))return Response.json({messages:[],next:path.includes('after=')?null:'11111111-1111-4111-8111-111111111111',counts:{}});
  if(path==='/api/projects')return Response.json({projects:[{id:'one',title:'Confirmed shoot',client_name:'Client One'}]});
  if(path.startsWith('/api/galleries/')&&method==='POST'){
   if(path.endsWith('/archive'))g={...g,archived_at:now,available:false};
   if(path.endsWith('/restore'))g={...g,archived_at:null,available:true};
   return Response.json({ok:true});
  }
  if(path==='/api/galleries/active'||path==='/api/galleries/draft'||path==='/api/galleries/archived'){
   const selected=path.endsWith('/draft')?draft:path.endsWith('/archived')?archived:g;
   return Response.json({gallery:selected,photos:selected.state==='draft'?[]:photos,details:role==='client'?{total:315,received:315,date:new Date(now).toISOString(),contract:'Signed',invoice:'https://invoice.stripe.com/sample',agreement:'https://signwell.com/sample'}:null,link:'https://clients.easternlightphoto.com/?gallery='+selected.id});
  }
  return Response.json({error:'Unexpected request'}, {status:500});
 };
 const src=script.slice(0,script.lastIndexOf('\n(async()=>'))+'\nreturn {login,pinLogin,verifyView,pinSetup,adminHome,adminGallery,clientHome,clientGallery};';
 const views=new Function('document','Node','history','window','fetch','alert','confirm','location',src)(doc,Element,history,{scrollTo(){}},fetcher,e=>alerts.push(e),e=>{confirms.push(e);return true},{href});
 return {main,body,views,requests,alerts,confirms}
}
test('editorial portal shell and both login roles use the branded layout and email flow',async()=>{
 assert.match(shell('client'),/<title>Client portal \| Eastern Light Photography<\/title>/);assert.match(css,/@media\(max-width:760px\)/);assert.match(shell('client'),/Client portal/);
 for(const role of ['admin','client']){
  const f=fixture(role);f.views.login();assert.ok(f.main.find(n=>n.className==='auth-layout'));
  assert.ok(f.main.find(n=>n.tag==='h1'&&n.textContent===(role==='admin'?'Your studio, in one place.':'Your photographs.')));
  if(role==='client'){assert.ok(f.main.find(n=>n.attrs.id==='access-code'));buttonNamed(f.main,'Need an access code?').events.click();}
  f.main.find(n=>n.attrs.id==='email').value='sample@example.com';
  await f.main.find(n=>n.tag==='form').events.submit({preventDefault(){}});
  assert.ok(f.main.find(n=>n.tag==='h2'&&n.textContent==='Check your email.'));
  assert.ok(f.main.find(n=>n.attrs.id==='code'));
  assert.equal(!!f.main.find(n=>n.attrs.id==='trust-browser'),role==='admin');
  assert.deepEqual(f.requests[0],{path:'/api/sign-in',method:'POST',data:{email:'sample@example.com'}});
 }
});
test('studio dashboard search, status filter and project picker remain functional',async()=>{
 const f=fixture('admin');await f.views.adminHome();
 const rows=()=>f.main.all(n=>n.tag==='tr').filter(n=>n.children.some(c=>c.tag==='td'));
 assert.equal(rows().length,2);assert.match(f.main.textContent,/Gallery storage/);assert.equal(buttonNamed(f.main,'Create isolated test gallery'),undefined);
 const search=f.main.find(n=>n.attrs.id==='gallery-search');search.value='commercial';search.events.input();assert.equal(rows().length,1);assert.match(rows()[0].textContent,/Commercial shoot/);
 search.value='';search.events.input();const filter=f.main.find(n=>n.attrs.id==='gallery-filter');filter.value='Archived';filter.events.change();assert.equal(rows().length,1);assert.match(rows()[0].textContent,/Family shoot/);
 buttonNamed(f.main,'New gallery').events.click();assert.ok(f.main.find(n=>n.tag==='details'&&n.className.includes('create-panel')).open);
 await buttonNamed(f.main,'Load Notion projects').events.click();const projects=f.main.find(n=>n.attrs.id==='project');assert.equal(projects.children[1].textContent,'Confirmed shoot — Client One');
 assert.deepEqual(f.alerts,[]);
});
test('studio detail keeps archive, restore, extend and deletion gates available; no draft ready without images',async()=>{
 const f=fixture('admin');await f.views.adminGallery('active');
 assert.ok(buttonNamed(f.main,'Check payment & delivery'));assert.ok(linkNamed(f.main,'Open client portal'));assert.ok(buttonNamed(f.main,'Extend access'));assert.ok(buttonNamed(f.main,'Archive gallery'));
 const ext=f.main.find(n=>n.attrs.id==='extend-days');ext.value='30';await buttonNamed(f.main,'Extend access').events.click();await new Promise(r=>setImmediate(r));assert.ok(f.requests.some(r=>r.path.endsWith('/extend')&&r.data.days===30));
 await buttonNamed(f.main,'Archive gallery').events.click();await new Promise(r=>setImmediate(r));assert.ok(buttonNamed(f.main,'Restore gallery'));assert.ok(f.main.find(n=>n.attrs.id==='confirm-delete'));
 assert.equal(f.requests.filter(r=>r.path.endsWith('/delete')).length,0);
 await buttonNamed(f.main,'Permanently delete gallery').events.click();assert.equal(f.requests.filter(r=>r.path.endsWith('/delete')).length,0);
 await buttonNamed(f.main,'Restore gallery').events.click();await new Promise(r=>setImmediate(r));assert.ok(buttonNamed(f.main,'Archive gallery'));
 await f.views.adminGallery('draft');assert.equal(buttonNamed(f.main,'Mark gallery ready').disabled,true);assert.ok(f.main.find(n=>n.attrs.id==='upload'));
});
test('client gallery prioritizes photographs, downloads and favorites without changing API paths',async()=>{
 const f=fixture('client');await f.views.clientHome();assert.ok(f.main.find(n=>n.className==='gallery-card'));
 await f.views.clientGallery('active');assert.ok(f.main.find(n=>n.textContent==='Your photographs'));
 assert.equal(linkNamed(f.main,'Download all photographs').attrs.href,'/api/galleries/active/download/original/1');
 assert.ok(!linkNamed(f.main,'Download web resolution'));assert.ok(linkNamed(f.main,'Download'));
 assert.ok(linkNamed(f.main,'View signed agreement'));assert.ok(linkNamed(f.main,'View Stripe invoice'));
 const tiles=()=>f.main.all(n=>n.tag==='article'&&n.className.includes('photo'));
 assert.equal(tiles().length,2);
 buttonNamed(f.main,'Show favorites (1)').events.click();assert.ok(tiles()[0].className.includes('hidden'));assert.ok(!tiles()[1].className.includes('hidden'));
 buttonNamed(f.main,'Show all photographs').events.click();assert.ok(!tiles()[0].className.includes('hidden'));
 await buttonNamed(f.main,'Favorite').events.click();assert.ok(buttonNamed(f.main,'Show favorites (2)'));assert.ok(f.requests.some(r=>r.path==='/api/galleries/active/photos/p1/favorite'&&r.data.favorite));
 assert.ok(f.main.find(n=>n.attrs['aria-label']==='View portrait.jpg'));
 assert.deepEqual(f.alerts,[]);
 await f.views.clientGallery('draft');assert.ok(f.main.find(n=>n.textContent==='Your gallery is not available yet.'));assert.ok(!linkNamed(f.main,'Download full resolution'));assert.ok(linkNamed(f.main,'View Stripe invoice'));
});

test('gallery link sign-in displays only access code and submits gallery ID, not email',async()=>{
 const f=fixture('client','https://clients.easternlightphoto.com/?gallery=active');
 f.views.login();
 assert.ok(!f.main.find(n=>n.attrs.id==='email'));
 const code=f.main.find(n=>n.attrs.id==='access-code');assert.ok(code);code.value='ABCD-EF01-2345-6789';
 await f.main.find(n=>n.tag==='form').events.submit({preventDefault(){}});
 assert.deepEqual(f.requests[0],{path:'/api/client-access/login',method:'POST',data:{gallery:'active',code:'ABCD-EF01-2345-6789'}});
});


test('Email button starts on first page even when clicked with a browser event; older and newest use explicit cursors',async()=>{
 const f=fixture('admin');await f.views.adminHome();
 await buttonNamed(f.main,'Email').events.click({type:'click',target:{}});await new Promise(r=>setImmediate(r));
 assert.equal(f.requests.at(-1).path,'/api/email/workspace?account=all&folder=inbox&q=&offset=0');assert.match(f.main.textContent,/Studio mail/);assert.deepEqual(f.alerts,[]);
 await buttonNamed(f.main,'Load older messages').events.click({type:'click'});await new Promise(r=>setImmediate(r));assert.equal(f.requests.at(-1).path,'/api/email/workspace?account=all&folder=inbox&q=&offset=0&after=11111111-1111-4111-8111-111111111111');
 await buttonNamed(f.main,'Refresh latest').events.click({type:'click'});await new Promise(r=>setImmediate(r));assert.equal(f.requests.at(-1).path,'/api/email/workspace?account=all&folder=inbox&q=&offset=0');
});

test('mail account and folder switches reset cursor and retain workspace',async()=>{const f=fixture('admin');await f.views.adminHome();await buttonNamed(f.main,'Email').events.click({type:'click'});await new Promise(r=>setImmediate(r));const account=f.main.find(n=>n.tag==='button'&&n.className.includes('mail-account')&&n.textContent.includes('help'));await account.events.click({type:'click'});await new Promise(r=>setImmediate(r));assert.match(f.requests.at(-1).path,/account=help%40easternlightphoto.com/);const sent=f.main.find(n=>n.tag==='button'&&n.className.includes('mail-folder')&&n.textContent.endsWith('Sent'));await sent.events.click({type:'click'});await new Promise(r=>setImmediate(r));assert.match(f.requests.at(-1).path,/folder=sent/);assert.deepEqual(f.alerts,[])});

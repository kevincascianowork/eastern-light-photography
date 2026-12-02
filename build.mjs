import {mkdir,copyFile,rm,readFile,writeFile} from 'node:fs/promises';await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});for(const f of ['index.html','styles.css','script.js','booking.js','analytics.js','favicon.svg','robots.txt','sitemap.xml','portrait.webp','social-preview.png','_redirects'])await copyFile(f,'dist/'+f);
for (const page of ["portraits","commercial","booking","booking/confirmation","suffolk-county","nassau-county"]){await mkdir('dist/'+page,{recursive:true});await copyFile(page+'/index.html','dist/'+page+'/index.html');}

// Version analytics and booking assets to prevent visitors keeping stale tracker code.
import {createHash} from 'node:crypto';
const versions=Object.fromEntries(await Promise.all(['analytics.js','booking.js'].map(async f=>[f,createHash('sha256').update(await readFile(f)).digest('hex').slice(0,12)])));
for(const page of ['','portraits','commercial','booking','booking/confirmation','suffolk-county','nassau-county']){
 const file='dist/'+(page?page+'/':'')+'index.html';
 let html=await readFile(file,'utf8');
 for(const [f,v] of Object.entries(versions))html=html.replaceAll('src="/'+f+'"','src="/'+f+'?v='+v+'"');
 await writeFile(file,html);
}

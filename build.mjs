import {mkdir,copyFile,rm,readFile,writeFile} from 'node:fs/promises';await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});for(const f of ['index.html','styles.css','script.js','booking.js','analytics.js','favicon.svg','robots.txt','sitemap.xml','portrait.webp','eastern-light-photography-social.png','_redirects'])await copyFile(f,'dist/'+f);
// Older shares still request the original image URL.
await copyFile('eastern-light-photography-social.png', 'dist/social-preview.png');
for (const page of ["portraits","commercial","booking","booking/confirmation","suffolk-county","nassau-county","test"]){await mkdir('dist/'+page,{recursive:true});await copyFile(page+'/index.html','dist/'+page+'/index.html');}

// Version the tracker and its callers together.
import {createHash} from 'node:crypto';
const versions=Object.fromEntries(await Promise.all(['analytics.js','booking.js','script.js'].map(async f=>[f,createHash('sha256').update(await readFile(f)).digest('hex').slice(0,12)])));
for(const page of ['','portraits','commercial','booking','booking/confirmation','suffolk-county','nassau-county']){
 const file='dist/'+(page?page+'/':'')+'index.html';
 let html=await readFile(file,'utf8');
 for(const [f,v] of Object.entries(versions))html=html.replaceAll('src="/'+f+'"','src="/'+f+'?v='+v+'"');
 await writeFile(file,html);
}

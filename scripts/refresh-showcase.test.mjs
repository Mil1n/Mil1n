import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPublicActivity,updateReadme,listPublic} from './refresh-showcase.mjs';
const repo=(name,at,extra={})=>({name,owner:{login:'Mil1n'},visibility:'public',private:false,archived:false,language:'JavaScript',pushed_at:at,...extra});
test('sorts exact UTC times, excludes owner profile and private/archived/foreign records',()=>{
 const rows=[repo('new','2026-12-29T11:01:00Z'),repo('older','2026-12-29T10:59:00Z'),repo('Mil1n','2026-12-29T12:00:00Z'),repo('secret','2026-12-29T12:00:00Z',{visibility:'private',private:true}),repo('conflicting','2026-12-29T12:00:00Z',{private:true}),repo('archived','2026-12-29T12:00:00Z',{archived:true}),repo('foreign','2026-12-29T12:00:00Z',{owner:{login:'other'}})];
 const out=renderPublicActivity(rows);assert.ok(out.indexOf('[new]')<out.indexOf('[older]'));assert.match(out,/2026-12-29 11:01/);assert.doesNotMatch(out,/secret|conflicting|archived|foreign|\[Mil1n\]/);
});
test('escaping, max rows, and stable updates without touching other README text',()=>{
 const rows=Array.from({length:12},(_,i)=>repo('repo-'+i,'2026-12-29T11:'+String(i).padStart(2,'0')+':00Z',{language:'A|<B>'}));const out=renderPublicActivity(rows);assert.equal((out.match(/\| \[repo-/g)||[]).length,8);assert.match(out,/A&#124;&lt;B&gt;/);
 const src='unrelated\n<!-- showcase:start -->old<!-- showcase:end -->\nrest';const next=updateReadme(src,rows);assert.equal(updateReadme(next,rows),next);assert.ok(next.startsWith('unrelated\n'));assert.ok(next.endsWith('\nrest'));assert.throws(()=>updateReadme('broken',rows));
});


test('authenticated public-only endpoint never follows redirects and excludes non-explicit public records',async()=>{
 const rows=[repo('visible','2026-12-29T11:01:00Z'),repo('private','2026-12-29T12:00:00Z',{visibility:'private',private:true}),repo('unknown','2026-12-29T12:00:00Z',{private:undefined})];
 const seen=[];
 const fetched=await listPublic({token:'test-token',fetchImpl:async(url,options)=>{
   seen.push(url);
   assert.equal(url,'https://api.github.com/users/Mil1n/repos?type=owner&per_page=100&page=1');
   assert.equal(options.headers.Authorization,'Bearer test-token');
   assert.equal(options.redirect,'error');
   return new Response(JSON.stringify(rows));
 }});
 assert.equal(seen.length,1);
 assert.match(renderPublicActivity(fetched),/visible/);
 assert.doesNotMatch(renderPublicActivity(fetched),/\[private\]|\[unknown\]/);
});
test('failed API request provides only numeric quota diagnostics',async()=>{
 await assert.rejects(listPublic({token:'do-not-log',fetchImpl:async()=>new Response('private response body',{status:403,headers:{'x-ratelimit-remaining':'0','x-ratelimit-reset':'1234567890'}})}),
 err=>/403 \(rate remaining: 0, reset UTC epoch: 1234567890\)/.test(err.message)&&!/do-not-log|private response body/.test(err.message));
 await assert.rejects(listPublic({token:'',fetchImpl:async(url,options)=>{
   assert.equal(options.headers.Authorization,undefined);return new Response('',{status:403,headers:{'x-ratelimit-remaining':'do-not-log'}});
 }}),err=>/remaining: unknown/.test(err.message)&&!/do-not-log/.test(err.message));
});

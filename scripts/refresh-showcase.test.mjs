import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPublicActivity,updateReadme} from './refresh-showcase.mjs';
const repo=(name,at,extra={})=>({name,owner:{login:'Mil1n'},visibility:'public',private:false,archived:false,language:'JavaScript',pushed_at:at,...extra});
test('sorts exact UTC times, excludes owner profile and private/archived/foreign records',()=>{
 const rows=[repo('new','2026-12-29T11:01:00Z'),repo('older','2026-12-29T10:59:00Z'),repo('Mil1n','2026-12-29T12:00:00Z'),repo('secret','2026-12-29T12:00:00Z',{visibility:'private',private:true}),repo('conflicting','2026-12-29T12:00:00Z',{private:true}),repo('archived','2026-12-29T12:00:00Z',{archived:true}),repo('foreign','2026-12-29T12:00:00Z',{owner:{login:'other'}})];
 const out=renderPublicActivity(rows);assert.ok(out.indexOf('[new]')<out.indexOf('[older]'));assert.match(out,/2026-12-29 11:01/);assert.doesNotMatch(out,/secret|conflicting|archived|foreign|\[Mil1n\]/);
});
test('escaping, max rows, and stable updates without touching other README text',()=>{
 const rows=Array.from({length:12},(_,i)=>repo('repo-'+i,'2026-12-29T11:'+String(i).padStart(2,'0')+':00Z',{language:'A|<B>'}));const out=renderPublicActivity(rows);assert.equal((out.match(/\| \[repo-/g)||[]).length,8);assert.match(out,/A&#124;&lt;B&gt;/);
 const src='unrelated\n<!-- showcase:start -->old<!-- showcase:end -->\nrest';const next=updateReadme(src,rows);assert.equal(updateReadme(next,rows),next);assert.ok(next.startsWith('unrelated\n'));assert.ok(next.endsWith('\nrest'));assert.throws(()=>updateReadme('broken',rows));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import blog from '../api/blog.mjs';
async function invoke(url,query={},method='GET') {
 const result={headers:{},statusCode:0,body:''};
 await blog({url,query,method},{set statusCode(value){result.statusCode=value;},setHeader(key,value){result.headers[key]=value;},end(body){result.body=body.toString();}});
 return result;
}
test('built Vercel function imports its full SSR graph and handles JSON validation',async()=>{
 const response=await invoke('/api/blog?page=0',{page:'0'});
 assert.equal(response.statusCode,400);assert.equal(JSON.parse(response.body).error,'Invalid blog filter');
});
test('built Vercel adapter returns article HTML and real 404 without a database',async()=>{
 const response=await invoke('/blog/BAD',{view:'html',slug:'BAD'});
 assert.equal(response.statusCode,404);assert.ok(response.body.includes('Article not found'));
 assert.ok(response.body.includes('<title>Article not found | Sikander Arts</title>'));
 assert.ok(response.body.includes('noindex, follow'));assert.ok(response.headers['content-type'].startsWith('text/html'));
});

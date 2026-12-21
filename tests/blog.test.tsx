import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {handler} from '../server/blog-handler';
import {blogHtml,scriptJson} from '../server/blog-html';
import {safeLink,blogUrl,type Post} from '../components/blog/model';
import BlogDocument from '../components/blog/BlogDocument';
import postgres from 'postgres';
import {listPublishedPosts,getPublishedPost,listPublishedSlugs,readQuery} from '../server/blog';

const b2='https://blogpost001.s3.eu-central-003.backblazeb2.com/blogs/test.jpg';
const fixture: Post={id:-1001,title:'Surface preparation & paint',slug:'surface-preparation-test',excerpt:'Prepare clean, dry walls.',locale:'en',category_name:'Interior Painting',category_slug:'interior-painting',published_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-02T00:00:00Z',author_name:'Sikander',author_description:'Painting specialist',author_designation:'Founder',author_avatar_url:b2,creator_verified:true,cover:{id:-1001,public_url:b2,media_type:'image/jpeg',alt_text:'Prepared wall',caption:null,width:100,height:100},assets:[],content_schema_version:1,content_json:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Real article body <script>alert(1)</script>'}]}]},metadata_json:{},blog_details_json:{seo:{seo_title:'Prepare walls before painting',meta_description:'A practical painting guide.'},featured_image:{asset_id:-1001,alt_text:'Clean interior wall',attribution:{credit:'Sikander Arts',sourceUrl:'https://sikanderart.com'}}}};

test('article initial HTML contains body, SEO, author and direct registered B2 image',async()=>{
 const html=await blogHtml({post:fixture},200,'/blog/'+fixture.slug);
 assert.ok(html.includes('Real article body &lt;script&gt;'));
 assert.ok(html.includes('<title>Prepare walls before painting | Sikander Arts</title>'));
 assert.ok(html.includes('BlogPosting'));
 assert.ok(html.includes('href="https://sikanderart.com/blog/'+fixture.slug+'"'));
 assert.ok(html.includes('alt="Clean interior wall"'));
 assert.ok(html.includes('Photo: '));assert.ok(html.includes('Verified creator'));
 assert.ok(html.includes('src="'+b2+'"'));assert.ok(!html.includes('/_next/image'));
 assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
 assert.ok(!scriptJson({text:'</script><script>alert(1)</script>'}).includes('<'));
});
test('unsafe links and unregistered media cannot render',()=>{
 for(const url of ['javascript:alert(1)','//evil.test','/\\evil.test','https://user:pass@evil.test','data:text/html,hi']) assert.equal(safeLink(url),null);
 const html=renderToStaticMarkup(<BlogDocument document={{type:'doc',content:[{type:'image',attrs:{src:b2}},{type:'paragraph',content:[{type:'text',text:'Link',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]}]}]}} assets={[]} />);
 assert.ok(!html.includes('<img'));assert.ok(!html.includes('javascript:'));
 assert.equal(blogUrl(2,'interior-painting'),'/blog?category=interior-painting&page=2');
});
test('shared editor custom media, image credits and table nodes remain readable',()=>{
 const image={...fixture.cover!,id:12};
 const html=renderToStaticMarkup(<BlogDocument document={{type:'doc',content:[{type:'customImage',attrs:{asset_id:12}},{type:'customVideo',attrs:{src:'https://www.youtube.com/watch?v=dQw4w9WgXcQ'}},{type:'table',content:[{type:'tableRow',content:[{type:'tableHeader',content:[{type:'paragraph',content:[{type:'text',text:'Finish'}]}]}]}]}]}} assets={[image]} imageDetails={[{asset_id:12,alt_text:'Shared editor image',attribution:{credit:'Sikander Arts'}}]} />);
 assert.ok(html.includes('alt="Shared editor image"'));assert.ok(html.includes('Photo: Sikander Arts'));assert.ok(html.includes('youtube-nocookie.com/embed/'));assert.ok(html.includes('<tbody><tr><th'));
});
test('API rejects unsupported methods, invalid pagination and malformed slugs',async()=>{
 assert.equal((await handler(new Request('https://sikanderart.com/api/blog',{method:'POST'}))).status,405);
 for(const query of ['page=0','page=1.5','page=10001','slug=BAD%20SLUG','category=bad%20value']) assert.ok([400,404].includes((await handler(new Request('https://sikanderart.com/api/blog?'+query))).status));
});
test('DB integration: writer fields, categories, creator joins, pagination and draft isolation', {skip:!process.env.BLOG_DATABASE_URL}, async()=>{
 const sql=postgres(process.env.BLOG_DATABASE_URL!,{ssl:'verify-full',prepare:false,max:1,onnotice:()=>{}});
 const global=globalThis as typeof globalThis & {__sikanderArtBlogSql?:unknown};
 const previous=global.__sikanderArtBlogSql;
 try {
  await assert.rejects(sql.begin(async tx=>{
   const creator=(await tx`SELECT * FROM public.creators ORDER BY id LIMIT 1`)[0];
   const category=(await tx`SELECT * FROM public.blog_categories ORDER BY id LIMIT 1`)[0];
   await tx`INSERT INTO public.blog_assets(id,object_key,public_url,original_filename,media_type,size_bytes,uploaded_by_membership_id) VALUES(-1001,'integration-test-only',${b2},'test.jpg','image/jpeg',1,1)`;
   for(let i=0;i<13;i++) await tx`INSERT INTO public.blog_posts(id,slug,title,author_name,creator_id,category_id,content_json,blog_details_json,cover_asset_id,status,published_at) VALUES(${-1001-i},${'integration-test-'+i},'Integration fixture','Snapshot',${creator.id},${category.id},${tx.json(fixture.content_json as never)},${tx.json(fixture.blog_details_json as never)},-1001,'published',now()-interval '1 day')`;
   await tx`INSERT INTO public.blog_posts(id,slug,title,author_name,content_json,status) VALUES(-2001,'integration-draft','Draft','Test',${tx.json(fixture.content_json as never)},'draft')`;
   await tx`INSERT INTO public.blog_posts(id,slug,title,author_name,content_json,status,published_at) VALUES(-2002,'integration-future','Future','Test',${tx.json(fixture.content_json as never)},'published',now()+interval '1 day')`;
   global.__sikanderArtBlogSql={begin:async(_mode:unknown,callback:(sql:unknown)=>unknown)=>callback(tx)};
   const first=await listPublishedPosts(1,category.slug);assert.equal(first.posts.length,12);assert.equal(first.hasNext,true);assert.equal(first.categories.length,10);
   const second=await listPublishedPosts(2,category.slug);assert.equal(second.posts.length,1);assert.equal(second.hasNext,false);
   const post=await getPublishedPost('integration-test-0');assert.equal(post?.author_name,creator.name);assert.equal(post?.cover?.public_url,b2);assert.equal(post?.blog_details_json?.seo?.seo_title,fixture.blog_details_json.seo?.seo_title);
   assert.equal(await getPublishedPost('integration-draft'),null);assert.equal(await getPublishedPost('integration-future'),null);
   assert.ok(!(await listPublishedSlugs()).some(p=>p.slug==='integration-draft'||p.slug==='integration-future'));
   assert.equal((await handler(new Request('https://sikanderart.com/api/blog?slug=integration-test-0'))).status,200);
   const response=await handler(new Request('https://sikanderart.com/blog/integration-test-0?view=html&slug=integration-test-0'));
   assert.equal(response.status,200);assert.ok((await response.text()).includes('Real article body'));
   throw new Error('ROLLBACK_FIXTURES');
  }),/ROLLBACK_FIXTURES/);
  global.__sikanderArtBlogSql=previous;
  assert.equal(Number((await sql`SELECT count(*) FROM blog_posts WHERE id<0`)[0].count),0);
 } finally { global.__sikanderArtBlogSql=previous;await sql.end(); }
});

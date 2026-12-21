import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import BlogContent from '../components/blog/BlogContent.js';
import { type BlogData, pageMetadata } from '../components/blog/model.js';
import { applyMetadata } from '../scripts/html-metadata.mjs';
let template: Promise<string> | undefined;
export function scriptJson(value: unknown) { return JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029'); }
export async function blogHtml(data: BlogData, status: number, key: string) {
  const meta = pageMetadata(data,status);
  template ||= readFile(path.join(process.cwd(),'dist','index.html'),'utf8');
  let html = applyMetadata(await template,meta).replace('property="og:type" content="website"',`property="og:type" content="${data.post ? 'article' : 'website'}"`);
  html = html.replace(/<script type="application\/ld\+json" data-seo-schema="true">[\s\S]*?<\/script>/, '');
  const content = renderToStaticMarkup(<><header className="absolute top-0 w-full bg-white p-5 shadow"><nav aria-label="Primary navigation" className="mx-auto flex max-w-6xl gap-6"><a href="/" className="font-bold">Sikander Arts</a><a href="/services">Services</a><a href="/blog">Blog</a><a href="/contact">Contact</a></nav></header><main><BlogContent data={data} status={status} /></main></>);
  html = html.replace(/<div id="root">[\s\S]*?<\/div>/, () => `<div id="root">${content}</div>`);
  return html.replace('</head>',() => `<script type="application/ld+json" data-blog-schema="true">${scriptJson(meta.schema)}</script></head>`).replace('</body>',() => `<script>window.__BLOG_DATA__=${scriptJson({key,data,status})}</script></body>`);
}

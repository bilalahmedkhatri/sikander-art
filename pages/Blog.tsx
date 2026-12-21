import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import BlogContent from '../components/blog/BlogContent.js';
import { type BlogData, pageMetadata } from '../components/blog/model.js';

type Initial = { key: string; data: BlogData; status: number };
declare global { interface Window { __BLOG_DATA__?: Initial } }
export default function Blog() {
  const location = useLocation();
  const key = location.pathname + location.search;
  const initial = typeof window !== 'undefined' && window.__BLOG_DATA__?.key === key ? window.__BLOG_DATA__ : undefined;
  const [state, setState] = useState<Initial | undefined>(initial);
  useEffect(() => {
    if (window.__BLOG_DATA__?.key === key) { setState(window.__BLOG_DATA__); delete window.__BLOG_DATA__; return; }
    const controller = new AbortController();
    const query = new URLSearchParams(location.search);
    const slug = location.pathname.slice('/blog/'.length);
    if (location.pathname !== '/blog') query.set('slug', decodeURIComponent(slug));
    query.delete('view'); query.delete('sitemap');
    setState(undefined);
    fetch('/api/blog?' + query, {signal:controller.signal}).then(async response => {
      const data = await response.json();
      setState({key,data,status:response.status});
    }).catch(error => { if (error.name !== 'AbortError') setState({key,data:{},status:503}); });
    return () => controller.abort();
  }, [key, location.pathname, location.search]);
  useEffect(() => {
    if (!state || state.key !== key) return;
    const meta = pageMetadata(state.data,state.status);
    document.title = meta.title;
    for (const [selector,content] of Object.entries({'name:description':meta.description,'name:robots':meta.robots,'property:og:title':meta.title,'property:og:description':meta.description,'property:og:url':meta.url,'property:og:image':meta.image,'property:og:type':state.data.post ? 'article':'website','name:twitter:title':meta.title,'name:twitter:description':meta.description,'name:twitter:image':meta.image})) {
      const [attribute,name] = selector.split(':');
      document.head.querySelector(`meta[${attribute}="${name}"]`)?.setAttribute('content',content);
    }
    document.head.querySelector('link[rel="canonical"]')?.setAttribute('href',meta.url);
    let schema = document.head.querySelector('script[data-blog-schema]');
    if (!schema) { schema=document.createElement('script');schema.setAttribute('type','application/ld+json');schema.setAttribute('data-blog-schema','true');document.head.appendChild(schema); }
    schema.textContent=JSON.stringify(meta.schema);
    return () => { schema?.remove(); };
  }, [state,key]);
  if (!state || state.key !== key) return <section className="mx-auto min-h-[65vh] max-w-6xl px-5 pt-36"><p role="status">Loading painting guides…</p></section>;
  return <BlogContent data={state.data} status={state.status} />;
}

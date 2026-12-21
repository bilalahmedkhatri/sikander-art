import React from 'react';
import BlogDocument from './BlogDocument.js';
import {BlogImage} from './BlogImage.js';
import { type BlogData, type Asset, type ImageDetails, blogUrl, mediaUrl, safeLink, imageDetails } from './model.js';

export default function BlogContent({ data, status = 200 }: { data: BlogData; status?: number }) {
  const post = data.post;
  if (status >= 400) return <section className="mx-auto min-h-[60vh] max-w-4xl px-5 pb-24 pt-36"><h1 className="mb-6 font-serif text-4xl font-bold">{status === 404 ? 'Article not found' : 'Blog temporarily unavailable'}</h1><p className="mb-7">{status === 404 ? 'This article is not available.' : 'Please try again shortly.'}</p><a className="text-secondary underline" href="/blog">Back to the blog</a></section>;
  if (post) return <article className="mx-auto max-w-4xl px-5 pb-24 pt-32">
    <a href="/blog" className="text-secondary underline">Back to all guides</a>
    <p className="mt-8 text-sm font-semibold text-secondary">{post.category_name}</p>
    <h1 className="mt-3 font-serif text-4xl font-black leading-tight md:text-5xl">{post.title}</h1>
    <p className="mt-6 text-lg leading-8 text-gray-600">{post.excerpt}</p>
    <div className="my-7 flex items-center gap-4">{mediaUrl(post.author_avatar_url) && <img src={mediaUrl(post.author_avatar_url)} alt={post.author_name} width="56" height="56" className="h-14 w-14 rounded-full object-cover" />}<div><p className="font-semibold">{post.author_name} {post.creator_verified && <span aria-label="Verified creator" title="Verified creator" className="text-secondary">✓</span>}</p><p className="text-sm text-gray-600">{post.author_designation}</p><time dateTime={new Date(post.published_at).toISOString()} className="text-sm text-gray-500">{new Date(post.published_at).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})}</time></div></div>
    {post.cover && <BlogImage asset={post.cover} details={imageDetails(post,post.cover)} featured />}
    <BlogDocument document={post.content_json} assets={post.assets || []} imageDetails={post.blog_details_json?.content_images || []} />
    {post.author_description && <aside aria-label="About the author" className="mt-12 rounded-2xl bg-slate-50 p-6"><h2 className="mb-3 text-xl font-bold">About {post.author_name}</h2><p className="whitespace-pre-line leading-7 text-gray-600">{post.author_description}</p></aside>}
  </article>;
  const page = data.page || 1, category = data.category || '';
  return <section className="mx-auto min-h-[70vh] max-w-6xl px-5 pb-24 pt-32">
    <p className="font-semibold text-secondary">Sikander Arts Blog</p><h1 className="mt-3 font-serif text-4xl font-black md:text-5xl">Painting Advice &amp; Project Guides</h1><p className="mt-5 max-w-2xl leading-8 text-gray-600">Practical advice on painting, waterproofing and finishing your home or commercial space in Karachi.</p>
    <form method="get" action="/blog" className="my-9 flex flex-wrap items-end gap-3"><div><label htmlFor="blog-category" className="mb-2 block font-semibold">Category</label><select id="blog-category" name="category" defaultValue={category} key={category} className="max-w-full rounded-lg border border-gray-300 bg-white p-3"><option value="">All categories</option>{(data.categories || []).map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></div><button className="rounded-lg bg-secondary px-6 py-3 font-semibold text-white" type="submit">Apply filter</button>{category && <a className="px-3 py-3 text-secondary underline" href="/blog">Clear filter</a>}</form>
    {!data.posts?.length ? <p role="status" className="rounded-xl bg-slate-50 p-8">{category ? 'No published guides in this category yet.' : 'New painting guides are on the way. Please check back soon.'}</p> : <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">{data.posts.map(p => <article key={p.id} className="overflow-hidden rounded-2xl border border-gray-200"><a href={'/blog/'+encodeURIComponent(p.slug)}>{p.cover && mediaUrl(p.cover.public_url) && <img src={mediaUrl(p.cover.public_url)} alt={p.cover.alt_text || ''} loading="lazy" className="aspect-video w-full object-cover" />}<div className="p-6"><p className="text-sm text-secondary">{p.category_name}</p><h2 className="my-3 font-serif text-2xl font-bold">{p.title}</h2><p className="leading-7 text-gray-600">{p.excerpt}</p><span className="mt-5 inline-block font-semibold text-secondary">Read guide →</span></div></a></article>)}</div>}
    {(page > 1 || data.hasNext) && <nav aria-label="Blog pagination" className="mt-10 flex items-center gap-6">{page > 1 && <a className="text-secondary underline" href={blogUrl(page-1,category)}>Previous</a>}<span>Page {page}</span>{data.hasNext && <a className="text-secondary underline" href={blogUrl(page+1,category)}>Next</a>}</nav>}
  </section>;
}

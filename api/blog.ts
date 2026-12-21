import { getPublishedPost, listPublishedPosts, listPublishedSlugs } from '../server/blog.js';
import { blogHtml } from '../server/blog-html.js';
import type { BlogData } from '../components/blog/model.js';

const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export async function handler(request: Request) {
  const url = new URL(request.url);
  const html = url.searchParams.get('view') === 'html';
  // Rewrite query parameters are server-only; bootstrap matches the public URL.
  const publicQuery = new URLSearchParams(url.search); publicQuery.delete('view'); publicQuery.delete('slug'); publicQuery.delete('sitemap');
  const slug = url.searchParams.get('slug');
  const key = (slug ? '/blog/'+encodeURIComponent(slug) : '/blog') + (publicQuery.size ? '?'+publicQuery : '');
  const respond = async (data: BlogData, status: number) => new Response(html ? await blogHtml(data,status,key) : JSON.stringify(data), {status,headers:{...headers,'Content-Type':html ? 'text/html; charset=utf-8':'application/json; charset=utf-8',...(status === 503 ? {'Retry-After':'60'} : {})}});
  if (!['GET','HEAD'].includes(request.method)) return new Response(JSON.stringify({error:'Method not allowed'}),{status:405,headers:{...headers,'Content-Type':'application/json',Allow:'GET, HEAD'}});
  try {
    let response: Response;
    if (url.searchParams.get('sitemap') === '1') {
      const slugs = await listPublishedSlugs();
      const entries = slugs.filter(p => slugPattern.test(p.slug)).map(p => `<url><loc>https://sikanderart.com/blog/${encodeURIComponent(p.slug)}</loc><lastmod>${new Date(p.updated_at).toISOString()}</lastmod></url>`).join('');
      response = new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://sikanderart.com/blog</loc></url>${entries}</urlset>`,{headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
    } else if (slug !== null) {
      if (!slugPattern.test(slug) || slug.length > 200) response = await respond({error:'Article not found'},404);
      else { const post = await getPublishedPost(slug); response = await respond(post ? {post} : {error:'Article not found'},post ? 200 : 404); }
    } else {
      const rawPage = url.searchParams.get('page') || '1';
      const page = Number(rawPage), category = url.searchParams.get('category') || '';
      if (!/^\d+$/.test(rawPage) || !Number.isSafeInteger(page) || page < 1 || page > 10000 || category.length > 160 || (category && !slugPattern.test(category))) response = await respond({error:'Invalid blog filter'},400);
      else {
        const listing = await listPublishedPosts(page,category);
        const unknown = !!category && !listing.categories.some(c => c.slug === category);
        response = await respond(listing,unknown ? 404 : 200);
      }
    }
    return request.method === 'HEAD' ? new Response(null,{status:response.status,headers:response.headers}) : response;
  } catch {
    const response = await respond({error:'Blog temporarily unavailable'},503);
    return request.method === 'HEAD' ? new Response(null,{status:503,headers:response.headers}) : response;
  }
}
export default { fetch: handler };

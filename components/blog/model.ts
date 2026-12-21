export type Attribution = { credit?: string; sourceUrl?: string; license?: string; licenseUrl?: string };
export type ImageDetails = { asset_id?: number; url?: string; alt_text?: string; attribution?: Attribution };
export type Asset = { id: number; public_url: string; media_type: string; alt_text: string; caption: string | null; width: number | null; height: number | null };
export type Category = { id: number; name: string; slug: string };
export type Post = {
  id: number; slug: string; title: string; excerpt: string; locale: string;
  category_name: string | null; category_slug: string | null;
  published_at: string | Date; updated_at: string | Date;
  author_name: string; author_designation: string | null; author_avatar_url: string | null;
  author_description: string | null; creator_verified: boolean;
  cover: Asset | null; assets?: Asset[]; content_json?: unknown; content_schema_version: number;
  metadata_json: Record<string, unknown>;
  blog_details_json: { featured_image?: ImageDetails; content_images?: ImageDetails[]; seo?: { seo_title?: string; meta_description?: string } };
};
export type BlogData = { posts?: Post[]; post?: Post; categories?: Category[]; category?: string; page?: number; hasNext?: boolean; error?: string };
export function safeLink(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048 || /[\\\x00-\x20]/.test(value)) return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try { const u = new URL(value); return ['https:', 'mailto:', 'tel:'].includes(u.protocol) && !u.username && !u.password ? u.href : null; } catch { return null; }
}
export function mediaUrl(value: unknown): string | undefined {
  const url = safeLink(value);
  return url?.startsWith('https://') && !/\.svg(?:[?#]|$)/i.test(url) ? url : undefined;
}
export function blogUrl(page = 1, category = '') {
  const q = new URLSearchParams();
  if (category) q.set('category', category);
  if (page > 1) q.set('page', String(page));
  return '/blog' + (q.size ? '?' + q : '');
}
export function imageDetails(post: Post, asset: Asset): ImageDetails | undefined {
  const details = post.blog_details_json || {};
  return [details.featured_image, ...(details.content_images || []), post.metadata_json?.cover_image as ImageDetails]
    .find(item => item?.asset_id === asset.id);
}
export function pageMetadata(data: BlogData, status: number) {
  const post = data.post;
  const url = 'https://sikanderart.com' + (post ? '/blog/' + encodeURIComponent(post.slug) : blogUrl(data.page, data.category));
  const title = status === 404 ? 'Article not found | Sikander Arts' : status >= 500 ? 'Blog temporarily unavailable | Sikander Arts' : post ? (post.blog_details_json?.seo?.seo_title || String(post.metadata_json?.seo_title || post.title)) + ' | Sikander Arts' : 'Painting Advice & Project Guides | Sikander Arts';
  const description = post?.blog_details_json?.seo?.meta_description || String(post?.metadata_json?.meta_description || post?.excerpt || 'Painting advice, surface preparation, waterproofing and finishing guides from Sikander Arts in Karachi.');
  const image = mediaUrl(post?.cover?.public_url) || 'https://sikanderart.com/logo.png';
  const schema = post ? { '@context':'https://schema.org', '@type':'BlogPosting', headline:post.title, description, mainEntityOfPage:url, datePublished:post.published_at, dateModified:post.updated_at, inLanguage:post.locale, image, author:{'@type':'Person',name:post.author_name,jobTitle:post.author_designation || undefined,image:mediaUrl(post.author_avatar_url)}, publisher:{'@type':'Organization',name:'Sikander Arts',url:'https://sikanderart.com'} } : {'@context':'https://schema.org','@type':'Blog',name:title,url};
  return {title,description,url,image,robots:status >= 400 ? 'noindex, follow' : 'index, follow',schema};
}

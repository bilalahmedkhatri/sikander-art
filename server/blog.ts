import postgres from 'postgres';
import type { Post as BlogPost, Category } from '../components/blog/model.js';

type BlogSql = ReturnType<typeof postgres>;
type BlogTransaction = postgres.TransactionSql;
type Asset = { id: number; public_url: string; media_type: string; alt_text: string; caption: string | null; width: number | null; height: number | null };
type BlogGlobal = typeof globalThis & { __sikanderArtBlogSql?: BlogSql };
const state = globalThis as BlogGlobal;

export class BlogUnavailableError extends Error {
  constructor(readonly code = 'DATABASE_UNAVAILABLE') {
    super('Blog content is temporarily unavailable.');
    this.name = 'BlogUnavailableError';
  }
}

function database(): BlogSql {
  if (state.__sikanderArtBlogSql) return state.__sikanderArtBlogSql;
  const connection = (process.env.BLOG_DATABASE_URL || process.env.DATABASE_URL)?.trim();
  if (!connection) throw new BlogUnavailableError('DATABASE_URL_MISSING');
  try {
    const url = new URL(connection);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) throw new Error();
    const pooled = /pooler|pgbouncer|-pooler/i.test(url.hostname) || url.port === '6543';
    state.__sikanderArtBlogSql = postgres(connection, {
      prepare: false, max: pooled ? 3 : 5, connect_timeout: 5, idle_timeout: 20, max_lifetime: 300,
      ssl: process.env.DATABASE_SSL === 'disable' ? false : 'verify-full',
      connection: { application_name: 'sikanderart-blog-reader' }, onnotice: () => { },
    });
    return state.__sikanderArtBlogSql;
  } catch {
    throw new BlogUnavailableError('DATABASE_URL_INVALID');
  }
}

export async function readQuery<T>(query: (sql: BlogTransaction) => Promise<T>): Promise<T> {
  try {
    return await database().begin('read only', async sql => {
      await sql.unsafe("SET LOCAL statement_timeout = '8s'");
      await sql.unsafe("SET LOCAL lock_timeout = '2s'");
      return query(sql);
    }) as T;
  } catch (error) {
    if (error instanceof BlogUnavailableError) throw error;
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    throw new BlogUnavailableError(typeof code === 'string' && /^[A-Z0-9_]{2,40}$/.test(code) ? code : undefined);
  }
}

function contentMedia(value: unknown): {urls:string[];ids:number[]} {
  const urls = new Set<string>();
  const ids = new Set<number>();
  const stack: unknown[] = [value];
  let visited=0;
  while (stack.length && ++visited <= 8000) {
    const node = stack.pop();
    if (!node || typeof node !== 'object' || Array.isArray(node)) continue;
    const record = node as Record<string, unknown>;
    if (['image', 'audio','customImage','customAudio','customVideo','customFileAttachment'].includes(String(record.type)) && record.attrs && typeof record.attrs === 'object') {
      const src = (record.attrs as Record<string, unknown>).src;
      const id = (record.attrs as Record<string, unknown>).asset_id;
      if (typeof src === 'string' && src.length <= 2048) urls.add(src);
      if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ids.add(id);
    }
    if (Array.isArray(record.content)) stack.push(...record.content.slice(0, 8000));
  }
  return {urls:[...urls].slice(0,100),ids:[...ids].slice(0,100)};
}

export async function listPublishedPosts(requestedPage: number, category = '') {
  const page = Number.isSafeInteger(requestedPage) ? Math.min(10000, Math.max(1, requestedPage)) : 1;
  const pageSize = 12;
  return readQuery(async sql => {
  const categories = await sql.unsafe<Category[]>('SELECT id,name,slug FROM public.blog_categories ORDER BY name,id');
  const rows = await sql.unsafe<BlogPost[]>(
    'SELECT p.id, p.locale, p.title, p.slug, p.excerpt, p.published_at, c.name AS category_name, ' +
    'CASE WHEN a.id IS NULL THEN NULL ELSE jsonb_build_object(' +
    '\'id\', a.id, \'public_url\', a.public_url, \'media_type\', a.media_type, \'alt_text\', a.alt_text, ' +
    '\'caption\', a.caption, \'width\', a.width, \'height\', a.height) END AS cover ' +
    'FROM public.blog_posts p LEFT JOIN public.blog_categories c ON c.id = p.category_id ' +
    'LEFT JOIN public.blog_assets a ON a.id = p.cover_asset_id ' +
    'WHERE p.status = $1 AND p.locale = $2 AND p.published_at <= now() AND ($5 = \'\' OR c.slug = $5) ORDER BY p.published_at DESC, p.id DESC LIMIT $3 OFFSET $4',
    ['published', 'en', pageSize + 1, (page - 1) * pageSize, category],
  );
  return { posts: rows.slice(0, pageSize), categories, category, page, hasNext: rows.length > pageSize && page < 10000 };
  });
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  return readQuery(async sql => {
    const rows = await sql.unsafe<BlogPost[]>(
      'SELECT p.id, p.locale, p.title, p.slug, p.excerpt, p.content_json, p.content_schema_version, ' +
      'p.metadata_json, p.blog_details_json, COALESCE(cr.name,p.author_name) AS author_name, COALESCE(cr.role,p.author_designation) AS author_designation, COALESCE(cr.avatar,p.author_avatar_url) AS author_avatar_url, COALESCE(cr.bio,p.author_description) AS author_description, COALESCE(cr.verified,false) AS creator_verified, p.published_at, p.updated_at, ' +
      'c.name AS category_name, CASE WHEN a.id IS NULL THEN NULL ELSE jsonb_build_object(' +
      '\'id\', a.id, \'public_url\', a.public_url, \'media_type\', a.media_type, \'alt_text\', a.alt_text, ' +
      '\'caption\', a.caption, \'width\', a.width, \'height\', a.height) END AS cover ' +
      'FROM public.blog_posts p LEFT JOIN public.blog_categories c ON c.id = p.category_id ' +
      'LEFT JOIN public.blog_assets a ON a.id = p.cover_asset_id LEFT JOIN public.creators cr ON cr.id = p.creator_id ' +
      'WHERE p.status = $1 AND p.locale = $2 AND p.published_at <= now() AND p.slug = $3 LIMIT 1',
      ['published', 'en', slug],
    );
    const post = rows[0];
    if (!post || !post.content_json || typeof post.content_json !== 'object' ||
      (post.content_json as Record<string, unknown>).type !== 'doc' || post.content_schema_version !== 1) return null;
    const {urls,ids} = contentMedia(post.content_json);
    const assets = urls.length || ids.length ? await sql.unsafe<Asset[]>(
      'SELECT id, public_url, media_type, alt_text, caption, width, height FROM public.blog_assets WHERE public_url = ANY($1::text[]) OR id = ANY($2::integer[])',
      [urls,ids],
    ) : [];
    return { ...post, assets };
  });
}

export async function listPublishedSlugs() {
  return readQuery(async sql => sql.unsafe<{ slug: string; updated_at: Date }[]>(
    'SELECT slug, updated_at FROM public.blog_posts WHERE status = $1 AND locale = $2 AND published_at <= now() ORDER BY published_at DESC, id DESC LIMIT 45000',
    ['published', 'en'],
  ));
}

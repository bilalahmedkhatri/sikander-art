# SikanderArt database blog

SikanderArt uses its own Neon database and Vercel Node function. Its existing central dashboard publisher writes posts, media references and editorial details to the same database. The website never calls the central backend to read articles.

## Runtime configuration

Set **BLOG_DATABASE_URL** as a sensitive server-only production environment variable in the `sikander-art` Vercel project, using the existing SikanderArt PostgreSQL URL. `DATABASE_URL` is a legacy fallback. TLS certificate verification is enabled. Never use a `VITE_` variable for credentials.

The reader uses bounded read-only transactions, parameterized queries and a small connection pool. Database failures return a sanitized HTTP 503 with no-store and Retry-After. Draft, archived, future-dated and non-English posts are excluded from public responses.

## Existing database adoption

`database/complete-blog.sql` reproduces the shared blog schema through `blog_0004`, including V1.1 `blog_details_json`, uploader references, author biographies and the restricted creator foreign key. It intentionally does not recreate or seed the existing `creators` or `blog_categories` tables.

Run `npm run db:blog:check` first: it runs the migration inside a rolled-back transaction. `npm run db:blog:apply` commits after the creator and category fingerprints match. Unexpected partial schemas are refused. Subsequent runs validate the adopted revision and leave data unchanged. Migrations never run on startup or HTTP requests. Back up and inspect any later schema change separately.

Existing creator/category IDs, rows, uniqueness, RLS and sequences remain intact. New posts/assets have RLS enabled, matching the other applications; the established database owner publisher/reader can access them. If deploying a separate non-owner reader role, grant only SELECT and add the appropriate SELECT policies.

## Public routes

- `/blog`: server-rendered listing, all DB category options and pagination (12 posts).
- `/blog?category=interior-painting`: category filter, with a visible empty state.
- `/blog/:slug`: article body, registered media, author, biography, canonical, social metadata and BlogPosting JSON-LD in the initial HTML. Missing/unpublished articles return HTTP 404.
- `/api/blog`: JSON listing; accepts `page`, `category` or `slug`.
- `/blog-sitemap.xml`: published article sitemap, advertised in robots.txt.

Vite also bundles the server renderer into dist-ssr; the Vercel Node adapter includes that bundle and the built HTML shell. The build tests the compiled production entry point before deployment. Existing static routes retain their original routing. Client navigation reuses server-provided blog data and refreshes metadata. Uploaded images, avatars, audio, video and file attachments use registered public URLs directly; B2 images are not proxied through Next.js. Standard Tiptap nodes, custom uploaded media, tables and per-image alt text/attribution are supported without executing stored HTML.

Publishing remains in the existing dashboard, using SikanderArt's existing creator and categories. No sample articles are seeded into production.

## Verification

`npm run lint`, `npm run build`, `npm run test:seo`, `npm run test:calculator`, `npm run test:blog`.

With BLOG_DATABASE_URL set, the blog suite additionally inserts negative-ID fixtures in a transaction, exercises actual SQL, creator joins, category filtering, pagination, public/draft/future visibility and HTML rendering, then rolls back every fixture. Positive sequences and production content remain unchanged.

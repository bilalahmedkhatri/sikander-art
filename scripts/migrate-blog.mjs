import postgres from 'postgres';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const connection = process.env.BLOG_DATABASE_URL || process.env.DATABASE_URL;
if (!connection) throw new Error('Set server-only BLOG_DATABASE_URL.');
const write = process.argv.includes('--apply');
const sql = postgres(connection,{ssl:'verify-full',prepare:false,max:1,connect_timeout:20,onnotice:()=>{}});
const hash = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const snapshot = async tx => ({creators:hash(await tx`SELECT * FROM public.creators ORDER BY id`),categories:hash(await tx`SELECT * FROM public.blog_categories ORDER BY id`)});
try {
  const report = await sql.begin(async tx => {
    await tx.unsafe("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='30s'");
    await tx`SELECT pg_advisory_xact_lock(hashtext('ai-gateway-blog-schema'))`;
    await tx.unsafe('LOCK TABLE public.creators,public.blog_categories IN SHARE ROW EXCLUSIVE MODE');
    const before = await snapshot(tx);
    const tables = (await tx`SELECT tablename FROM pg_tables WHERE schemaname='public'`).map(row=>row.tablename).sort();
    if (tables.includes('blog_schema_version')) {
      const revisions = await tx`SELECT version_num FROM public.blog_schema_version`;
      if (revisions.length !== 1 || revisions[0].version_num !== 'blog_0004') throw new Error('Unexpected existing revision; inspect before migrating.');
    } else {
      if (JSON.stringify(tables) !== JSON.stringify(['blog_categories','creators'])) throw new Error('Unexpected partial schema; inspect before migrating.');
      await tx.unsafe(await readFile(new URL('../database/complete-blog.sql',import.meta.url),'utf8'));
    }
    // Check the reader/writer columns and FKs before accepting the adoption.
    await tx`SELECT p.creator_id,p.blog_details_json,p.author_description,a.uploaded_by_membership_id
      FROM public.blog_posts p LEFT JOIN public.blog_assets a ON a.id=p.cover_asset_id LIMIT 0`;
    const after = await snapshot(tx);
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Preservation check failed; transaction rolled back.');
    const counts = {creators:Number((await tx`SELECT count(*) FROM public.creators`)[0].count),categories:Number((await tx`SELECT count(*) FROM public.blog_categories`)[0].count),posts:Number((await tx`SELECT count(*) FROM public.blog_posts`)[0].count)};
    const result={revision:'blog_0004',v11:true,existing_data_preserved:true,before,after,counts,applied:write};
    if (!write) { const error=new Error('DRY_RUN');error.report=result;throw error; }
    return result;
  });
  console.log(JSON.stringify(report,null,2));
} catch(error) {
  if(error.report) console.log(JSON.stringify(error.report,null,2));
  else { console.error('Blog migration failed; transaction rolled back.',error.code || error.name);process.exitCode=1; }
} finally { await sql.end(); }

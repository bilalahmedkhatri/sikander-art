import {handler} from '../dist-ssr/blog-handler.js';
export default async function blog(req,res) {
 const url=new URL(req.url,'https://sikanderart.com');
 for(const [key,value] of Object.entries(req.query || {})) if(typeof value==='string') url.searchParams.set(key,value);
 if(url.pathname==='/blog'||url.pathname.startsWith('/blog/')) {url.searchParams.set('view','html');if(url.pathname.startsWith('/blog/'))url.searchParams.set('slug',decodeURIComponent(url.pathname.slice(6)));}
 if(url.pathname==='/blog-sitemap.xml')url.searchParams.set('sitemap','1');
 const response=await handler(new Request(url,{method:req.method}));
 res.statusCode=response.status;for(const [key,value] of response.headers)res.setHeader(key,value);
 res.end(Buffer.from(await response.arrayBuffer()));
}

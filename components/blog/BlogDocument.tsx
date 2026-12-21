import React, { Fragment, type ReactNode } from 'react';

import {BlogImage} from './BlogImage.js';
import {mediaUrl,safeLink,type ImageDetails,type Asset} from './model.js';
type Node = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: Node[] };
function youtubeId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    let id: string | null = null;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    else if (['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)) id = url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).pop() || null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
function inline(node: Node, key: string): ReactNode {
  if (node.type === 'hardBreak') return <br key={key} />;
  if (node.type !== 'text' || typeof node.text !== 'string') return null;
  let content: ReactNode = node.text;
  for (const mark of node.marks || []) {
    if (mark.type === 'bold') content = <strong key={key + '-b'}>{content}</strong>;
    else if (mark.type === 'italic') content = <em key={key + '-i'}>{content}</em>;
    else if (mark.type === 'underline') content = <u key={key + '-u'}>{content}</u>;
    else if (mark.type === 'strike') content = <s key={key + '-s'}>{content}</s>;
    else if (mark.type === 'code') content = <code key={key + '-c'} className="rounded bg-slate-100 px-1 py-0.5">{content}</code>;
    else if (mark.type === 'link') {
      const href = safeLink(mark.attrs?.href);
      if (href) content = <a key={key + '-a'} href={href} rel={href.startsWith('http') ? 'noopener noreferrer' : undefined} className="text-secondary underline underline-offset-4">{content}</a>;
    }
  }
  return <Fragment key={key}>{content}</Fragment>;
}

export default function BlogDocument({ document, assets, imageDetails = [] }: { document: unknown; assets: Asset[]; imageDetails?: ImageDetails[] }) {
  if (!document || typeof document !== 'object' || (document as Node).type !== 'doc') return <p>Article content is unavailable.</p>;
  const allowedAssets = new Map(assets.map(asset => [asset.public_url, asset]));
  let visited = 0;
  const render = (node: Node, key: string, depth = 0): ReactNode => {
    if (!node || typeof node !== "object" || depth > 64 || ++visited > 8000) return null;
    const children = (Array.isArray(node.content) ? node.content : []).map((child, index) => render(child, key + '-' + index, depth + 1));
    const attrs = node.attrs || {};
    switch (node.type) {
      case 'doc': return <Fragment key={key}>{children}</Fragment>;
      case 'text': case 'hardBreak': return inline(node, key);
      case 'paragraph': return <p key={key} className="mb-5 leading-8 text-gray-700">{children}</p>;
      case 'heading': {
        const level = Number(attrs.level);
        const className = 'mb-5 mt-9 font-serif font-black text-gray-900 ' + (level < 3 ? 'text-2xl' : 'text-xl');
        if (level <= 2) return <h2 key={key} className={className}>{children}</h2>;
        const Heading = ('h'+Math.min(6,Math.max(3,level || 3))) as 'h3'|'h4'|'h5'|'h6';
        return <Heading key={key} className={className}>{children}</Heading>;
      }
      case 'bulletList': return <ul key={key} className="mb-6 list-disc space-y-2 pl-7 text-gray-700">{children}</ul>;
      case 'orderedList': return <ol key={key} type={['1','a','A','i','I'].includes(String(attrs.type)) ? attrs.type as '1'|'a'|'A'|'i'|'I' : '1'} start={Number(attrs.start) || 1} className="mb-6 space-y-2 pl-7 text-gray-700" style={{listStyleType:attrs.type === 'a' ? 'lower-alpha' : attrs.type === 'A' ? 'upper-alpha' : attrs.type === 'i' ? 'lower-roman' : attrs.type === 'I' ? 'upper-roman' : 'decimal'}}>{children}</ol>;
      case 'listItem': return <li key={key}>{children}</li>;
      case 'blockquote': return <blockquote key={key} className="my-7 border-l-4 border-secondary pl-5 italic text-gray-600">{children}</blockquote>;
      case 'codeBlock': return <pre key={key} className="my-6 overflow-x-auto rounded-2xl bg-slate-900 p-5 text-sm text-white"><code>{children}</code></pre>;
      case 'horizontalRule': return <hr key={key} className="my-8 border-gray-200" />;
      case 'image': case 'audio': case 'customImage': case 'customAudio': case 'customVideo': case 'customFileAttachment': {
        const src = typeof attrs.src === 'string' ? attrs.src : '';
        const asset = typeof attrs.asset_id === 'number' ? assets.find(asset=>asset.id===attrs.asset_id) : allowedAssets.get(src);
        if (!asset && node.type === 'customVideo' && !attrs.asset_id) {
          const id=youtubeId(src);return id ? <iframe key={key} title="Embedded video" src={'https://www.youtube-nocookie.com/embed/'+id} loading="lazy" allowFullScreen className="my-8 aspect-video w-full rounded-2xl" /> : null;
        }
        if (!asset || !mediaUrl(asset.public_url) || asset.media_type === 'image/svg+xml') return null;
        const kind=node.type.toLowerCase();
        if (kind.includes('audio')) return asset.media_type.startsWith('audio/') ? <figure key={key} className="my-7"><audio controls preload="metadata" src={asset.public_url} className="w-full" />{asset.caption && <figcaption className="mt-2 text-sm text-gray-500">{asset.caption}</figcaption>}</figure> : null;
        if (kind.includes('video')) return asset.media_type.startsWith('video/') ? <figure key={key} className="my-7"><video controls preload="metadata" src={asset.public_url} className="w-full rounded-2xl" />{asset.caption && <figcaption>{asset.caption}</figcaption>}</figure> : null;
        if (kind.includes('fileattachment')) return <p key={key} className="my-6"><a href={asset.public_url} target="_blank" rel="noopener noreferrer" className="text-secondary underline">{typeof attrs.fileName === 'string' ? attrs.fileName : 'Download attachment'}</a></p>;
        if (!asset.media_type.startsWith('image/')) return null;
        return <BlogImage key={key} asset={asset} details={imageDetails.find(item => item.asset_id === asset.id) || {alt_text: typeof attrs.alt === 'string' ? attrs.alt : asset.alt_text}} />;
      }
      case 'youtube': {
        const id = youtubeId(attrs.src);
        return id ? <div key={key} className="my-8 aspect-video overflow-hidden rounded-2xl"><iframe title="Embedded video" src={'https://www.youtube-nocookie.com/embed/' + id} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen className="h-full w-full" /></div> : null;
      }
      case 'table': return <div key={key} className="my-7 overflow-x-auto"><table className="w-full border-collapse"><tbody>{children}</tbody></table></div>;
      case 'tableRow': return <tr key={key}>{children}</tr>;
      case 'tableCell': return <td key={key} colSpan={Number(attrs.colspan) || 1} rowSpan={Number(attrs.rowspan) || 1} className="border border-gray-200 px-3 py-2">{children}</td>;
      case 'tableHeader': return <th key={key} colSpan={Number(attrs.colspan) || 1} rowSpan={Number(attrs.rowspan) || 1} className="border border-gray-200 bg-slate-50 px-3 py-2 text-left font-bold">{children}</th>;
      default: return null;
    }
  };
  return <>{render(document as Node, 'doc')}</>;
}

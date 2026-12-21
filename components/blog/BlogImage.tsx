import React from 'react';
import {type Asset,type ImageDetails,mediaUrl,safeLink} from './model.js';
export function BlogImage({ asset, details, featured = false }: { asset: Asset; details?: ImageDetails; featured?: boolean }) {
  const src = mediaUrl(asset.public_url);
  if (!src || !asset.media_type.startsWith('image/') || asset.media_type === 'image/svg+xml') return null;
  const credit = details?.attribution;
  const source = safeLink(credit?.sourceUrl), license = safeLink(credit?.licenseUrl);
  return <figure className="my-7"><img src={src} alt={details?.alt_text || asset.alt_text || ''} width={asset.width || undefined} height={asset.height || undefined} loading={featured ? 'eager' : 'lazy'} className="mx-auto max-h-[680px] w-full rounded-2xl object-contain" />
    {(asset.caption || credit?.credit || credit?.license) && <figcaption className="mt-3 text-sm text-gray-500">{asset.caption && <span>{asset.caption} </span>}{credit?.credit && <span>Photo: {source ? <a className="underline" href={source} rel="noopener noreferrer">{credit.credit}</a> : credit.credit}. </span>}{credit?.license && <span>{license ? <a className="underline" href={license} rel="noopener noreferrer">{credit.license}</a> : credit.license}</span>}</figcaption>}
  </figure>;
}

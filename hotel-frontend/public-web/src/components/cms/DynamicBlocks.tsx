"use client";
import { useTranslations } from 'next-intl';

import { useState } from "react";
import type { DynamicBlock } from "@/features/cms/public-cms";

export function DynamicBlocks({ blocks }: { blocks: DynamicBlock[] }) {
  const t = useTranslations('common');
  const [expanded, setExpanded] = useState<string | null>(null);
  return <>
    {blocks.map((block) => {
      const className = `dynamic-block font-${block.fontFamily.toLowerCase()} size-${block.fontSize.toLowerCase()} color-${block.color.toLowerCase()} align-${block.alignment.toLowerCase()}`;
      return <section className={className} key={block.id}>
        {block.type === "TEXT" && <p className="dynamic-text">{block.text}</p>}
        {block.type === "IMAGE" && block.mediaUrl && <>
          <button type="button" className="dynamic-image-button"
            onClick={() => setExpanded(block.mediaUrl)} aria-label={`${t('cms.zoomImage')}: ${block.alt || block.caption || t('cms.image')}`}>
            {/* CMS media is served through the authenticated-safe public media endpoint. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={block.mediaUrl} alt={block.alt || ""} />
          </button>
          {block.caption && <p className="dynamic-caption">{block.caption}</p>}
        </>}
        {block.type === "VIDEO" && block.mediaUrl && <>
          <video src={block.mediaUrl} controls preload="metadata" className="dynamic-video" />
          {block.caption && <p className="dynamic-caption">{block.caption}</p>}
        </>}
      </section>;
    })}
    {expanded && <div className="dynamic-lightbox" role="dialog" aria-label={t('cms.imagePreview')}
      onClick={() => setExpanded(null)}>
      <button type="button" onClick={() => setExpanded(null)} aria-label={t('cms.closePreview')}>×</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={expanded} alt={t('cms.previewAlt')} />
    </div>}
  </>;
}

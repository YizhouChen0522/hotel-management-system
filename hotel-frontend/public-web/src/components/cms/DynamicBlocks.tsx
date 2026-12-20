"use client";

import { useState } from "react";
import type { DynamicBlock } from "@/features/cms/public-cms";

export function DynamicBlocks({ blocks }: { blocks: DynamicBlock[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return <>
    {blocks.map((block) => {
      const className = `dynamic-block font-${block.fontFamily.toLowerCase()} size-${block.fontSize.toLowerCase()} color-${block.color.toLowerCase()} align-${block.alignment.toLowerCase()}`;
      return <section className={className} key={block.id}>
        {block.type === "TEXT" && <p className="dynamic-text">{block.text}</p>}
        {block.type === "IMAGE" && block.mediaUrl && <>
          <button type="button" className="dynamic-image-button"
            onClick={() => setExpanded(block.mediaUrl)} aria-label={`放大图片：${block.alt || block.caption || "图片"}`}>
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
    {expanded && <div className="dynamic-lightbox" role="dialog" aria-label="图片预览"
      onClick={() => setExpanded(null)}>
      <button type="button" onClick={() => setExpanded(null)} aria-label="关闭图片预览">×</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={expanded} alt="放大预览" />
    </div>}
  </>;
}

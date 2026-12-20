import { useEffect, useMemo, useState } from 'react'
import { Puck, type Config, type Data } from '@puckeditor/core'
import '@puckeditor/core/puck.css'
import { MediaPicker } from './MediaPicker'
import { BlockOrderControls } from './BlockOrderControls'
import { resolveApiUrl } from '../../lib/api/client'
import { readSession } from '../../lib/auth/session'
import type { BuilderBlock, BuilderTheme } from '../../types/cms-builder'
import './builder.css'

type StyleProps = {
  fontFamily: BuilderBlock['fontFamily']
  fontSize: BuilderBlock['fontSize']
  color: BuilderBlock['color']
  alignment: BuilderBlock['alignment']
}
type TextProps = StyleProps & { text: string }
type ImageProps = StyleProps & { mediaId: number; alt: string; caption: string }
type VideoProps = StyleProps & { mediaId: number; caption: string }
type BlockProps = StyleProps & { text: string; mediaId: number; alt: string; caption: string }

const styleFields = {
  fontFamily: { type: 'select', options: [{ label: '无衬线', value: 'SANS' }, { label: '衬线', value: 'SERIF' }] },
  fontSize: { type: 'select', options: [
    { label: '小', value: 'SMALL' }, { label: '普通', value: 'NORMAL' },
    { label: '大', value: 'LARGE' }, { label: '主标题', value: 'HERO' },
  ] },
  color: { type: 'select', options: [
    { label: '默认', value: 'DEFAULT' }, { label: '柔和', value: 'MUTED' },
    { label: '强调', value: 'ACCENT' },
  ] },
  alignment: { type: 'select', options: [
    { label: '左对齐', value: 'LEFT' }, { label: '居中', value: 'CENTER' },
    { label: '右对齐', value: 'RIGHT' },
  ] },
} as const

const defaults: BlockProps = {
  text: '', mediaId: 0, alt: '', caption: '',
  fontFamily: 'SANS', fontSize: 'NORMAL', color: 'DEFAULT', alignment: 'LEFT',
}

function ProtectedMedia({ id, type, alt }: { id: number; type: 'IMAGE' | 'VIDEO'; alt: string }) {
  const [source, setSource] = useState('')
  useEffect(() => {
    if (!id) return
    let active = true
    let objectUrl = ''
    const token = readSession()?.token
    fetch(resolveApiUrl(`/api/admin/cms/builder/media/${id}/preview`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((response) => {
      if (!response.ok) throw new Error('媒体预览不可用')
      return response.blob()
    }).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setSource(objectUrl)
      else URL.revokeObjectURL(objectUrl)
    }).catch(() => { if (active) setSource('') })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])
  if (!id) return <p className="builder-media-placeholder">从右侧选择素材</p>
  if (!source) return <p className="builder-media-placeholder">正在加载素材…</p>
  return type === 'IMAGE'
    ? <img className="builder-image" src={source} alt={alt} />
    : <video className="builder-video" src={source} controls />
}

function blockClass(props: BlockProps) {
  return `builder-block font-${props.fontFamily.toLowerCase()} size-${props.fontSize.toLowerCase()} color-${props.color.toLowerCase()} align-${props.alignment.toLowerCase()}`
}

export function BuilderBlockView({ block }: { block: BuilderBlock }) {
  const props: BlockProps = {
    text: block.text || '', mediaId: block.mediaId || 0, alt: block.alt || '',
    caption: block.caption || '', fontFamily: block.fontFamily,
    fontSize: block.fontSize, color: block.color, alignment: block.alignment,
  }
  return <div className={blockClass(props)}>
    {block.type === 'TEXT' ? <p className="builder-text">{props.text}</p> : <>
      <ProtectedMedia id={props.mediaId} type={block.type} alt={props.alt} />
      {props.caption && <p className="builder-caption">{props.caption}</p>}
    </>}
  </div>
}

function createConfig(): Config<{ Text: TextProps; Image: ImageProps; Video: VideoProps }> {
  const mediaField = (type: 'IMAGE' | 'VIDEO') => ({
    type: 'custom' as const,
    render: ({ value, onChange }: { value: number; onChange: (value: number) => void }) =>
      <MediaPicker allowed={[type]} value={value ? [value] : []}
        onChange={(ids) => onChange(ids[0] || 0)} />,
  })
  return {
    root: {
      render: ({ children }) => <div className="builder-canvas-root">{children}</div>,
    },
    components: {
      Text: {
        label: '文字', defaultProps: { ...defaults, text: '输入正文' },
        fields: { text: { type: 'textarea' }, ...styleFields },
        render: (props) => <div className={blockClass({ ...defaults, ...props })}><p className="builder-text">{props.text}</p></div>,
      },
      Image: {
        label: '图片', defaultProps: { ...defaults },
        fields: { mediaId: mediaField('IMAGE'), alt: { type: 'text' },
          caption: { type: 'text' }, ...styleFields },
        render: (props) => <div className={blockClass({ ...defaults, ...props })}>
          <ProtectedMedia id={props.mediaId} type="IMAGE" alt={props.alt} />
          {props.caption && <p className="builder-caption">{props.caption}</p>}
        </div>,
      },
      Video: {
        label: '视频', defaultProps: { ...defaults },
        fields: { mediaId: mediaField('VIDEO'), caption: { type: 'text' },
          ...styleFields },
        render: (props) => <div className={blockClass({ ...defaults, ...props })}>
          <ProtectedMedia id={props.mediaId} type="VIDEO" alt="" />
          {props.caption && <p className="builder-caption">{props.caption}</p>}
        </div>,
      },
    },
  }
}

function toData(blocks: BuilderBlock[]): Data {
  return {
    root: { props: {} },
    content: blocks.map((block) => ({
      type: block.type === 'TEXT' ? 'Text' : block.type === 'IMAGE' ? 'Image' : 'Video',
      props: {
        id: block.id,
        text: block.text || '', mediaId: block.mediaId || 0,
        alt: block.alt || '', caption: block.caption || '',
        fontFamily: block.fontFamily, fontSize: block.fontSize,
        color: block.color, alignment: block.alignment,
      },
    })),
  }
}

function fromData(data: Data): BuilderBlock[] {
  return data.content.map((item) => {
    const props = item.props as BlockProps & { id?: string }
    return {
      id: props.id?.startsWith('builder-') ? props.id : `builder-${props.id || crypto.randomUUID()}`,
      type: item.type === 'Text' ? 'TEXT' : item.type === 'Image' ? 'IMAGE' : 'VIDEO',
      text: item.type === 'Text' ? props.text : null,
      mediaId: item.type === 'Text' ? null : Number(props.mediaId) || null,
      alt: item.type === 'Image' ? props.alt : null,
      caption: item.type === 'Text' ? null : props.caption,
      fontFamily: props.fontFamily, fontSize: props.fontSize,
      color: props.color, alignment: props.alignment,
    }
  })
}

export function BuilderCanvas({ blocks, theme, onChange }: {
  blocks: BuilderBlock[]
  theme: BuilderTheme
  onChange: (blocks: BuilderBlock[]) => void
}) {
  const config = useMemo(() => createConfig(), [])
  const data = useMemo(() => toData(blocks), [blocks])
  return <div className={`builder-editor theme-${theme.toLowerCase()}`}>
    <BlockOrderControls blocks={blocks} onChange={onChange} />
    <Puck key={blocks.map((block) => block.id).join('|')} config={config} data={data}
      iframe={{ enabled: false }}
      renderHeaderActions={({ dispatch, state }) => <div className="builder-insert-actions">
        {(['Text', 'Image', 'Video'] as const).map((type) => <button
          key={type}
          type="button"
          onClick={() => dispatch({
            type: 'insert',
            componentType: type,
            destinationZone: 'root:default-zone',
            destinationIndex: state.data.content.length,
          })}
        >添加{type === 'Text' ? '文字' : type === 'Image' ? '图片' : '视频'}</button>)}
      </div>}
      onChange={(next) => onChange(fromData(next))} />
  </div>
}

import { useTranslation } from 'react-i18next'
import { useEffect, useMemo, useState } from 'react'
import { Puck, type Config, type Data } from '@puckeditor/core'
import '@puckeditor/core/puck.css'
import { MediaPicker } from './MediaPicker'
import { BlockOrderControls } from './BlockOrderControls'
import { resolveApiUrl } from '../../lib/api/client'
import { readSession } from '../../lib/auth/session'
import { useLocale } from '../../i18n/useLocale'
import { i18next } from '../../i18n/instance'
import { puckDictionary } from './puck-dictionary'
import type { Locale } from '../../i18n/locale'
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

function styleFields(locale: Locale) {
  const t = (key: string) => i18next.t(key, { ns: 'features.cms.builder_messages', lng: locale })
  return {
  fontFamily: { type: 'select', label: t('pair.fontFamily'), options: [{ label: t("pair.sans"), value: 'SANS' }, { label: t("pair.serif"), value: 'SERIF' }] },
  fontSize: { type: 'select', label: t('pair.fontSize'), options: [
    { label: t("pair.small"), value: 'SMALL' }, { label: t("pair.normal"), value: 'NORMAL' },
    { label: t("pair.large"), value: 'LARGE' }, { label: t("pair.hero"), value: 'HERO' },
  ] },
  color: { type: 'select', label: t('pair.color'), options: [
    { label: t("pair.default"), value: 'DEFAULT' }, { label: t("pair.muted"), value: 'MUTED' },
    { label: t("pair.accent"), value: 'ACCENT' },
  ] },
  alignment: { type: 'select', label: t('pair.alignment'), options: [
    { label: t("pair.left"), value: 'LEFT' }, { label: t("pair.center"), value: 'CENTER' },
    { label: t("pair.right"), value: 'RIGHT' },
  ] },
} as const
}

const defaults: BlockProps = {
  text: '', mediaId: 0, alt: '', caption: '',
  fontFamily: 'SANS', fontSize: 'NORMAL', color: 'DEFAULT', alignment: 'LEFT',
}

function ProtectedMedia({ id, type, alt }: { id: number; type: 'IMAGE' | 'VIDEO'; alt: string }) {
  const t = useTranslation('features.cms.builder_messages').t
  const [source, setSource] = useState('')
  useEffect(() => {
    if (!id) return
    let active = true
    let objectUrl = ''
    const token = readSession()?.token
    fetch(resolveApiUrl(`/api/admin/cms/builder/media/${id}/preview`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((response) => {
      if (!response.ok) throw new Error('Media preview unavailable')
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
  if (!id) return <p className="builder-media-placeholder">{t("pair.chooseMedia")}</p>
  if (!source) return <p className="builder-media-placeholder">{t("pair.loadingMedia")}</p>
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

function createConfig(locale: Locale): Config<{ Text: TextProps; Image: ImageProps; Video: VideoProps }> {
  const t = (key: string) => i18next.t(key, { ns: 'features.cms.builder_messages', lng: locale })
  const mediaField = (type: 'IMAGE' | 'VIDEO') => ({
    type: 'custom' as const,
    label: t('pair.mediaId'),
    render: ({ value, onChange }: { value: number; onChange: (value: number) => void }) =>
      <MediaPicker allowed={[type]} value={value ? [value] : []}
        onChange={(ids) => onChange(ids[0] || 0)} />,
  })
  return {
    root: {
      fields: {
        title: { type: 'text', label: t('pair.title') },
      },
      render: ({ children }) => <div className="builder-canvas-root">{children}</div>,
    },
    components: {
      Text: {
        label: t("pair.text"), defaultProps: { ...defaults, text: '' },
        fields: { text: { type: 'textarea', label: t("pair.enterBody") }, ...styleFields(locale) },
        render: (props) => <div className={blockClass({ ...defaults, ...props })}><p className="builder-text">{props.text}</p></div>,
      },
      Image: {
        label: t("pair.image"), defaultProps: { ...defaults },
        fields: { mediaId: mediaField('IMAGE'), alt: { type: 'text', label: t('pair.imageDescription') },
          caption: { type: 'text', label: t('pair.caption') }, ...styleFields(locale) },
        render: (props) => <div className={blockClass({ ...defaults, ...props })}>
          <ProtectedMedia id={props.mediaId} type="IMAGE" alt={props.alt} />
          {props.caption && <p className="builder-caption">{props.caption}</p>}
        </div>,
      },
      Video: {
        label: t("pair.video"), defaultProps: { ...defaults },
        fields: { mediaId: mediaField('VIDEO'), caption: { type: 'text', label: t('pair.caption') },
          ...styleFields(locale) },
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
  const { locale } = useLocale()
  const t = useTranslation('features.cms.builder_messages').t
  const config = useMemo(() => createConfig(locale), [locale])
  const data = useMemo(() => toData(blocks), [blocks])
  return <div className={`builder-editor theme-${theme.toLowerCase()}`}>
    <BlockOrderControls blocks={blocks} onChange={onChange} />
    <Puck key={`${locale}:${blocks.map((block) => block.id).join('|')}`} config={config} data={data}
      iframe={{ enabled: false }}
      dictionary={puckDictionary(locale)}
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
        >{t("pair.add")} {t(`pair.${type === 'Text' ? 'text' : type === 'Image' ? 'image' : 'video'}`)}</button>)}
      </div>}
      onChange={(next) => onChange(fromData(next))} />
  </div>
}

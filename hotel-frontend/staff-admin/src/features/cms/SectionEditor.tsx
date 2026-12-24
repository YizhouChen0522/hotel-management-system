import { i18next } from '../../i18n/instance'
import { useLocale } from '../../i18n/useLocale'
import { displayError } from '../../i18n/error-display'

import { useState, type FormEvent } from 'react'
import type { CmsSection, SectionWriteRequest } from '../../types/cms'
import { MediaPicker } from './MediaPicker'

const types = ['TEXT', 'IMAGE', 'VIDEO', 'GALLERY', 'CTA', 'HERO', 'PROMOTION_LIST'] as const

function objectPayload(raw?: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function mediaIds(payload: Record<string, unknown>) {
  if (Array.isArray(payload.mediaIds)) {
    return payload.mediaIds.filter((id): id is number => typeof id === 'number')
  }
  return typeof payload.mediaId === 'number' ? [payload.mediaId] : []
}

export function SectionEditor({
  section,
  nextOrder,
  onSave,
  onCancel,
}: {
  section?: CmsSection
  nextOrder: number
  onSave: (request: SectionWriteRequest) => Promise<void>
  onCancel: () => void
}) {
  const { locale } = useLocale()
  const l = (value: string) => i18next.t(value, { ns: 'i18n.remaining_page_copy', lng: locale })
  const initial = objectPayload(section?.payload)
  const [sectionType, setType] = useState(section?.sectionType || 'TEXT')
  const [title, setTitle] = useState(text(initial.title))
  const [body, setBody] = useState(
    text(initial.body) || text(initial.subtitle) || text(initial.description),
  )
  const [caption, setCaption] = useState(text(initial.caption))
  const [alt, setAlt] = useState(text(initial.alt))
  const [label, setLabel] = useState(text(initial.label))
  const [href, setHref] = useState(text(initial.href))
  const [selectedMedia, setSelectedMedia] = useState<number[]>(mediaIds(initial))
  const [advanced, setAdvanced] = useState(false)
  const [raw, setRaw] = useState(section?.payload || '{}')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const needsImage = sectionType === 'IMAGE' || sectionType === 'GALLERY'
  const needsVideo = sectionType === 'VIDEO'
  const hero = sectionType === 'HERO'

  function payload() {
    if (advanced) {
      JSON.parse(raw)
      return raw
    }
    switch (sectionType) {
      case 'HERO':
        return JSON.stringify({ title, subtitle: body, ...(selectedMedia[0] ? { mediaId: selectedMedia[0] } : {}) })
      case 'TEXT':
        return JSON.stringify({ title, body })
      case 'CTA':
        return JSON.stringify({ title, description: body, label, href })
      case 'IMAGE':
        return JSON.stringify({ mediaId: selectedMedia[0], alt, caption })
      case 'VIDEO':
        return JSON.stringify({ mediaId: selectedMedia[0], title })
      case 'GALLERY':
        return JSON.stringify({ title, mediaIds: selectedMedia })
      case 'PROMOTION_LIST':
        return JSON.stringify({ title })
      default:
        return raw
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const key = section?.sectionKey || `${sectionType.toLowerCase()}-${Date.now().toString(36)}`
      await onSave({
        sectionKey: key,
        sectionType,
        sortOrder: section?.sortOrder ?? nextOrder,
        payload: payload(),
        visibility: section?.visibility || 'PUBLIC',
        expectedVersion: section?.version ?? 0,
      })
    } catch (cause) {
      setError(displayError(cause, l("copy.save.failed"), locale))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel block-editor" onSubmit={submit}>
      <div className="panel-heading">
        <div>
          <h3>{l(section ? "copy.edit.content.block" : "copy.add.content.block")}</h3>
          <p>{l("copy.choose.a.content.type.and.enter.what.visitors.will.see")}</p>
        </div>
        <button type="button" className="text-button" onClick={() => setAdvanced(!advanced)}>
          {l(advanced ? "copy.back.to.normal.editor" : "copy.advanced.json")}
        </button>
      </div>

      <label>
        {l("copy.content.type")}
        <select value={sectionType} disabled={Boolean(section)} onChange={(event) => setType(event.target.value)}>
          {types.map((value) => (
            <option value={value} key={value}>
              {i18next.t(`cms.sectionType.${value}`, { ns: 'common', lng: locale })}
            </option>
          ))}
        </select>
      </label>

      {advanced ? (
        <label>
          {l("copy.structured.content")}
          <textarea rows={10} required value={raw} onChange={(event) => setRaw(event.target.value)} />
        </label>
      ) : (
        <>
          {['VIDEO', 'GALLERY', 'PROMOTION_LIST'].includes(sectionType) && (
            <label>
              {l("copy.title")}
              <input value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
          )}
          {(sectionType === 'TEXT' || sectionType === 'CTA' || hero) && (
            <>
              <label>
                {l("copy.title")}
                <input value={title} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <label>
                {l(sectionType === 'TEXT' ? "copy.body.text" : "copy.caption")}
                <textarea rows={6} value={body} onChange={(event) => setBody(event.target.value)} />
              </label>
            </>
          )}
          {sectionType === 'CTA' && (
            <div className="form-grid compact-grid">
              <label>{l("copy.button.text")}<input value={label} onChange={(event) => setLabel(event.target.value)} /></label>
              <label>{l("copy.link.url")}<input placeholder="/booking" value={href} onChange={(event) => setHref(event.target.value)} /></label>
            </div>
          )}
          {(needsImage || needsVideo || hero) && (
            <>
              <label>
                {i18next.t('cms.chooseMedia', {
                  ns: 'common',
                  lng: locale,
                  type: l(needsVideo ? "copy.video" : hero ? "copy.image.or.video" : "copy.image"),
                })}
              </label>
              <MediaPicker
                allowed={needsVideo ? ['VIDEO'] : hero ? ['IMAGE', 'VIDEO'] : ['IMAGE']}
                multiple={sectionType === 'GALLERY'}
                value={selectedMedia}
                onChange={setSelectedMedia}
              />
            </>
          )}
          {sectionType === 'IMAGE' && (
            <div className="form-grid compact-grid">
              <label>{l("copy.image.caption")}<input value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
              <label>{l("copy.alt.text")}<input value={alt} onChange={(event) => setAlt(event.target.value)} /></label>
            </div>
          )}
        </>
      )}

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{l(busy ? "copy.saving" : "copy.save.content.block")}</button>
        <button type="button" onClick={onCancel}>{l("copy.cancel")}</button>
      </div>
    </form>
  )
}

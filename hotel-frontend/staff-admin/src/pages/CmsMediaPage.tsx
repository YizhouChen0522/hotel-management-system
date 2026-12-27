import { i18next } from '../i18n/instance'
import { useLocale } from '../i18n/useLocale'

/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
import { useEffect, useState, type FormEvent } from 'react'
import { archiveMedia, listMedia, uploadMedia } from '../features/cms/cms-api'
import { CmsMediaThumbnail, CmsMediaVideo } from '../features/cms/MediaPicker'
import { ApiError } from '../lib/api/client'
import type { CmsMedia, MediaType } from '../types/cms'

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

export function CmsMediaPage() {
  const { locale } = useLocale()
  const l = (value: string) => i18next.t(value, { ns: 'i18n.remaining_page_copy', lng: locale })
  const assetTypeLabel = (value: string) => {
    const key = ({ IMAGE: 'label.image', VIDEO: 'label.video', MODEL_3D: 'label.model3dCode' } as Record<string, string>)[value]
    if (key) return i18next.t(key, { ns: 'common', lng: locale })
    if (import.meta.env.DEV) console.warn(`Unmapped media type: ${value}`)
    return i18next.t('enum.unknown', { ns: 'common', lng: locale, value })
  }
  const [items, setItems] = useState<CmsMedia[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [type, setType] = useState<MediaType>('IMAGE')
  const [pendingArchiveId, setPendingArchiveId] = useState<number | null>(null)

  const load = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await listMedia(page, 20)
      setItems(response.items)
      setTotal(response.total)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : l("copy.could.not.load"))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void load()
  }, [page])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('file') as HTMLInputElement
    if (!input.files?.[0]) {
      setError(l("copy.choose.a.file"))
      return
    }

    setBusy(true)
    setError('')
    try {
      await uploadMedia(type, input.files[0])
      input.value = ''
      await load()
    } catch (uploadError) {
      setError(uploadError instanceof ApiError ? uploadError.message : l("copy.upload.failed"))
    } finally {
      setBusy(false)
    }
  }

  async function confirmArchive(id: number) {
    setBusy(true)
    setError('')
    try {
      await archiveMedia(id)
      setPendingArchiveId(null)
      await load()
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : l("copy.archive.failed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="kicker">{i18next.t('decor.publicWebsite', { ns: 'common', lng: locale })}</p>
          <h2>{l("copy.media.library")}</h2>
          <p>{l("copy.upload.media.here.then.select.it.directly.in.the.page.editor")}</p>
        </div>
      </div>

      <form className="panel form-grid" onSubmit={submit}>
        <label>
          {l("copy.media.type")}
          <select value={type} onChange={(event) => setType(event.target.value as MediaType)}>
            <option value="IMAGE">{i18next.t('label.image', { ns: 'common', lng: locale })}</option>
            <option value="VIDEO">{i18next.t('label.video', { ns: 'common', lng: locale })}</option>
            <option value="MODEL_3D">{i18next.t('label.model3dCode', { ns: 'common', lng: locale })}</option>
          </select>
        </label>
        <label>
          {l("copy.local.file")}
          <input
            name="file"
            type="file"
            accept={
              type === 'IMAGE'
                ? 'image/jpeg,image/png,image/webp'
                : type === 'VIDEO'
                  ? 'video/mp4,video/webm'
                  : '.glb,.gltf'
            }
          />
        </label>
        <button disabled={busy}>{l(busy ? "copy.uploading" : "copy.upload.media")}</button>
      </form>

      {error && <p className="error-banner">{error}</p>}
      {busy && !items.length ? (
        <p className="state-card">{l("copy.loading")}</p>
      ) : !items.length ? (
        <p className="empty-state">{l("copy.no.media.yet")}</p>
      ) : (
        <div className="media-grid">
          {items.map((media) => (
            <article className="panel" key={media.id}>
              {media.assetType === 'IMAGE' ? (
                <CmsMediaThumbnail media={media} />
              ) : media.assetType === 'VIDEO' ? (
                <CmsMediaVideo media={media} />
              ) : (
                <div className="media-placeholder">{i18next.t('label.model3d', { ns: 'common', lng: locale })}</div>
              )}
              <h3>{media.originalFilename}</h3>
              <p>{i18next.t('label.mediaId', { ns: 'common', lng: locale })} #{media.id} · {assetTypeLabel(media.assetType)}</p>
              <p>{formatSize(media.sizeBytes)} · {i18next.t(media.status === 'ACTIVE' ? 'status.active' : media.status === 'ARCHIVED' ? 'status.archived' : 'enum.unknown', { ns: 'common', value: media.status })}</p>
              {media.status === 'ACTIVE' && pendingArchiveId !== media.id && (
                <button className="danger-button" onClick={() => setPendingArchiveId(media.id)}>
                  {l("copy.archive.media")}
                </button>
              )}
              {pendingArchiveId === media.id && (
                <div className="inline-confirm" role="alert">
                  <p>{l("copy.published.content.may.prevent.archiving.archive.this.media")}</p>
                  <button disabled={busy} onClick={() => void confirmArchive(media.id)}>
                    {l("copy.confirm.archive")}
                  </button>
                  <button disabled={busy} onClick={() => setPendingArchiveId(null)}>
                    {l("copy.cancel")}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <div className="pager">
        <button disabled={page === 1} onClick={() => setPage((current) => current - 1)}>
          {l("copy.previous")}
        </button>
        <span>{i18next.t('list.mediaPage', { ns: 'common', lng: locale, page, count: total })}</span>
        <button disabled={page * 20 >= total} onClick={() => setPage((current) => current + 1)}>
          {l("copy.next")}
        </button>
      </div>
    </section>
  )
}

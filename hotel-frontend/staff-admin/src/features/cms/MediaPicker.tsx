import { useCallback, useEffect, useMemo, useState } from 'react'
import { listMedia, uploadMedia } from './cms-api'
import { resolveApiUrl } from '../../lib/api/client'
import { readSession } from '../../lib/auth/session'
import type { CmsMedia, MediaType } from '../../types/cms'
import { useLocale } from '../../i18n/useLocale'
import { useBuilderText } from './builder-messages'

type Props = {
  allowed: MediaType[]
  multiple?: boolean
  value: number[]
  onChange: (ids: number[]) => void
}

export function MediaPicker({ allowed, multiple = false, value, onChange }: Props) {
  const { locale } = useLocale()
  const t = useBuilderText()
  const [items, setItems] = useState<CmsMedia[]>([])
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  const allowedKey = allowed.join(',')
  const allowedTypes = useMemo(() => allowedKey.split(',') as MediaType[], [allowedKey])

  const load = useCallback(async () => {
    try {
      const response = await listMedia(1, 100)
      setItems(response.items.filter((item) => item.status === 'ACTIVE' && allowedTypes.includes(item.assetType)))
      setError('')
    } catch (cause) {
      setError(locale === 'en' ? t('mediaLoadFailed') : cause instanceof Error ? cause.message : t('mediaLoadFailed'))
    }
  }, [allowedTypes, locale, t])

  useEffect(() => {
    let active = true
    listMedia(1, 100)
      .then((response) => {
        if (!active) return
        setItems(response.items.filter((item) => item.status === 'ACTIVE' && allowedTypes.includes(item.assetType)))
        setError('')
      })
      .catch((cause: unknown) => {
        if (active) setError(locale === 'en' ? t('mediaLoadFailed') : cause instanceof Error ? cause.message : t('mediaLoadFailed'))
      })
    return () => {
      active = false
    }
  }, [allowedTypes, locale, t])

  async function upload(file: File) {
    const assetType = allowed[0]
    setUploading(true)
    setError('')
    try {
      const media = await uploadMedia(assetType, file)
      await load()
      onChange(multiple ? [...value, media.id] : [media.id])
    } catch (cause) {
      setError(locale === 'en' ? t('uploadFailed') : cause instanceof Error ? cause.message : t('uploadFailed'))
    } finally {
      setUploading(false)
    }
  }

  function toggle(id: number) {
    if (!multiple) {
      onChange([id])
      return
    }
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id])
  }

  return (
    <div className="media-picker">
      <div className="media-picker-grid">
        {items.map((item) => (
          <button
            type="button"
            className={value.includes(item.id) ? 'media-choice selected' : 'media-choice'}
            key={item.id}
            onClick={() => toggle(item.id)}
          >
            {item.assetType === 'IMAGE' ? (
              <CmsMediaThumbnail media={item} />
            ) : (
              <span>{item.assetType}</span>
            )}
            <small>{item.originalFilename}</small>
          </button>
        ))}
      </div>
      {!items.length && <p className="empty-state">{t('noMedia')}</p>}
      <label className="compact-upload">
        {uploading ? t('uploading') : t('upload')}
        <input
          type="file"
          disabled={uploading}
          accept={allowed.includes('IMAGE') ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm'}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void upload(file)
          }}
        />
      </label>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

export function CmsMediaThumbnail({ media }: { media: CmsMedia }) {
  const t = useBuilderText()
  const [source, setSource] = useState('')
  useEffect(() => {
    if (media.status !== 'ACTIVE') return
    let active = true
    let objectUrl = ''
    const token = readSession()?.token
    fetch(resolveApiUrl(`/api/admin/cms/builder/media/${media.id}/preview`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((response) => {
      if (!response.ok) throw new Error('Thumbnail unavailable')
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
  }, [media.id, media.status])
  if (media.status !== 'ACTIVE') return <span>{t('archived')}</span>
  return source ? <img src={source} alt={media.originalFilename} /> : <span>{t('loadingImage')}</span>
}

export function CmsMediaVideo({ media }: { media: CmsMedia }) {
  const { locale } = useLocale()
  const t = useBuilderText()
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source)
  }, [source])

  async function loadPreview() {
    if (loading || source) return
    setLoading(true)
    setError('')
    try {
      const token = readSession()?.token
      const response = await fetch(resolveApiUrl(`/api/admin/cms/builder/media/${media.id}/preview`), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!response.ok) throw new Error(t('videoUnavailable'))
      setSource(URL.createObjectURL(await response.blob()))
    } catch (cause) {
      setError(locale === 'en' ? t('videoUnavailable') : cause instanceof Error ? cause.message : t('videoUnavailable'))
    } finally {
      setLoading(false)
    }
  }

  if (media.status !== 'ACTIVE') return <div className="media-placeholder">{t('archived')}</div>
  return <div>
    {source ? <video className="media-preview" src={source} controls preload="metadata" />
      : <button type="button" onClick={() => void loadPreview()} disabled={loading}>
        {loading ? t('loadingVideo') : t('play')}
      </button>}
    {error && <p className="error">{error}</p>}
  </div>
}

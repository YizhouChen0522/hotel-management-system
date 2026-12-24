import Image from 'next/image'
import Link from 'next/link'
import { AuthGate } from '@/components/auth/AuthGate'
import type { PublicLocation, PublicPromotion, PublicScene, PublicSection } from '@/types/cms'
import { getTranslations } from 'next-intl/server'

type Payload = Record<string, unknown>

function parse(raw: string): Payload | null {
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Payload : null
  } catch {
    return null
  }
}

const stringValue = (value: unknown) => typeof value === 'string' ? value : null
const stringArray = (value: unknown) => Array.isArray(value)
  ? value.filter((item): item is string => typeof item === 'string')
  : []

function safeTarget(value: string | null) {
  return value && (value.startsWith('/') || /^https?:\/\//.test(value)) ? value : null
}

function Picture({ src, alt, className = 'editorial-image' }: { src: string; alt: string; className?: string }) {
  return <Image src={src} alt={alt} width={1800} height={1100} unoptimized className={className} />
}

function Empty({ type, message }: { type: string; message: string }) {
  return <section className="section-empty">{type} · {message}</section>
}

type Props = {
  section: PublicSection
  promotions?: PublicPromotion[]
  location?: PublicLocation | null
  scenes?: PublicScene[]
}

export async function SectionRenderer({ section, promotions = [], location = null, scenes = [] }: Props) {
  const t = await getTranslations('common')
  const payload = parse(section.payload)
  if (!payload) return <Empty type={section.type} message={t('section.preparing')} />

  switch (section.type) {
    case 'HERO': {
      const mediaUrl = stringValue(payload.mediaUrl)
      const video = payload.mediaType === 'VIDEO'
      return (
        <section className="hero-section">
          {mediaUrl && (video
            ? <video className="hero-media" src={mediaUrl} autoPlay muted loop playsInline />
            : <Picture src={mediaUrl} alt="" className="hero-media" />)}
          <div className="hero-shade" />
          <div className="hero-copy">
            <p className="eyebrow">{t('section.placeKicker')}</p>
            <h1>{stringValue(payload.title) || t('section.heroFallback')}</h1>
            <p>{stringValue(payload.subtitle) || ''}</p>
            <AuthGate label={t('section.explore')} target="/booking" />
          </div>
        </section>
      )
    }
    case 'TEXT':
      return (
        <section className="story-section">
          <p className="eyebrow">{t('section.storyKicker')}</p>
          <h2>{stringValue(payload.title) || ''}</h2>
          <p>{stringValue(payload.body) || ''}</p>
        </section>
      )
    case 'CTA': {
      const target = safeTarget(stringValue(payload.href)) || '/booking'
      const label = stringValue(payload.label) || t('section.learnMore')
      return (
        <section className="cta-section">
          <div>
            <p className="eyebrow">{t('section.discoverKicker')}</p>
            <h2>{stringValue(payload.title) || ''}</h2>
            <p>{stringValue(payload.description) || ''}</p>
          </div>
          {target === '/booking'
            ? <AuthGate label={label} target={target} />
            : <Link className="button-primary" href={target}>{label}</Link>}
        </section>
      )
    }
    case 'IMAGE': {
      const url = stringValue(payload.mediaUrl)
      return url ? (
        <section className="image-section">
          <Picture src={url} alt={stringValue(payload.alt) || ''} />
          {stringValue(payload.caption) && <p>{stringValue(payload.caption)}</p>}
        </section>
      ) : <Empty type={section.type} message={t('section.preparing')} />
    }
    case 'GALLERY': {
      const urls = stringArray(payload.mediaUrls)
      return urls.length ? (
        <section className="gallery-section">
          <div className="section-heading">
            <p className="eyebrow">{t('section.galleryKicker')}</p>
            <h2>{stringValue(payload.title) || t('section.galleryFallback')}</h2>
          </div>
          <div className="gallery-grid">
            {urls.map((url, index) => (
              <Picture key={url} src={url} alt={`${stringValue(payload.alt) || 'Hotel'} ${index + 1}`} />
            ))}
          </div>
        </section>
      ) : <Empty type={section.type} message={t('section.preparing')} />
    }
    case 'VIDEO': {
      const url = stringValue(payload.mediaUrl)
      return url ? (
        <section className="video-section">
          <video src={url} controls playsInline preload="metadata" />
          <div>
            <p className="eyebrow">{t('section.filmKicker')}</p>
            <h2>{stringValue(payload.title) || t('section.videoFallback')}</h2>
          </div>
        </section>
      ) : <Empty type={section.type} message={t('section.preparing')} />
    }
    case 'PROMOTION_LIST':
      return (
        <section className="promotion-section">
          <div className="section-heading">
            <p className="eyebrow">{t('promotions.eyebrow')}</p>
            <h2>{stringValue(payload.title) || t('section.offersFallback')}</h2>
          </div>
          {promotions.length ? (
            <div className="card-grid">
              {promotions.map((promotion) => (
                <article className="content-card" key={promotion.id}>
                  {promotion.coverMediaUrl && <Picture src={promotion.coverMediaUrl} alt={promotion.title} />}
                  <div>
                    <p className="eyebrow">{t('decor.curatedOffer')}</p>
                    <h3>{promotion.title}</h3>
                    <p>{promotion.subtitle || promotion.description}</p>
                    {safeTarget(promotion.ctaTarget) && (
                      <a href={safeTarget(promotion.ctaTarget)!}>{promotion.ctaType || t('section.learnMore')} →</a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="quiet-empty">{t('section.noOffers')}</p>}
        </section>
      )
    case 'ROOM_TYPE_SHOWCASE':
      return (
        <section className="story-section">
          <p className="eyebrow">{t('section.roomsKicker')}</p>
          <h2>{stringValue(payload.title) || t('section.roomsFallback')}</h2>
          <p>{stringValue(payload.description) || t('section.roomsDescription')}</p>
          <Link className="button-primary" href="/rooms">{t('section.browseRooms')}</Link>
        </section>
      )
    case 'LOCATION':
      return location ? (
        <section className="location-section">
          <div>
            <p className="eyebrow">{t('section.locationKicker')}</p>
            <h2>{location.hotelName}</h2>
            <p>{location.address}</p>
            {location.phone && <p>{location.phone}</p>}
            <a
              href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              {t('section.viewLocation')}
            </a>
          </div>
          <div className="coordinate-art">
            <span>{location.latitude}</span><i /><span>{location.longitude}</span>
          </div>
        </section>
      ) : <Empty type={section.type} message={t('section.preparing')} />
    case 'MODEL_SCENE': {
      const selected = typeof payload.sceneId === 'number'
        ? scenes.filter((scene) => scene.id === payload.sceneId)
        : scenes
      return selected.length ? (
        <section className="scene-section">
          <div className="section-heading">
            <p className="eyebrow">{t('section.previewKicker')}</p>
            <h2>{stringValue(payload.title) || t('section.previewFallback')}</h2>
          </div>
          {selected.map((scene) => (
            <article key={scene.id}>
              {scene.previewMediaUrl && <Picture src={scene.previewMediaUrl} alt={scene.name} />}
              <div>
                <h3>{scene.name}</h3>
                <p>{scene.sceneType} · {t('section.orbitPreview')}</p>
                <small>{t('section.sceneNotice')}</small>
              </div>
            </article>
          ))}
        </section>
      ) : <Empty type={section.type} message={t('section.preparing')} />
    }
    case 'CUSTOM_STRUCTURED':
      return (
        <section className="story-section">
          <p className="eyebrow">{t('section.journalKicker')}</p>
          <h2>{stringValue(payload.title) || ''}</h2>
          <p>{stringValue(payload.summary) || stringValue(payload.body) || ''}</p>
          {safeTarget(stringValue(payload.href)) && (
            <a href={safeTarget(stringValue(payload.href))!}>{t('section.readMore')}</a>
          )}
        </section>
      )
    default:
      return <Empty type={section.type} message={t('section.preparing')} />
  }
}

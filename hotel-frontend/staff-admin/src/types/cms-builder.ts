export type BuilderTheme = 'BUSINESS' | 'SPRING' | 'NEW_YEAR'
export type BuilderBlockType = 'TEXT' | 'IMAGE' | 'VIDEO'
export type DetailTitleLocale = 'zh-CN' | 'en'

export interface BuilderBlock {
  id: string
  type: BuilderBlockType
  text: string | null
  mediaId: number | null
  alt: string | null
  caption: string | null
  fontFamily: 'SANS' | 'SERIF'
  fontSize: 'SMALL' | 'NORMAL' | 'LARGE' | 'HERO'
  color: 'DEFAULT' | 'MUTED' | 'ACCENT'
  alignment: 'LEFT' | 'CENTER' | 'RIGHT'
}

export interface BuilderPage {
  id: number
  slug: string
  locale: string
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  title: string
  titleEn: string | null
  detailTitleLocale: DetailTitleLocale
  themeKey: BuilderTheme
  version: number
  visibleFrom: string | null
  visibleUntil: string | null
  publishedAt: string | null
  legacySectionCount: number
  blocks: BuilderBlock[]
}

export interface BuilderVersion {
  id: number
  version: number
  title: string
  titleEn: string | null
  detailTitleLocale: DetailTitleLocale
  status: string
  themeKey: BuilderTheme
  visibleFrom: string | null
  visibleUntil: string | null
  publishedAt: string | null
}

export interface BuilderSummary {
  id: number
  slug: string
  locale: string
  title: string
  titleEn: string | null
  detailTitleLocale: DetailTitleLocale
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  version: number
  published: boolean
  updateTime: string
}

export interface BuilderCreate {
  slug: string
  locale: string
  title: string
  titleEn: string | null
  detailTitleLocale: DetailTitleLocale
  themeKey: BuilderTheme
}

export interface BuilderCreateDraft extends BuilderCreate {
  visibleFrom: string | null
  visibleUntil: string | null
  blocks: BuilderBlock[]
}

export interface BuilderSave {
  title: string
  titleEn: string | null
  detailTitleLocale: DetailTitleLocale
  themeKey: BuilderTheme
  expectedVersion: number
  visibleFrom: string | null
  visibleUntil: string | null
  replaceLegacy: boolean
  blocks: BuilderBlock[]
}

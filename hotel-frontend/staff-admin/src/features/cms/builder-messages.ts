import { useLocale } from '../../i18n/useLocale'
import { useCallback } from 'react'
import type { Locale } from '../../i18n/locale'

const copy = {
  back: ['返回官网内容', 'Back to website content'],
  newDraft: ['新建草稿', 'New draft'],
  newPage: ['新建页面', 'New page'],
  publicUrl: ['公开地址', 'Public URL'],
  edit: ['返回编辑', 'Back to editor'],
  preview: ['真实页面预览', 'Preview page'],
  processing: ['处理中…', 'Processing…'],
  save: ['保存草稿', 'Save draft'],
  publish: ['确认发布', 'Publish'],
  reload: ['重新读取', 'Reload'],
  openExisting: ['打开已有同名页面', 'Open existing page with this slug'],
  unsaved: ['有未保存的修改。请先保存草稿，再发布。', 'You have unsaved changes. Save the draft before publishing.'],
  legacyConfirm: ['我确认替换旧版内容块', 'I confirm replacing the legacy blocks'],
  title: ['页面标题', 'Page title'],
  slug: ['页面地址', 'Page path'],
  theme: ['主题', 'Theme'],
  starts: ['上线时间（酒店时区）', 'Go live (hotel time zone)'],
  ends: ['下线时间（酒店时区）', 'Go offline (hotel time zone)'],
  noBlocks: ['页面还没有内容块。', 'This page has no content blocks yet.'],
  publishConfirm: ['确认发布此版本？', 'Publish this version?'],
  publishExplanation: ['发布会让新版本按设定时间取代旧版。旧版留在版本记录中，草稿修改此前不会影响线上。', 'The new version replaces the current page at the scheduled time. Previous versions remain in history, and draft edits do not affect the live page.'],
  versions: ['版本与发布记录', 'Versions and publication history'],
  publishedAt: ['发布于', 'Published at'],
  unpublish: ['撤回所有已发布版本', 'Unpublish all published versions'],
  business: ['简约商务', 'Business minimal'],
  spring: ['春日绿', 'Spring green'],
  newYear: ['新春红', 'New Year red'],
  text: ['文字', 'Text'],
  image: ['图片', 'Image'],
  video: ['视频', 'Video'],
  add: ['添加', 'Add'],
  chooseMedia: ['从右侧选择素材', 'Choose media on the right'],
  loadingMedia: ['正在加载素材…', 'Loading media…'],
  noMedia: ['还没有可用素材，可在这里直接上传。', 'No media available. Upload a file here.'],
  upload: ['上传新素材', 'Upload media'],
  uploading: ['上传中…', 'Uploading…'],
  archived: ['已归档素材', 'Archived media'],
  loadingImage: ['图片加载中', 'Loading image'],
  loadingVideo: ['正在加载视频…', 'Loading video…'],
  play: ['播放预览', 'Play preview'],
  order: ['区块顺序', 'Block order'],
  orderHelp: ['区块顺序：拖动行排序，或使用上移、下移按钮。', 'Drag a row to reorder blocks, or use the up and down buttons.'],
  up: ['上移', 'Move up'],
  down: ['下移', 'Move down'],
  block: ['区块', 'block'],
  sans: ['无衬线', 'Sans serif'],
  serif: ['衬线', 'Serif'],
  small: ['小', 'Small'],
  normal: ['普通', 'Normal'],
  large: ['大', 'Large'],
  hero: ['主标题', 'Hero'],
  default: ['默认', 'Default'],
  muted: ['柔和', 'Muted'],
  accent: ['强调', 'Accent'],
  left: ['左对齐', 'Left'],
  center: ['居中', 'Center'],
  right: ['右对齐', 'Right'],
  enterBody: ['输入正文', 'Enter text'],
  requestFailed: ['请求失败', 'Request failed'],
  pageMissing: ['页面不存在', 'Page not found'],
  invalidId: ['页面编号无效', 'Invalid page ID'],
  saved: ['草稿已保存。线上页面仍显示上一次发布的版本。', 'Draft saved. The live page still shows the last published version.'],
  published: ['版本已发布；官网按酒店时区的上线和下线时间展示。', 'Version published. The website follows the hotel time zone schedule.'],
  unpublished: ['已撤回该页面所有已发布版本。', 'All published versions of this page have been withdrawn.'],
  conflict: ['请刷新页面，确认其他编辑者的改动。', 'Reload the page to review changes made by another editor.'],
  mediaLoadFailed: ['媒体加载失败', 'Could not load media'],
  uploadFailed: ['上传失败', 'Upload failed'],
  videoUnavailable: ['视频预览不可用', 'Video preview unavailable'],
  draft: ['草稿', 'Draft'],
  publishedStatus: ['已发布', 'Published'],
  withdrawn: ['已撤回', 'Withdrawn'],
} as const

export type BuilderMessageKey = keyof typeof copy

export function builderText(locale: Locale, key: BuilderMessageKey): string {
  return copy[key][locale === 'en' ? 1 : 0]
}

export function useBuilderText() {
  const { locale } = useLocale()
  return useCallback((key: BuilderMessageKey) => builderText(locale, key), [locale])
}

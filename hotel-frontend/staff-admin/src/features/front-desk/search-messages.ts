import { useCallback } from 'react'
import { useLocale } from '../../i18n/useLocale'

const copy = {
  title: ['精确搜索', 'Exact search'],
  intro: ['先选择业务类型，再输入准确的 ID 或房号；数字可能同时属于不同类型。', 'Select a record type, then enter its exact ID or room number. The same number may belong to different types.'],
  type: ['搜索类型', 'Record type'],
  value: ['准确编号', 'Exact ID or number'],
  roomPlaceholder: ['输入完整房号', 'Enter the full room number'],
  idPlaceholder: ['输入完整数字 ID', 'Enter the full numeric ID'],
  searching: ['查询中…', 'Searching…'],
  search: ['查询', 'Search'],
  noAccess: ['当前账号没有前台搜索权限。', 'You do not have permission to search front desk records.'],
  failure: ['搜索失败，请重试。', 'Search failed. Please try again.'],
  noMatch: ['没有找到匹配记录，请核对类型和编号。', 'No matching record. Check the type and ID.'],
  open: ['打开详情', 'Open details'],
} as const

export function useSearchText() {
  const { locale } = useLocale()
  return useCallback((key: keyof typeof copy) => copy[key][locale === 'en' ? 1 : 0], [locale])
}

import { useCallback } from 'react'
import { useLocale } from '../../i18n/useLocale'

const copy = {
  management: ['员工管理', 'Employee management'],
  subtitle: ['账号、角色与在职状态', 'Accounts, roles, and employment status'],
  refresh: ['刷新', 'Refresh'],
  searchName: ['搜索姓名或账号', 'Search name or account'],
  role: ['角色', 'Role'],
  status: ['状态', 'Status'],
  all: ['全部', 'All'],
  search: ['查询', 'Search'],
  loading: ['正在读取员工…', 'Loading employees…'],
  empty: ['没有符合条件的员工。', 'No employees match these filters.'],
  noDepartment: ['未分部门', 'No department'],
  approve: ['审批通过', 'Approve'],
  reject: ['拒绝申请', 'Reject application'],
  disable: ['停用', 'Disable'],
  enable: ['启用', 'Enable'],
  disabled: ['停用', 'Disabled'],
  active: ['在职', 'Active'],
  pending: ['待审批', 'Pending approval'],
  rejected: ['已拒绝', 'Rejected'],
  total: ['共', 'Total'],
  people: ['人', 'people'],
  page: ['第', 'Page'],
  previous: ['上一页', 'Previous'],
  next: ['下一页', 'Next'],
  list: ['员工列表', 'Employee list'],
  employee: ['员工', 'Employee'],
  account: ['账号', 'Account'],
  department: ['部门', 'Department'],
  created: ['创建', 'Created'],
  updated: ['更新', 'Updated'],
  disableEmployee: ['停用员工', 'Disable employee'],
  reenable: ['重新启用', 'Re-enable'],
  auditNotice: ['操作由后端重新检查目标角色与权限，并记录审计。', 'The server rechecks the target role and permissions, and records an audit trail.'],
  loadFailed: ['员工读取失败', 'Could not load employees'],
  detailFailed: ['员工详情读取失败', 'Could not load employee details'],
  actionFailed: ['员工操作失败', 'Employee action failed'],
} as const

export function useEmployeeText() {
  const { locale } = useLocale()
  return useCallback((key: keyof typeof copy) => copy[key][locale === 'en' ? 1 : 0], [locale])
}

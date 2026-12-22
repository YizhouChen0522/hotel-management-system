import type { Locale } from '../../i18n/locale'

const messages: Record<string, [string, string]> = {
  noAccess: ['当前账号没有维修工单读取权限。', 'This account cannot read work orders.'],
  readFailed: ['工单读取失败', 'Could not load work orders'],
  createFailed: ['创建工单失败', 'Could not create work order'],
  title: ['维修工单', 'Work orders'],
  intro: ['查看房间故障，并通过正式任务流程处理。', 'View room issues and handle them through the authorized task workflow.'],
  refresh: ['刷新', 'Refresh'],
  closeForm: ['收起表单', 'Close form'],
  create: ['创建工单', 'Create work order'],
  report: ['报告房间故障', 'Report a room issue'],
  room: ['房间', 'Room'],
  chooseRoom: ['选择房间', 'Select room'],
  priority: ['优先级', 'Priority'],
  low: ['低', 'Low'],
  medium: ['中', 'Medium'],
  high: ['高', 'High'],
  critical: ['紧急', 'Critical'],
  issueTitle: ['问题类型 / 标题', 'Issue type / title'],
  issueExample: ['例如：空调故障', 'For example: air conditioning fault'],
  description: ['问题描述', 'Issue description'],
  blocksRelease: ['阻断放房 / 影响可售', 'Blocks room release / sale'],
  submitting: ['提交中…', 'Submitting…'],
  status: ['状态', 'Status'],
  all: ['全部', 'All'],
  pending: ['待处理', 'Pending'],
  completed: ['已完成', 'Completed'],
  cancelled: ['已取消', 'Cancelled'],
  allRooms: ['全部房间', 'All rooms'],
  assigneeId: ['负责人用户 ID', 'Assignee user ID'],
  userId: ['用户 ID', 'User ID'],
  keyword: ['关键词', 'Search'],
  keywordHint: ['房号 / 类型 / 描述 / 编号', 'Room number / type / description / ID'],
  filter: ['筛选', 'Filter'],
  refreshing: ['正在刷新工单…', 'Refreshing work orders…'],
  loading: ['正在读取工单…', 'Loading work orders…'],
  empty: ['没有符合条件的工单。', 'No work orders match these filters.'],
  assignee: ['负责人', 'Assignee'],
  unassigned: ['待认领/分派', 'Unclaimed / unassigned'],
  created: ['创建', 'Created'],
  updated: ['更新', 'Updated'],
  previous: ['上一页', 'Previous'],
  next: ['下一页', 'Next'],
  noData: ['暂无工单数据。', 'No work order data.'],
}

export type WorkOrderListKey = keyof typeof messages

export function workOrderListText(locale: Locale, key: WorkOrderListKey): string {
  const value = messages[key]
  return value[locale === 'en' ? 1 : 0]
}

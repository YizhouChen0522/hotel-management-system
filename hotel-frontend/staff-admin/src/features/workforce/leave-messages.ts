import type { Locale } from '../../i18n/locale'

const english: Record<string, string> = {
  '草稿': 'Draft', '待审批': 'Pending review', '已批准': 'Approved',
  '已拒绝': 'Rejected', '已取消': 'Cancelled',
  '请假类型读取失败': 'Could not load leave types',
  '请假记录读取失败': 'Could not load leave requests',
  '请假创建失败': 'Could not create leave request',
  '请假操作失败': 'Leave action failed',
  '请假管理': 'Leave management',
  '申请、提交与审批均由后端校验': 'Requests, submissions, and reviews are checked by the server',
  '刷新': 'Refresh', '我的申请': 'My requests', '我的审批队列': 'My review queue',
  '新建请假草稿': 'New leave draft', '类型': 'Type', '请选择': 'Select',
  '开始': 'Start', '结束': 'End', '数量（按类型单位）': 'Amount (in type units)',
  '原因': 'Reason', '附件引用（类型要求时填写）': 'Attachment reference (if required)',
  '保存草稿': 'Save draft', '审批说明（拒绝时必填）': 'Review note (required to reject)',
  '取消原因（取消时必填）': 'Cancellation reason (required)',
  '正在读取请假…': 'Loading leave requests…',
  '没有请假记录。': 'No leave requests.',
  '员工 #': 'Employee #', '审批路线：': 'Approval route: ',
  '尚未提交': 'Not submitted', '审批人：': 'Reviewer: ',
  '待认领': 'Unclaimed', '审批说明：': 'Review note: ',
  '提交审批': 'Submit for review', '取消': 'Cancel', '认领': 'Claim',
  '批准': 'Approve', '拒绝': 'Reject', '上一页': 'Previous', '下一页': 'Next',
}

export function leaveText(locale: Locale, text: string): string {
  return locale === 'en' ? english[text] ?? text : text
}

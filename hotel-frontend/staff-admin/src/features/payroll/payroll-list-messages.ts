import type { Locale } from '../../i18n/locale'

const english: Record<string, string> = {
  '工资批次读取失败': 'Could not load payroll runs',
  '员工搜索失败': 'Could not search employees',
  '工资批次创建失败': 'Could not create payroll run',
  '薪酬版本保存失败': 'Could not save compensation version',
  '工资管理': 'Payroll management',
  '工资金额来自后端计算，未获可信出款证明前保持待发放': 'Payroll amounts come from server calculations. Payment remains pending without trusted disbursement proof.',
  '刷新': 'Refresh', '批次状态': 'Run status', '全部': 'All',
  '正在读取工资批次…': 'Loading payroll runs…',
  '暂无工资批次。': 'No payroll runs.',
  '工资批次 #': 'Payroll run #',
  '创建人 #': 'Created by #',
  '上一页': 'Previous', '下一页': 'Next',
  '创建工资批次': 'Create payroll run',
  '查找员工': 'Find employees', '搜索员工': 'Search employees',
  '周期开始': 'Period start', '周期结束': 'Period end',
  '币种': 'Currency',
  '创建批次': 'Create run',
  '新建薪酬版本': 'New compensation version',
  '请在上方只选择一名员工；后端会验证员工状态及薪酬有效期不重叠。': 'Select exactly one employee above. The server checks employee status and overlapping compensation periods.',
  '计薪方式': 'Pay type', '月薪': 'Monthly', '时薪': 'Hourly',
  '基本月薪': 'Base monthly salary', '每小时费率': 'Hourly rate',
  '生效日期': 'Effective date', '截止日期': 'End date',
  '理由': 'Reason', '保存薪酬版本': 'Save compensation version',
  '待计算': 'Awaiting calculation', '已计算': 'Calculated',
  '已批准 · 待发放': 'Approved · awaiting payment',
  '已发放': 'Paid', '已关闭': 'Closed',
}

export function payrollListText(locale: Locale, text: string): string {
  return locale === 'en' ? english[text] ?? text : text
}

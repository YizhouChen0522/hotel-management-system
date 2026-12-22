import type { Locale } from './locale';

const states: Record<string, [string, string]> = {
  CREATED: ['已创建', 'Created'],
  PENDING: ['待处理', 'Pending'],
  PROCESSING: ['处理中', 'Processing'],
  REQUIRES_ACTION: ['需要继续操作', 'Action required'],
  SUCCEEDED: ['成功', 'Succeeded'],
  FAILED: ['失败', 'Failed'],
  CANCELLED: ['已取消', 'Cancelled'],
  EXPIRED: ['已过期', 'Expired'],
  COMPLETED: ['已完成', 'Completed'],
  OPEN: ['进行中', 'Open'],
  ACTIVE: ['可用', 'Active'],
  FROZEN: ['已冻结', 'Frozen'],
  CLOSED: ['已关闭', 'Closed'],
  SUCCESS: ['成功', 'Successful'],
  REJECTED: ['已拒绝', 'Rejected'],
  CREDIT: ['入账', 'Credit'],
  DEBIT: ['支出', 'Debit'],
  REFUND: ['退款', 'Refund'],
  TOP_UP: ['充值', 'Top-up'],
  CASH: ['现金', 'Cash'],
  CARD: ['银行卡', 'Card'],
  WALLET: ['钱包', 'Wallet'],
};

export function paymentState(value: string, locale: Locale) {
  const pair = states[value];
  return pair ? pair[locale === 'en' ? 1 : 0] : value;
}

import { useEffect, useState } from 'react'
import { getDrawer, getMyShifts, getShift } from './finance-api'
import { readLocale } from '../../i18n/locale'
import { financeDetailText } from './finance-detail-copy'

type CashReadiness = {
  loading: boolean
  shiftId: number | null
  currency: string | null
  expected: number | null
  error: string | null
}

export function useCashPostingReadiness(reload: number, enabled = true): CashReadiness {
  const [state, setState] = useState<CashReadiness>({
    loading: true,
    shiftId: null,
    currency: null,
    expected: null,
    error: null,
  })

  useEffect(() => {
    if (!enabled) return
    let active = true
    getMyShifts(1)
      .then(async (page) => {
        const shift = page.items.find((item) => item.status === 'ACTIVE')
        if (!shift) {
          if (active) setState({ loading: false, shiftId: null, currency: null, expected: null, error: null })
          return
        }
        const [drawer, detail] = await Promise.all([getDrawer(shift.drawerId), getShift(shift.id)])
        if (active) {
          setState({
            loading: false,
            shiftId: shift.id,
            currency: drawer.currency,
            expected: detail.expected,
            error: null,
          })
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setState({
            loading: false,
            shiftId: null,
            currency: null,
            expected: null,
            error: cause instanceof Error
              ? cause.message
              : financeDetailText(readLocale(), '收银班次读取失败'),
          })
        }
      })
    return () => { active = false }
  }, [reload, enabled])

  return state
}

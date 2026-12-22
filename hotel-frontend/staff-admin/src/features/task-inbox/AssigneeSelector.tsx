import { useCallback, useEffect, useState } from 'react'
import { findAssignees } from './task-inbox-api'
import type { TaskAssigneeOption } from '../../types/task-inbox'
import { useLocale } from '../../i18n/useLocale'
import { taskText } from './task-copy'

export function AssigneeSelector({ taskId, value, onChange, disabled }: {
  taskId: number
  value: number | null
  onChange: (id: number | null) => void
  disabled?: boolean
}) {
  const { locale } = useLocale()
  const l = useCallback((value: string) => taskText(locale, value), [locale])
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<TaskAssigneeOption[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      findAssignees(taskId, query, controller.signal)
        .then((items) => { setOptions(items); setError('') })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : l('员工搜索失败'))
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [taskId, query, l])

  return <div className="assignee-selector">
    <label>{l('搜索负责人')}<input value={query} onChange={(event) => { setQuery(event.target.value); onChange(null) }} placeholder={l('姓名或账号')} disabled={disabled} /></label>
    <label>{l('选择员工')}<select value={value ?? ''} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)} disabled={disabled || loading}>
      <option value="">{l(loading ? '搜索中…' : '请选择可分派员工')}</option>
      {options.map((option) => <option key={option.userId} value={option.userId}>{option.displayName} · {option.roleCodes}</option>)}
    </select></label>
    {error && <span className="attention-text" role="alert">{error}</span>}
  </div>
}

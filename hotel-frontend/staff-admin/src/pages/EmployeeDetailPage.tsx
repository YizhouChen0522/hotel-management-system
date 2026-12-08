import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { employee, employeeAction, type Employee } from '../features/workforce/workforce-api'

const statuses: Record<number, string> = { 0: '停用', 1: '在职', 2: '待审批', 3: '已拒绝' }

export function EmployeeDetailPage() {
  const id = Number(useParams().id)
  const [record, setRecord] = useState<Employee | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    employee(id)
      .then((value) => { if (active) { setRecord(value); setError('') } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : '员工详情读取失败') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id, reload])

  async function act(action: 'approve' | 'reject' | 'disable' | 'enable') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await employeeAction(id, action)
      setReload((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '员工操作失败')
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <p><Link to="/hr/employees">← 员工列表</Link></p>
    {loading ? <p>正在读取员工…</p> : error && !record ? <p className="error-banner">{error}</p> : record && <>
      <div className="page-heading"><div><h1>{record.realName || record.username}</h1><p>员工 #{record.id}</p></div><button onClick={() => setReload((value) => value + 1)}>刷新</button></div>
      <div className="form-grid"><p>账号：{record.username}</p><p>状态：{statuses[record.status] || record.status}</p><p>角色：{record.roles}</p><p>部门：{record.departmentName || '未分部门'}</p><p>创建：{record.createTime}</p><p>更新：{record.updateTime}</p></div>
      <div className="actions">
        {record.status === 2 && <><button disabled={busy} onClick={() => void act('approve')}>审批通过</button><button disabled={busy} onClick={() => void act('reject')}>拒绝申请</button></>}
        {record.status === 1 && <button disabled={busy} onClick={() => void act('disable')}>停用员工</button>}
        {record.status === 0 && <button disabled={busy} onClick={() => void act('enable')}>重新启用</button>}
      </div>
      {error && <p className="error-banner" role="alert">{error}</p>}
      <p className="notice">操作由后端重新检查目标角色与权限，并记录审计。</p>
    </>}
  </section>
}

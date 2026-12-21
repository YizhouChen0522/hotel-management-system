export const roomStatuses = [
  { value: '', label: '全部' },
  { value: '1', label: 'AVAILABLE' },
  { value: '2', label: 'BOOKED' },
  { value: '4', label: 'OCCUPIED' },
  { value: '3', label: 'MAINTENANCE' },
  { value: '0', label: 'DISABLED' },
] as const

export function roomStatusLabel(value: number) {
  return roomStatuses.find((status) => status.value === String(value))?.label || `未知状态 ${value}`
}

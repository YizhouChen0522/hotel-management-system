export function hasRoleAccess(roles: string[] | undefined, allowed: string[]): boolean {
  if (!roles || roles.length === 0) return false
  if (roles.includes('HR_ADMIN') && !roles.includes('SUPER_ADMIN') && !allowed.includes('HR_ADMIN')) {
    return false
  }
  return roles.some((role) => allowed.includes(role))
}

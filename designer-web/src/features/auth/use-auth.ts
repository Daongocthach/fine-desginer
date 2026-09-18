import { useContext } from 'react'
import { AuthContext } from '../../app/providers'

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth phải được sử dụng bên trong AppProviders')
  return context
}

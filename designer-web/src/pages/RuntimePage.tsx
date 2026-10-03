import { RuntimeShell } from '@/features/runtime/components/RuntimeShell'

/**
 * Runtime inside the designer app. Deployments normally route `/runtime/*` to
 * the server, which serves the Runtime build of the active release; this
 * route is the fallback when the designer app itself serves the URL.
 */
export default function RuntimePage() {
  return <RuntimeShell designerLogin="route" />
}

import { Spinner } from '@/common/components/ui/spinner'

/** Full-page status shown while the session is being checked (same ground as the sign-in page). */
export function AuthStatusScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center gap-2 bg-page text-pj-body text-muted-foreground">
      <Spinner />
      <p role="status">{message}</p>
    </main>
  )
}

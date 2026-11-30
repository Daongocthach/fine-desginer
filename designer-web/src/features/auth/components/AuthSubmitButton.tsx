import { ArrowRight } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'

interface AuthSubmitButtonProps {
  pending: boolean
  label: string
  pendingLabel: string
}

/** Full-width primary submit of the sign-in / registration cards: arrow when idle, spinner while pending. */
export function AuthSubmitButton({ pending, label, pendingLabel }: AuthSubmitButtonProps) {
  return (
    <Button type="submit" className="mt-1 h-10 w-full text-pj-body" disabled={pending} aria-busy={pending}>
      {pending ? <Spinner /> : null}
      <span>{pending ? pendingLabel : label}</span>
      {pending ? null : <ArrowRight size={16} aria-hidden="true" />}
    </Button>
  )
}

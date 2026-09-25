import { AlertTriangle, FolderKanban, RefreshCw } from 'lucide-react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { ROUTES } from '@/constants/routes'

function getErrorDetails(error: unknown) {
  if (isRouteErrorResponse(error)) {
    return {
      code: String(error.status),
      message: error.statusText || 'Không thể xử lý yêu cầu này.',
    }
  }

  if (error instanceof Error) {
    return {
      code: 'ỨNG DỤNG',
      message: error.message,
    }
  }

  return {
    code: 'KHÔNG XÁC ĐỊNH',
    message: 'Đã xảy ra lỗi không xác định.',
  }
}

export default function RouteErrorPage() {
  const error = useRouteError()
  const errorDetails = getErrorDetails(error)

  return (
    <main className="relative grid min-h-screen min-h-dvh place-items-center overflow-hidden bg-background px-4 py-12 text-foreground sm:px-6 pt-[max(3rem,calc(3rem+env(safe-area-inset-top,0px)))] pb-[max(3rem,calc(3rem+env(safe-area-inset-bottom,0px)))]">
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-destructive/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 right-0 h-72 w-72 translate-x-1/3 translate-y-1/3 rounded-full bg-primary/10 blur-3xl"
      />

      <Card className="relative w-full max-w-xl overflow-hidden rounded-xl border-border/80 shadow-xl shadow-slate-950/5 dark:shadow-black/20">
        <div className="h-1 bg-gradient-to-r from-destructive via-orange-400 to-amber-400" />

        <CardContent className="px-6 pb-0 pt-8 text-center sm:px-10 sm:pt-10">
          <div className="mx-auto mb-6 grid size-16 place-items-center rounded-xl border border-destructive/20 bg-destructive/10 text-destructive shadow-sm">
            <AlertTriangle aria-hidden="true" className="size-8" strokeWidth={1.8} />
          </div>

          <div className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-destructive">
            <span className="h-px w-6 bg-destructive/40" />
            Lỗi {errorDetails.code}
            <span className="h-px w-6 bg-destructive/40" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Có điều gì đó không ổn</h1>
          <p role="alert" className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
            Ứng dụng vừa gặp sự cố ngoài ý muốn. Bạn có thể thử tải lại trang hoặc quay về danh sách dự án để tiếp tục
            làm việc.
          </p>

          {import.meta.env.DEV && (
            <details className="mt-6 rounded-md border border-border bg-muted/50 px-4 py-3 text-left">
              <summary className="cursor-pointer select-none text-sm font-medium text-foreground">
                Chi tiết dành cho nhà phát triển
              </summary>
              <code className="mt-3 block break-words text-xs leading-5 text-muted-foreground">
                {errorDetails.message}
              </code>
            </details>
          )}
        </CardContent>

        <CardFooter className="flex flex-col-reverse gap-3 px-6 pb-8 pt-8 sm:flex-row sm:justify-center sm:px-10 sm:pb-10">
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link to={ROUTES.projects}>
              <FolderKanban aria-hidden="true" className="size-4" />
              Về danh sách dự án
            </Link>
          </Button>
          <Button className="w-full sm:w-auto" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử tải lại
          </Button>
        </CardFooter>
      </Card>

      <p className="absolute bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-muted-foreground">
        FINE Designer · Hệ thống thiết kế SCADA/HMI
      </p>
    </main>
  )
}

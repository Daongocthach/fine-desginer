import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/** Custom `--text-*` sizes from globals.css, so tailwind-merge does not treat them as text colours. */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['2xs', '3xs', 'pj-body', 'pj-title'] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

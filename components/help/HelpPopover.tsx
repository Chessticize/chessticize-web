"use client"

import type { ReactNode } from "react"
import { CircleHelp } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/** A quiet "?" next to a heading that opens a short explanation. */
export function HelpPopover({
  title,
  children,
  className,
  testId,
  align = "start",
}: {
  title: string
  children: ReactNode
  className?: string
  testId?: string
  align?: "start" | "center" | "end"
}) {
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={title}
        data-testid={testId}
        className={cn(
          "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 data-[state=open]:bg-blue-50 data-[state=open]:text-blue-600 dark:text-[#8E8E93] dark:hover:bg-[#2C2C2E] dark:hover:text-white dark:data-[state=open]:bg-[#0B2A4D] dark:data-[state=open]:text-[#4DA3FF]",
          className,
        )}
      >
        <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align={align}
        collisionPadding={12}
        className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto border-slate-200 bg-white text-slate-700 dark:border-[#38383A] dark:bg-[#1C1C1E] dark:text-[#D1D1D6]"
        data-testid={testId ? `${testId}-content` : undefined}
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed">{children}</div>
      </PopoverContent>
    </Popover>
  )
}

/**
 * One or two data points don't need a chart: a 100% pie or a lone bar only takes space.
 * Charts fall back to these rows until there is enough to compare.
 */
export function CompactThemeRows({ rows, testId = "compact-theme-rows" }: { rows: Array<{ name: string; value: string; color?: string; detail?: string }>; testId?: string }) {
  return (
    <ul className="divide-y divide-slate-100 dark:divide-[#2C2C2E]" data-testid={testId}>
      {rows.map((row) => (
        <li key={row.name} className="flex items-center gap-2 py-2.5 text-sm">
          {row.color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} aria-hidden="true" />}
          <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-[#F2F2F7]">{row.name}</span>
          {row.detail && <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-[#AEAEB2]">{row.detail}</span>}
          <span className="shrink-0 font-semibold tabular-nums text-slate-900 dark:text-[#F2F2F7]">{row.value}</span>
        </li>
      ))}
    </ul>
  )
}

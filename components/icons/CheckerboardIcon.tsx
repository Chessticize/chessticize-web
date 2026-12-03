import { forwardRef, type SVGProps } from "react"

/**
 * The app's Games tab icon (SF Symbol "checkerboard.rectangle"), drawn in Lucide's
 * 24px stroke style so it sits next to the other nav icons.
 */
export const CheckerboardIcon = forwardRef<SVGSVGElement, SVGProps<SVGSVGElement>>(function CheckerboardIcon(props, ref) {
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <g fill="currentColor" stroke="none">
        <rect x="3" y="6" width="3" height="3" />
        <rect x="9" y="6" width="3" height="3" />
        <rect x="15" y="6" width="3" height="3" />
        <rect x="6" y="9" width="3" height="3" />
        <rect x="12" y="9" width="3" height="3" />
        <rect x="18" y="9" width="3" height="3" />
        <rect x="3" y="12" width="3" height="3" />
        <rect x="9" y="12" width="3" height="3" />
        <rect x="15" y="12" width="3" height="3" />
        <rect x="6" y="15" width="3" height="3" />
        <rect x="12" y="15" width="3" height="3" />
        <rect x="18" y="15" width="3" height="3" />
      </g>
    </svg>
  )
})

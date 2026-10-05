import type { SVGProps } from 'react'

/** Style library preset icon (4 small circles arranged 2x2) */
export function StyleLibraryIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <circle cx="5" cy="5" r="1.5" />
      <circle cx="11" cy="5" r="1.5" />
      <circle cx="5" cy="11" r="1.5" />
      <circle cx="11" cy="11" r="1.5" />
    </svg>
  )
}

/** Hexagon with center dot for variables / tokens */
export function VariableHexagonIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
      {...props}
    >
      <polygon points="8,1.5 14.5,5.25 14.5,10.75 8,14.5 1.5,10.75 1.5,5.25" />
      <circle cx="8" cy="8" r="1.5" fill="currentColor" />
    </svg>
  )
}

/** Component / symbol icon (4 diamonds or corner brackets) */
export function ComponentSymbolIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="2" width="4.5" height="4.5" rx="0.75" />
      <rect x="9.5" y="2" width="4.5" height="4.5" rx="0.75" />
      <rect x="2" y="9.5" width="4.5" height="4.5" rx="0.75" />
      <rect x="9.5" y="9.5" width="4.5" height="4.5" rx="0.75" />
    </svg>
  )
}

/** Align Left icon: vertical line on left with two bars */
export function AlignLeftIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="2" width="1.5" height="12" rx="0.5" />
      <rect x="5.5" y="4" width="7" height="3" rx="0.5" />
      <rect x="5.5" y="9" width="4.5" height="3" rx="0.5" />
    </svg>
  )
}

/** Align Center Horizontal icon: vertical line in center with bars across */
export function AlignCenterHIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="7.25" y="2" width="1.5" height="12" rx="0.5" />
      <rect x="3.5" y="4" width="9" height="3" rx="0.5" />
      <rect x="4.5" y="9" width="7" height="3" rx="0.5" />
    </svg>
  )
}

/** Align Right icon: vertical line on right with two bars to the left */
export function AlignRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="12.5" y="2" width="1.5" height="12" rx="0.5" />
      <rect x="3.5" y="4" width="7" height="3" rx="0.5" />
      <rect x="6" y="9" width="4.5" height="3" rx="0.5" />
    </svg>
  )
}

/** Align Top icon: horizontal line on top with bars */
export function AlignTopIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="2" width="12" height="1.5" rx="0.5" />
      <rect x="4" y="5.5" width="3" height="7" rx="0.5" />
      <rect x="9" y="5.5" width="3" height="4.5" rx="0.5" />
    </svg>
  )
}

/** Align Center Vertical icon: horizontal line in center */
export function AlignCenterVIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="7.25" width="12" height="1.5" rx="0.5" />
      <rect x="4" y="3.5" width="3" height="9" rx="0.5" />
      <rect x="9" y="4.5" width="3" height="7" rx="0.5" />
    </svg>
  )
}

/** Align Bottom icon: horizontal line on bottom with bars */
export function AlignBottomIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="12.5" width="12" height="1.5" rx="0.5" />
      <rect x="4" y="3.5" width="3" height="7" rx="0.5" />
      <rect x="9" y="6" width="3" height="4.5" rx="0.5" />
    </svg>
  )
}

/** Resize: Auto width (|→) */
export function ResizeAutoWidthIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="3" y1="3" x2="3" y2="13" />
      <line x1="6" y1="8" x2="13" y2="8" />
      <polyline points="10 5 13 8 10 11" />
    </svg>
  )
}

/** Resize: Auto height (|=|) */
export function ResizeAutoHeightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="3" y1="3" x2="3" y2="13" />
      <line x1="13" y1="3" x2="13" y2="13" />
      <line x1="6" y1="6.5" x2="10" y2="6.5" />
      <line x1="6" y1="9.5" x2="10" y2="9.5" />
    </svg>
  )
}

/** Resize: Fixed size ([≡]) */
export function ResizeFixedIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
      <line x1="5.5" y1="5.5" x2="10.5" y2="5.5" />
      <line x1="5.5" y1="8" x2="10.5" y2="8" />
      <line x1="5.5" y1="10.5" x2="8.5" y2="10.5" />
    </svg>
  )
}

/** Opacity checkerboard icon */
export function OpacityCheckerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
      <path d="M2.5 6.5h11M2.5 10.5h11M6.5 2.5v11M10.5 2.5v11" strokeWidth="0.8" strokeDasharray="1 1" />
    </svg>
  )
}

/** Corner radius dashed icon */
export function CornerRadiusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3.5 13.5v-5a5 5 0 0 1 5-5h5" strokeDasharray="2 1.5" />
      <path d="M3.5 8.5a5 5 0 0 1 5-5" strokeWidth="1.8" />
    </svg>
  )
}

/** Line height icon: A with top and bottom horizontal lines */
export function LineHeightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="2" width="12" height="1.2" rx="0.5" />
      <rect x="2" y="12.8" width="12" height="1.2" rx="0.5" />
      <text x="8" y="11" textAnchor="middle" fontSize="8.5" fontWeight="bold" fontFamily="sans-serif">
        A
      </text>
    </svg>
  )
}

/** Letter spacing icon: |A| */
export function LetterSpacingIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="2" width="1.2" height="12" rx="0.5" />
      <rect x="12.8" y="2" width="1.2" height="12" rx="0.5" />
      <text x="8" y="11" textAnchor="middle" fontSize="8.5" fontWeight="bold" fontFamily="sans-serif">
        A
      </text>
    </svg>
  )
}

/** Direction: Flex horizontal (row) */
export function FlexRowIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="3.5" width="4.5" height="9" rx="1" />
      <path d="M8.5 8h5.5M11.5 5.5l2.5 2.5-2.5 2.5" />
    </svg>
  )
}

/** Direction: Flex vertical (column) */
export function FlexColumnIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="3.5" y="2" width="9" height="4.5" rx="1" />
      <path d="M8 8.5v5.5M5.5 11.5l2.5 2.5 2.5-2.5" />
    </svg>
  )
}

/** Direction: Flex wrap (curve arrow) */
export function FlexWrapIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="3" width="4" height="4" rx="0.8" />
      <rect x="7.5" y="3" width="4" height="4" rx="0.8" />
      <path d="M13 5h1a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H3" />
      <polyline points="4.5 9.5 2.5 11 4.5 12.5" />
    </svg>
  )
}

/** Direction: Grid layout (2x2 grid) */
export function GridLayoutIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="2" width="5" height="5" rx="0.8" />
      <rect x="9" y="2" width="5" height="5" rx="0.8" />
      <rect x="2" y="9" width="5" height="5" rx="0.8" />
      <rect x="9" y="9" width="5" height="5" rx="0.8" />
    </svg>
  )
}

/** Reverse direction / return arrow */
export function ReverseDirectionIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3.5 7.5h7a3 3 0 0 1 3 3v0a3 3 0 0 1-3 3H8" />
      <polyline points="6 5 3.5 7.5 6 10" />
    </svg>
  )
}

/** Gap spacing icon (|↔|) */
export function GapIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <line x1="2.5" y1="3" x2="2.5" y2="13" />
      <line x1="13.5" y1="3" x2="13.5" y2="13" />
      <line x1="5.5" y1="8" x2="10.5" y2="8" />
      <polyline points="7 6 5.5 8 7 10" />
      <polyline points="9 6 10.5 8 9 10" />
    </svg>
  )
}

/** Padding Horizontal icon ([|]) */
export function PaddingHorizontalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" strokeDasharray="2 1.5" />
      <line x1="2.5" y1="2.5" x2="2.5" y2="13.5" strokeWidth="2.2" />
      <line x1="13.5" y1="2.5" x2="13.5" y2="13.5" strokeWidth="2.2" />
    </svg>
  )
}

/** Padding Vertical icon ([=]) */
export function PaddingVerticalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" strokeDasharray="2 1.5" />
      <line x1="2.5" y1="2.5" x2="13.5" y2="2.5" strokeWidth="2.2" />
      <line x1="2.5" y1="13.5" x2="13.5" y2="13.5" strokeWidth="2.2" />
    </svg>
  )
}

/** Individual sides / borders icon (box with subdivided grid) */
export function IndividualSidesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
      <line x1="2.5" y1="6" x2="13.5" y2="6" strokeWidth="0.8" strokeDasharray="1 1" />
      <line x1="2.5" y1="10" x2="13.5" y2="10" strokeWidth="0.8" strokeDasharray="1 1" />
      <line x1="6" y1="2.5" x2="6" y2="13.5" strokeWidth="0.8" strokeDasharray="1 1" />
      <line x1="10" y1="2.5" x2="10" y2="13.5" strokeWidth="0.8" strokeDasharray="1 1" />
    </svg>
  )
}

/** Stroke width icon (3 horizontal lines with varying width) */
export function StrokeWidthIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <rect x="2" y="4" width="12" height="1" rx="0.5" />
      <rect x="2" y="7.5" width="12" height="2" rx="0.5" />
      <rect x="2" y="12" width="12" height="1" rx="0.5" />
    </svg>
  )
}

/** Constraints icon */
export function ConstraintsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
      <rect x="6" y="6" width="4" height="4" fill="currentColor" rx="0.5" />
    </svg>
  )
}

/** Auto layout flow icon in header */
export function AutoLayoutFlowIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="2" y="3" width="5" height="10" rx="1" />
      <rect x="9" y="3" width="5" height="10" rx="1" />
    </svg>
  )
}

/** Contrast / Moon half circle icon */
export function ContrastHalfIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" {...props}>
      <path d="M8 15A7 7 0 1 0 8 1v14zm0 1A8 8 0 1 1 8 0a8 8 0 0 1 0 16z" />
    </svg>
  )
}

/** Frame presets / duplicate overlapping squares */
export function FramePresetsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="4.5" y="4.5" width="9" height="9" rx="1.2" />
      <path d="M11.5 2.5h-8a1 1 0 0 0-1 1v8" />
    </svg>
  )
}


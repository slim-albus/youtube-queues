import { memo, useMemo } from "react"

interface HighlightTextProps {
  text: string
  query: string
  markClassName?: string
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export const HighlightText = memo(function HighlightText({
  text,
  query,
  markClassName = "bg-brand/30 text-foreground rounded-[3px] px-0.5"
}: HighlightTextProps) {
  const rendered = useMemo(() => {
    const trimmed = query.trim()
    if (!trimmed) return text

    const uniqueTerms = Array.from(
      new Set(trimmed.toLowerCase().split(/\s+/).filter(Boolean))
    )
    if (uniqueTerms.length === 0) return text

    const termSet = new Set(uniqueTerms)
    const regex = new RegExp(`(${uniqueTerms.map(escapeRegex).join("|")})`, "gi")
    const parts = text.split(regex)

    return parts.map((part, idx) =>
      termSet.has(part.toLowerCase()) ? (
        <mark key={idx} className={markClassName}>
          {part}
        </mark>
      ) : (
        part
      )
    )
  }, [text, query, markClassName])

  return <>{rendered}</>
})

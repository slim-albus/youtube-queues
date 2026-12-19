interface HighlightTextProps {
  text: string
  query: string
  markClassName?: string
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Highlights case-insensitive word/substring matches in search results.
 */
export function HighlightText({
  text,
  query,
  markClassName = "bg-brand/30 text-foreground rounded-[3px] px-0.5"
}: HighlightTextProps) {
  const trimmed = query.trim()
  if (!trimmed) return <>{text}</>

  const terms = Array.from(
    new Set(trimmed.split(/\s+/).filter(Boolean))
  ).map(escapeRegex)
  if (terms.length === 0) return <>{text}</>

  const regex = new RegExp(`(${terms.join("|")})`, "gi")
  const parts = text.split(regex)
  const lowerSet = new Set(trimmed.toLowerCase().split(/\s+/).filter(Boolean))

  return (
    <>
      {parts.map((part, idx) =>
        lowerSet.has(part.toLowerCase()) ? (
          <mark key={idx} className={markClassName}>
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  )
}

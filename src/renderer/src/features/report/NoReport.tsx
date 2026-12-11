/** What a results tab shows before a run has finished. */
export function NoReport({ what }: { what: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-12 fill-none stroke-current"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v4h4M9 12h6M9 16h6" />
      </svg>
      <p className="text-sm">No {what} yet. Run your tests to generate one.</p>
    </div>
  )
}

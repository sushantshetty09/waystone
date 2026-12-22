export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="panel" aria-label="Loading shipments" role="status">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-6 p-4 border-b border-[var(--border)] last:border-0">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-4 flex-1" />
          <div className="skeleton h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

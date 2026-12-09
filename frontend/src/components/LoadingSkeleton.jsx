export function LoadingSkeleton({ rows = 3, label = 'Loading...' }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className={`skeleton-bar ${
            idx % 3 === 0
              ? 'skeleton-bar--wide'
              : idx % 3 === 1
              ? 'skeleton-bar--med'
              : 'skeleton-bar--short'
          }`}
        />
      ))}
    </div>
  );
}

export function LoadingCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="section-card">
      <div className="skeleton" style={{ height: 18, borderRadius: 12, marginBottom: 12 }} />
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className="skeleton"
          style={{
            height: 14,
            borderRadius: 10,
            marginBottom: index === lines - 1 ? 0 : 10,
            width: index === lines - 1 ? "70%" : "100%",
          }}
        />
      ))}
    </div>
  );
}

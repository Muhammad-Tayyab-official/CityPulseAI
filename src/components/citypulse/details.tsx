export function Details({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="cp-details">
      <summary>{summary}</summary>
      <div>{children}</div>
    </details>
  );
}

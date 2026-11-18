export default function StatCard({ label, value, caption, glyph }: { label: string; value: string | number; caption: string; glyph: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-glyph">{glyph}</span></div><strong>{value}</strong><small>{caption}</small></div>;
}

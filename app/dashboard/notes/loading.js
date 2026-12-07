// Shown while Notes & papers loads: a filter row and placeholder cards.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading notes">
      <div className="page-head"><div><div className="skel" style={{ height: 34, width: 260 }} /><div className="skel" style={{ height: 14, width: 340, marginTop: 8 }} /></div></div>
      <div className="skel" style={{ height: 150, marginBottom: 16 }} />
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skel" style={{ height: 120 }} />)}
      </div>
    </div>
  );
}

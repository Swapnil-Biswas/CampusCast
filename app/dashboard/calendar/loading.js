// Shown while the Calendar loads: placeholder rows in the same shape as the real list.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading the calendar">
      <div className="page-head"><div><div className="skel" style={{ height: 34, width: 200 }} /><div className="skel" style={{ height: 14, width: 320, marginTop: 8 }} /></div></div>
      <div className="skel" style={{ height: 180, marginBottom: 18 }} />
      {[0, 1, 2].map((i) => <div key={i} className="skel" style={{ height: 96, marginBottom: 12 }} />)}
    </div>
  );
}

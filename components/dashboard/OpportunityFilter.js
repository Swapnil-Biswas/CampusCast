// The filter bar for research and internships. A plain GET form, so it works without JavaScript and the URL can be shared.
export default function OpportunityFilter({ q, state, selects = [] }) {
  return (
    <form method="get" className="opp-filters" role="search">
      <label className="field">
        <span>Search</span>
        <input type="search" name="q" defaultValue={q} maxLength={80} placeholder="Keyword" />
      </label>
      {selects.map((s) => (
        <label key={s.name} className="field">
          <span>{s.label}</span>
          <select name={s.name} defaultValue={s.value}>
            <option value="">{s.any}</option>
            {s.options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
      ))}
      <label className="field">
        <span>Show</span>
        <select name="state" defaultValue={state}>
          <option value="open">Open for applications</option>
          <option value="closed">Deadline passed</option>
          <option value="all">All</option>
        </select>
      </label>
      <button className="btn-s" type="submit">Apply filters</button>
    </form>
  );
}

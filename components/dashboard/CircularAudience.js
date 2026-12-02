"use client";
import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { shortBranch } from "../../lib/dash/meta";
import { YEARS } from "../../lib/college";
import { circularReach } from "../../app/dashboard/department/manage/actions";

// Which departments a circular is for. The central admin may also choose the whole college.
export function DepartmentPicker({ departments, isSuper, depts, allDepts, onChange, badge = null }) {
  const flip = (name) => onChange({ allDepts: false, depts: depts.includes(name) ? depts.filter((d) => d !== name) : [...depts, name] });
  return (
    <fieldset className="acc-group">
      <legend>Which department is it for? {badge}</legend>
      <div className="chips">
        {isSuper && <button type="button" className={`chip${allDepts ? " on" : ""}`} aria-pressed={allDepts} onClick={() => onChange({ allDepts: !allDepts, depts: [] })}>Every department</button>}
        {departments.map((d) => (
          <button type="button" key={d.name} className={`chip${!allDepts && depts.includes(d.name) ? " on" : ""}`} aria-pressed={!allDepts && depts.includes(d.name)} title={d.name} onClick={() => flip(d.name)}>{shortBranch(d.name)}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function YearPicker({ years, onChange, badge = null }) {
  return (
    <fieldset className="acc-group">
      <legend>Which years? {badge}</legend>
      <div className="chips">
        <button type="button" className={`chip${!years.length ? " on" : ""}`} aria-pressed={!years.length} onClick={() => onChange([])}>All years</button>
        {YEARS.map((y) => (
          <button type="button" key={y} className={`chip${years.includes(y) ? " on" : ""}`} aria-pressed={years.includes(y)} onClick={() => onChange(years.includes(y) ? years.filter((x) => x !== y) : [...years, y].sort())}>Year {y}</button>
        ))}
      </div>
    </fieldset>
  );
}

// "Reaches 120 students", asked from the database as the audience changes.
export function Reach({ depts, allDepts, years }) {
  const [count, setCount] = useState(null);
  const key = JSON.stringify([depts, allDepts, years]);
  useEffect(() => {
    let off = false;
    setCount(null);
    if (!allDepts && !depts.length) return;
    const t = setTimeout(async () => {
      const r = await circularReach({ depts, allDepts, years });
      if (!off) setCount(r.count);
    }, 300);
    return () => { off = true; clearTimeout(t); };
  }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (count === null) return null;
  return <p className="inline-msg" role="status"><Users size={14} /> Reaches {count} verified {count === 1 ? "person" : "people"} on CampusCast.</p>;
}

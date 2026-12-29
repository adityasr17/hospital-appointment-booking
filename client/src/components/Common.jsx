import { useEffect, useRef } from "react";
import { CalendarDays, X } from "lucide-react";
import { today } from "../api";

export function Tabs({ values, active, change }) {
  return (
    <div className="tabs">
      {values.map((v) => (
        <button key={v} aria-pressed={active === v} onClick={() => change(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
export function Stats({ items }) {
  return (
    <div className="stats">
      {Object.entries(items).map(([label, count]) => (
        <div key={label}>
          <p>{label}</p>
          <strong>{count}</strong>
        </div>
      ))}
    </div>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <CalendarDays size={34} />
      {children}
    </div>
  );
}
export function State({ query }) {
  return query.error ? (
    <p role="alert">
      {query.error} <button onClick={query.reload}>Retry</button>
    </p>
  ) : query.loading ? (
    <p role="status">Loading…</p>
  ) : null;
}
export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <div className="spread">
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function DateField({ value, change, all = false }) {
  return (
    <label>
      Appointment date
      <input
        type="date"
        min={all ? undefined : today()}
        value={value}
        onChange={(e) => change(e.target.value)}
        required
      />
    </label>
  );
}
export function Badge({ value }) {
  return (
    <span className="badge" data-state={value}>
      {value}
    </span>
  );
}

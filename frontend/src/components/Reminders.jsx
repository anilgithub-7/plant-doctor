import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Repeat, Trash2 } from "lucide-react";
import { api } from "../api";
import { Alert, Button } from "./ui";
import { formatDate } from "../lib/format";

export const todayISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

export function dueLabel(due) {
  const days = Math.round((new Date(due) - new Date(todayISO())) / 86400000);
  if (days < 0) return { text: `${-days} day${days === -1 ? "" : "s"} overdue`, tone: "overdue" };
  if (days === 0) return { text: "Due today", tone: "today" };
  if (days === 1) return { text: "Tomorrow", tone: "soon" };
  return { text: formatDate(due, { day: "numeric", month: "short" }), tone: "later" };
}

const REPEATS = [[0, "Once"], [3, "Every 3 days"], [7, "Every week"], [14, "Every 2 weeks"]];

export function ReminderForm({ scanId, onAdded, suggestions = [] }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(todayISO());
  const [repeat, setRepeat] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.addReminder({ title, due_date: due, repeat_days: Number(repeat), scan_id: scanId || null });
      setTitle("");
      onAdded?.(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="reminder-form" onSubmit={submit}>
      {error && <Alert tone="error">{error}</Alert>}
      <input className="input" placeholder="e.g. Spray neem oil on the tomatoes" value={title}
        onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
      {suggestions.length > 0 && !title && (
        <div className="chips">
          {suggestions.map((s) => <button type="button" key={s} onClick={() => setTitle(s)}>{s}</button>)}
        </div>
      )}
      <div className="reminder-form-row">
        <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} required />
        <select className="input" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
          {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button type="submit" variant="primary" disabled={busy || !title.trim()}>Add</Button>
      </div>
    </form>
  );
}

export function ReminderList({ items, onChange, showScan = false }) {
  const [error, setError] = useState("");
  const act = (fn) => fn().then(onChange).catch((e) => setError(e.message));

  if (items.length === 0) return <p className="muted small">No reminders yet.</p>;
  return (
    <>
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="reminders">
        {items.map((r) => {
          const due = dueLabel(r.due_date);
          return (
            <li key={r.id} className={r.done ? "done" : ""}>
              <button className="tick" aria-label={r.repeat_days ? "Done, schedule next" : "Mark done"}
                onClick={() => act(() => api.updateReminder(r.id, { done: !r.done }))}>
                {r.done ? <Check size={13} strokeWidth={3} /> : null}
              </button>
              <div className="reminder-body">
                <span className="reminder-title">{r.title}</span>
                <span className="reminder-meta">
                  {!r.done && <span className={`due due-${due.tone}`}>{due.text}</span>}
                  {r.repeat_days > 0 && <span><Repeat size={12} /> every {r.repeat_days} days</span>}
                  {showScan && r.scan_id && (
                    <Link to={`/scans/${r.scan_id}`}>{[r.plant, r.disease].filter(Boolean).join(" · ") || `Scan #${r.scan_id}`}</Link>
                  )}
                </span>
              </div>
              <button className="icon-btn" aria-label="Delete reminder"
                onClick={() => act(() => api.deleteReminder(r.id))}><Trash2 size={15} /></button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

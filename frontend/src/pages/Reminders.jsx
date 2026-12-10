import { useEffect, useState } from "react";
import { Alert, PageHeader } from "../components/ui";
import { ReminderForm, ReminderList, todayISO } from "../components/Reminders";
import { api } from "../api";

export default function Reminders() {
  const [items, setItems] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState("");

  const load = () => api.reminders(showDone).then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [showDone]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = todayISO();
  const open = (items || []).filter((r) => !r.done);
  const dueNow = open.filter((r) => r.due_date <= today);
  const later = open.filter((r) => r.due_date > today);
  const done = (items || []).filter((r) => r.done);

  return (
    <div className="page">
      <PageHeader eyebrow="Treatment schedule" title="Reminders">
        Spraying, watering and follow-up photos, so treatments happen on time. Repeating tasks move to their next date when you tick them.
      </PageHeader>
      {error && <Alert tone="error">{error}</Alert>}

      <div className="reminder-page">
        <section className="panel">
          <div className="panel-head"><h2>Due now</h2><span className="muted">{dueNow.length}</span></div>
          <ReminderList items={dueNow} onChange={load} showScan />
          <div className="panel-head spaced"><h2>Coming up</h2><span className="muted">{later.length}</span></div>
          <ReminderList items={later} onChange={load} showScan />
          <label className="check-row">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show completed
          </label>
          {showDone && <ReminderList items={done} onChange={load} showScan />}
        </section>

        <section className="panel">
          <div className="panel-head"><h2>New reminder</h2></div>
          <p className="muted small">To link a reminder to a diagnosis, add it from that scan's page.</p>
          <ReminderForm onAdded={load} />
        </section>
      </div>
    </div>
  );
}

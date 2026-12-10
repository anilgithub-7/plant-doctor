import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, TrendingDown, TrendingUp, Minus, HelpCircle } from "lucide-react";
import { api } from "../api";
import { Alert, Button } from "./ui";
import { formatDate } from "../lib/format";

const TRENDS = {
  improving: ["Improving", TrendingUp],
  same: ["No change", Minus],
  worse: ["Getting worse", TrendingDown],
  unclear: ["Unclear", HelpCircle],
};

export function TrendTag({ trend }) {
  const [label, Icon] = TRENDS[trend] || TRENDS.unclear;
  return <span className={`trend trend-${trend}`}><Icon size={13} /> {label}</span>;
}

// Timeline of the original photo and every follow-up photo of the same plant.
export default function FollowUps({ root, followups, currentId, onAdded }) {
  const fileRef = useRef();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const entries = [root, ...followups];
  const latest = followups[followups.length - 1];

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      onAdded(await api.addFollowup(root.id, file));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel followups no-print">
      <div className="panel-head">
        <h2>Recovery tracking</h2>
        {latest?.progress && <TrendTag trend={latest.progress.trend} />}
      </div>
      <p className="muted small">
        Take a new photo of the same plant every few days. Each one is compared with the first photo to show whether it is recovering.
      </p>

      {followups.length > 0 && (
        <ol className="timeline">
          {entries.map((s, i) => (
            <li key={s.id} className={s.id === currentId ? "current" : ""}>
              <Link to={`/scans/${s.id}`} className="timeline-thumb"><img src={s.image_url} alt="" /></Link>
              <div>
                <span className="timeline-date">{i === 0 ? "First photo" : `Follow-up ${i}`} · {formatDate(s.created_at)}</span>
                <span className="timeline-dx">{s.disease}</span>
                {s.progress && <TrendTag trend={s.progress.trend} />}
                {s.progress?.summary && <p className="small">{s.progress.summary}</p>}
                {s.progress?.next_step && <p className="small muted">Next: {s.progress.next_step}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}

      {error && <Alert tone="error">{error}</Alert>}
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={upload} />
      <Button variant="secondary" onClick={() => fileRef.current.click()} disabled={busy}>
        <Camera size={16} /> {busy ? "Comparing photos… this can take a minute" : "Add follow-up photo"}
      </Button>
    </section>
  );
}

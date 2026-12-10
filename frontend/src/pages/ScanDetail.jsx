import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Check, Printer, Trash2 } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import ChatPanel from "../components/ChatPanel";
import FollowUps from "../components/FollowUps";
import { ReminderForm, ReminderList } from "../components/Reminders";
import { Alert, Button, Confidence, FullPageLoader, StatusTag } from "../components/ui";
import { findLibraryId, formatDateTime, scanStatus } from "../lib/format";

const SECTIONS = [
  ["symptoms", "What you're seeing"],
  ["cause", "Cause"],
  ["treatment_organic", "Organic treatment"],
  ["treatment_chemical", "Chemical treatment"],
  ["prevention", "Prevention"],
];

export default function ScanDetail() {
  const { id } = useParams();
  const [scan, setScan] = useState(null);
  const [libId, setLibId] = useState(null);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { user } = useAuth();

  const reload = () => api.scan(id).then(setScan).catch((e) => setError(e.message));

  useEffect(() => {
    setScan(null);
    api.scan(id).then((s) => {
      setScan(s);
      setNotes(s.notes || "");
      api.diseases().then((d) => setLibId(findLibraryId(d, s))).catch(() => {});
    }).catch((e) => setError(e.message));
  }, [id]);

  const saveNotes = async () => {
    await api.saveNotes(id, notes);
    setSaved(true);
  };

  const remove = async () => {
    if (!confirm("Delete this scan and its photo? This can't be undone.")) return;
    await api.deleteScan(id);
    navigate("/history");
  };

  if (error) return <div className="page"><Alert tone="error">{error}</Alert></div>;
  if (!scan) return <FullPageLoader />;

  const status = scanStatus(scan);

  return (
    <div className="page scan-page">
      <div className="crumbs no-print">
        <Link to="/history"><ArrowLeft size={15} /> Scan history</Link>
        <div className="crumb-actions">
          <Button variant="ghost" size="sm" onClick={() => window.print()}><Printer size={15} /> Print report</Button>
          <Button variant="ghost" size="sm" onClick={remove} className="danger-text"><Trash2 size={15} /> Delete</Button>
        </div>
      </div>

      <div className="print-only print-head">
        Plant Doctor · Diagnosis report · {user.name}{user.location ? `, ${user.location}` : ""} · {formatDateTime(scan.created_at)}
      </div>

      <section className="result">
        <figure className="result-photo">
          <img src={scan.image_url} alt="Scanned leaf" />
          <figcaption>Scan #{scan.id} · {formatDateTime(scan.created_at)}</figcaption>
        </figure>

        <div className="result-body">
          <StatusTag status={status} />
          {scan.root && (
            <p className="small muted no-print">
              Follow-up of <Link to={`/scans/${scan.root.id}`}>scan #{scan.root.id}</Link> ({scan.root.disease})
            </p>
          )}
          <p className="result-plant">{scan.plant || "Unidentified plant"}</p>
          <h1 className="result-title">{scan.disease}</h1>

          <div className="result-meta">
            <div>
              <span className="meta-label">Confidence</span>
              <Confidence value={scan.confidence} status={status} />
            </div>
            <div>
              <span className="meta-label">Identified by</span>
              <span className="meta-value">{scan.source === "cnn" ? "Leaf classifier (CNN)" : "Vision language model"}</span>
            </div>
          </div>

          {status === "uncertain" && (
            <Alert tone="warn">
              The models aren't confident about this one. Retake the photo closer, in daylight, with the damaged area clearly visible.
            </Alert>
          )}

          {scan.top3?.length > 1 && (
            <div className="alts">
              <span className="meta-label">Also considered</span>
              <ul>
                {scan.top3.slice(1).map(([name, p]) => (
                  <li key={name}><span>{name}</span><span className="muted">{Math.round(p * 100)}%</span></li>
                ))}
              </ul>
            </div>
          )}

          {libId && (
            <Link to={`/library/${encodeURIComponent(libId)}`} className="link-arrow no-print">
              <BookOpen size={15} /> Read more in the disease library
            </Link>
          )}
        </div>
      </section>

      <div className="scan-grid">
        <section className="panel plan">
          <h2>Treatment plan</h2>
          <dl>
            {SECTIONS.map(([key, label]) => (
              <div key={key} className="plan-row">
                <dt>{label}</dt>
                <dd>{scan.advice?.[key] || <span className="muted">Not available.</span>}</dd>
              </div>
            ))}
          </dl>
          <p className="disclaimer">
            These are suggestions. Confirm with a local agronomist before applying chemicals, and always follow the product label.
          </p>
        </section>

        <div className="scan-side">
          {!scan.healthy && (
            <FollowUps root={scan.root || scan} followups={scan.followups || []} currentId={scan.id}
              onAdded={(f) => navigate(`/scans/${f.id}`)} />
          )}

          <section className="panel no-print">
            <div className="panel-head"><h2>Treatment reminders</h2></div>
            <ReminderList items={scan.reminders || []} onChange={reload} />
            <ReminderForm scanId={scan.root?.id || scan.id} onAdded={reload}
              suggestions={scan.healthy ? [] : ["Apply organic treatment", "Take a follow-up photo", "Check other plants"]} />
          </section>

          <section className="panel notes">
            <div className="panel-head">
              <h2>Field notes</h2>
              {saved ? <span className="saved"><Check size={13} /> Saved</span> : null}
            </div>
            <textarea
              className="input textarea"
              placeholder="e.g. North plot, row 4. Sprayed copper on 12 May."
              value={notes}
              onChange={(e) => { setNotes(e.target.value); setSaved(false); }}
              onBlur={() => !saved && saveNotes()}
              rows={4}
            />
            {!saved && <Button size="sm" variant="secondary" onClick={saveNotes} className="no-print">Save notes</Button>}
          </section>

          <ChatPanel scanId={scan.id} disease={scan.disease} initial={scan.messages || []} />
        </div>
      </div>
    </div>
  );
}

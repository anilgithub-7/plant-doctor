import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, History as HistoryIcon, Search } from "lucide-react";
import { api } from "../api";
import { Alert, Confidence, Empty, PageHeader, StatusTag } from "../components/ui";
import { formatDate, scanStatus } from "../lib/format";

const FILTERS = [["", "All"], ["diseased", "Disease found"], ["healthy", "Healthy"], ["uncertain", "Needs retake"]];

export default function History() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [scans, setScans] = useState(null);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const t = setTimeout(() => {
      api.scans(q, status).then(setScans).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q, status]);

  return (
    <div className="page">
      <PageHeader eyebrow="Your records" title="Scan history"
        actions={<>
          <button className="btn btn-secondary" onClick={() => api.exportCsv().catch((e) => setError(e.message))}>
            <Download size={16} /> Export CSV
          </button>
          <Link to="/diagnose" className="btn btn-primary">New diagnosis</Link>
        </>} />

      <div className="toolbar">
        <div className="search">
          <Search size={16} />
          <input className="input" placeholder="Search plant, disease or notes" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="segmented" role="tablist">
          {FILTERS.map(([v, label]) => (
            <button key={v} role="tab" aria-selected={status === v} className={status === v ? "on" : ""} onClick={() => setStatus(v)}>{label}</button>
          ))}
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {scans && scans.length === 0 ? (
        <div className="panel">
          <Empty icon={HistoryIcon} title={q || status ? "No matching scans" : "No scans yet"}>
            {q || status ? "Try a different search or filter." : "Scans you run will be listed here."}
          </Empty>
        </div>
      ) : scans && (
        <div className="panel flush">
          <table className="table">
            <thead>
              <tr>
                <th>Leaf</th><th>Diagnosis</th><th className="hide-sm">Status</th>
                <th className="hide-md">Confidence</th><th className="hide-md">Notes</th><th className="num">Date</th>
              </tr>
            </thead>
            <tbody>
              {scans.map((s) => {
                const st = scanStatus(s);
                return (
                  <tr key={s.id} className="row-link" onClick={() => navigate(`/scans/${s.id}`)}>
                    <td><img className="thumb" src={s.image_url} alt="" /></td>
                    <td><strong>{s.disease}</strong><span className="sub">{s.plant || "Unknown plant"}</span></td>
                    <td className="hide-sm"><StatusTag status={st} /></td>
                    <td className="hide-md conf-cell"><Confidence value={s.confidence} status={st} /></td>
                    <td className="hide-md notes-cell muted">{s.notes || "—"}</td>
                    <td className="num muted">{formatDate(s.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

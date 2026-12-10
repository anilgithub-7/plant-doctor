import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ScanLine, Sprout } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { Alert, Empty, StatusTag } from "../components/ui";
import { formatDate, greeting, scanStatus, timeAgo } from "../lib/format";

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([api.stats(), api.scans()])
      .then(([s, list]) => { setStats(s); setRecent(list.slice(0, 6)); })
      .catch((e) => setError(e.message));
  }, []);

  const first = user.name.split(" ")[0];
  const today = formatDate(new Date().toISOString(), { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">{today}</p>
          <h1>{greeting()}, {first}</h1>
        </div>
        <div className="page-actions">
          <Link to="/diagnose" className="btn btn-primary"><ScanLine size={17} /> New diagnosis</Link>
        </div>
      </header>

      {error && <Alert tone="error">{error}</Alert>}

      {stats && stats.total === 0 ? (
        <div className="panel">
          <Empty icon={Sprout} title="No scans yet" action={<Link to="/diagnose" className="btn btn-primary">Diagnose your first leaf</Link>}>
            Photograph a leaf that looks unwell. You'll get a diagnosis and a treatment plan, and it will be saved here.
          </Empty>
        </div>
      ) : stats && (
        <>
          <section className="stat-row">
            <Stat label="Total scans" value={stats.total} />
            <Stat label="Disease found" value={stats.diseased} tone="diseased" />
            <Stat label="Healthy" value={stats.healthy} tone="healthy" />
            <Stat label="Needed a retake" value={stats.uncertain} tone="uncertain" />
          </section>

          <div className="dash-grid">
            <section className="panel">
              <div className="panel-head">
                <h2>Activity</h2>
                <span className="muted">Last 14 days</span>
              </div>
              <ActivityChart data={stats.per_day} />
            </section>

            <section className="panel">
              <div className="panel-head"><h2>Most common problems</h2></div>
              {stats.top_diseases.length === 0 ? (
                <p className="muted pad">Nothing diseased so far.</p>
              ) : (
                <ul className="bar-list">
                  {stats.top_diseases.map(([name, n]) => (
                    <li key={name}>
                      <div className="bar-list-label"><span>{name}</span><span>{n}</span></div>
                      <div className="bar-list-track"><div style={{ width: `${(n / stats.top_diseases[0][1]) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="panel">
            <div className="panel-head">
              <h2>Recent scans</h2>
              <Link to="/history" className="link-arrow">View all <ArrowRight size={15} /></Link>
            </div>
            <table className="table">
              <thead>
                <tr><th>Leaf</th><th>Diagnosis</th><th className="hide-sm">Status</th><th className="num">When</th></tr>
              </thead>
              <tbody>
                {recent.map((s) => (
                  <tr key={s.id} onClick={() => navigate(`/scans/${s.id}`)} className="row-link">
                    <td><img className="thumb" src={s.image_url} alt="" /></td>
                    <td>
                      <strong>{s.disease}</strong>
                      <span className="sub">{s.plant || "Unknown plant"}</span>
                    </td>
                    <td className="hide-sm"><StatusTag status={scanStatus(s)} /></td>
                    <td className="num muted">{timeAgo(s.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ""}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

function ActivityChart({ data }) {
  const max = Math.max(1, ...data.map(([, n]) => n));
  return (
    <div className="chart">
      <div className="chart-bars">
        {data.map(([day, n]) => (
          <div key={day} className="chart-col" title={`${formatDate(day)}: ${n} scan${n === 1 ? "" : "s"}`}>
            <span className="chart-n">{n || ""}</span>
            <div className="chart-bar" style={{ height: `${(n / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="chart-axis">
        <span>{formatDate(data[0][0], { day: "numeric", month: "short" })}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

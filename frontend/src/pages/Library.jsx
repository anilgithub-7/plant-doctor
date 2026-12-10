import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import { api } from "../api";
import { Alert, Empty, PageHeader } from "../components/ui";

export default function Library() {
  const [items, setItems] = useState(null);
  const [q, setQ] = useState("");
  const [crop, setCrop] = useState("All");
  const [error, setError] = useState("");

  useEffect(() => {
    api.diseases().then((d) => setItems(d.filter((x) => x.name !== "Healthy"))).catch((e) => setError(e.message));
  }, []);

  const crops = useMemo(() => ["All", ...[...new Set((items || []).map((i) => i.plant))].sort()], [items]);

  const grouped = useMemo(() => {
    const term = q.toLowerCase();
    const list = (items || []).filter((i) =>
      (crop === "All" || i.plant === crop) &&
      `${i.plant} ${i.name} ${i.symptoms} ${i.cause}`.toLowerCase().includes(term));
    const g = {};
    list.forEach((i) => (g[i.plant] ||= []).push(i));
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [items, q, crop]);

  return (
    <div className="page">
      <PageHeader eyebrow="Reference" title="Disease library">
        Background reading on common crop diseases. Diagnoses aren't limited to this list.
      </PageHeader>

      <div className="toolbar">
        <div className="search">
          <Search size={16} />
          <input className="input" placeholder="Search by name, symptom or cause" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input select" value={crop} onChange={(e) => setCrop(e.target.value)} aria-label="Filter by crop">
          {crops.map((c) => <option key={c} value={c}>{c === "All" ? "All crops" : c}</option>)}
        </select>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {items && grouped.length === 0 && <div className="panel"><Empty title="Nothing matches">Try another search term.</Empty></div>}

      <div className="lib">
        {grouped.map(([plant, list]) => (
          <section key={plant} className="lib-group">
            <h2 className="lib-crop">{plant}<span>{list.length}</span></h2>
            <ul className="lib-list">
              {list.map((d) => (
                <li key={d.id}>
                  <Link to={`/library/${encodeURIComponent(d.id)}`}>
                    <div>
                      <strong>{d.name}</strong>
                      <p>{d.symptoms}</p>
                    </div>
                    <ChevronRight size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

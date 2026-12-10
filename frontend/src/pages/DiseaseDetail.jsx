import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ScanLine } from "lucide-react";
import { api } from "../api";
import { Alert, FullPageLoader } from "../components/ui";

const SECTIONS = [
  ["symptoms", "Symptoms"],
  ["cause", "Cause"],
  ["treatment_organic", "Organic treatment"],
  ["treatment_chemical", "Chemical treatment"],
  ["prevention", "Prevention"],
];

export default function DiseaseDetail() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.disease(id).then(setD).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="page"><Alert tone="error">{error}</Alert></div>;
  if (!d) return <FullPageLoader />;

  return (
    <div className="page article">
      <div className="crumbs"><Link to="/library"><ArrowLeft size={15} /> Disease library</Link></div>
      <p className="eyebrow">{d.plant}</p>
      <h1 className="article-title">{d.name}</h1>
      <p className="article-lede">{d.symptoms}</p>

      <dl className="article-body">
        {SECTIONS.slice(1).map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{d[key]}</dd>
          </div>
        ))}
      </dl>

      <div className="article-cta">
        <p>Think your plant has this?</p>
        <Link to="/diagnose" className="btn btn-primary"><ScanLine size={16} /> Diagnose a leaf</Link>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { Camera, ImagePlus, RotateCcw } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { Alert, Button, PageHeader } from "../components/ui";

const TIPS = [
  ["One leaf, filling the frame", "Get close enough that the leaf covers most of the photo."],
  ["Show the problem", "Include the spots, yellowing or mould, not just a healthy part."],
  ["Daylight, no flash", "Flash washes out colour, and colour is half the diagnosis."],
  ["Hold still", "A sharp photo of an average leaf beats a blurry photo of a perfect one."],
];

const STAGES = ["Reading the image", "Looking for spots, lesions and discoloration", "Working out the most likely cause", "Writing your treatment plan"];

export default function Diagnose() {
  const { health } = useOutletContext();
  const { user } = useAuth();
  const hybrid = user.detection_mode === "hybrid";
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState("");
  const pickRef = useRef();
  const camRef = useRef();
  const navigate = useNavigate();

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  useEffect(() => {
    if (!loading) return;
    setStage(0);
    const t = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 3500);
    return () => clearInterval(t);
  }, [loading]);

  const pick = (f) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("That isn't an image file.");
    if (f.size > 5 * 1024 * 1024) return setError("That image is over 5 MB. Try a smaller photo.");
    setError("");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const run = async () => {
    setLoading(true);
    setError("");
    try {
      const scan = await api.createScan(file);
      navigate(`/scans/${scan.id}`);
    } catch (e) {
      setError(e.message);
      setLoading(false);
    }
  };

  const reset = () => { setFile(null); setPreview(null); setError(""); };
  const offline = health && !health.vlm;

  return (
    <div className="page">
      <PageHeader eyebrow="New diagnosis" title="Photograph a leaf">
        Upload a clear photo and you'll get a diagnosis with a treatment plan.
      </PageHeader>

      <p className="mode-note">
        Detection method: <strong>{hybrid ? "Fast + open-ended" : "Open-ended"}</strong>
        <span>{hybrid ? "The CNN answers first when it's confident" : "Vision model only, no fixed disease list"}</span>
        <Link to="/settings">Change</Link>
      </p>

      {offline && <Alert tone="error">Neither model is available right now. Start the Ollama app, then try again.</Alert>}

      <div className="diagnose-grid">
        <section className="panel upload-panel">
          {!preview ? (
            <div
              className={`drop ${dragging ? "drop-active" : ""}`}
              onClick={() => pickRef.current.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && pickRef.current.click()}
            >
              <ImagePlus size={30} strokeWidth={1.4} />
              <p className="drop-title">Drag a photo here, or click to choose</p>
              <p className="drop-sub">JPG, PNG or WEBP, up to 5 MB</p>
            </div>
          ) : (
            <div className={`preview ${loading ? "preview-busy" : ""}`}>
              <img src={preview} alt="Leaf to diagnose" />
              {loading && <div className="sweep" />}
            </div>
          )}

          <input ref={pickRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files[0])} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files[0])} />

          {error && <Alert tone="error">{error}</Alert>}

          {loading ? (
            <ol className="stages">
              {STAGES.map((s, i) => (
                <li key={s} className={i < stage ? "done" : i === stage ? "now" : ""}>{s}</li>
              ))}
            </ol>
          ) : (
            <div className="upload-actions">
              {preview ? (
                <>
                  <Button variant="ghost" onClick={reset}><RotateCcw size={16} /> Choose another</Button>
                  <Button onClick={run} size="lg">Diagnose this leaf</Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => camRef.current.click()}><Camera size={16} /> Take a photo</Button>
                  <Button onClick={() => pickRef.current.click()}><ImagePlus size={16} /> Choose a file</Button>
                </>
              )}
            </div>
          )}
          {loading && (
            <p className="muted small center">{hybrid ? "Common diseases are instant; anything else can take up to a minute." : "This can take up to a minute, depending on your GPU."}</p>
          )}
        </section>

        <aside className="tips">
          <h2>Getting a good photo</h2>
          <ol>
            {TIPS.map(([t, d]) => (
              <li key={t}><strong>{t}</strong><span>{d}</span></li>
            ))}
          </ol>
          <p className="tips-note">
            There's no fixed list of diseases. The vision model describes what it sees in its own words,
            so it works for any crop, and it will say so when it isn't sure.
          </p>
        </aside>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BadgeCheck, Check } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import { Alert, Button, Field, PageHeader, PasswordInput } from "../components/ui";
import { formatDate } from "../lib/format";

export default function Settings() {
  return (
    <div className="page narrow">
      <PageHeader eyebrow="Account" title="Settings" />
      <Profile />
      <Detection />
      <Language />
      <Password />
      <Danger />
    </div>
  );
}

function Section({ title, desc, children, danger }) {
  return (
    <section className={`settings-section ${danger ? "danger" : ""}`}>
      <div className="settings-intro">
        <h2>{title}</h2>
        {desc && <p>{desc}</p>}
      </div>
      <div className="settings-body">{children}</div>
    </section>
  );
}

function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [location, setLocation] = useState(user.location || "");
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      setUser(await api.updateMe({ name, location }));
      setMsg({ tone: "success", text: "Profile saved." });
    } catch (err) {
      setMsg({ tone: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Section title="Profile" desc={`Member since ${formatDate(user.created_at)}.`}>
      <form onSubmit={save} className="form">
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Field label="Email" id="email">
          <div className="readonly">
            {user.email}
            {user.verified && <span className="verified"><BadgeCheck size={15} /> Verified</span>}
          </div>
        </Field>
        <Field label="Full name" id="name">
          <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Farm or location" id="loc" hint="Optional. Shown on printed reports.">
          <input id="loc" className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Chitwan, Nepal" />
        </Field>
        <div><Button type="submit" loading={loading}>Save changes</Button></div>
      </form>
    </Section>
  );
}

const MODES = [
  {
    id: "open",
    title: "Open-ended",
    tag: "No fixed list",
    desc: "The vision model looks at every photo and names what it sees in its own words. Works for any crop, disease, pest or deficiency.",
    meta: "Slower: depends on your GPU",
  },
  {
    id: "hybrid",
    title: "Fast + open-ended",
    tag: "Uses the CNN",
    desc: "A trained leaf classifier answers first when it's at least 85% sure of one of its 38 known conditions. Anything else goes to the vision model.",
    meta: "Instant for common diseases",
  },
];

function Detection() {
  const { user, setUser } = useAuth();
  const [cnnReady, setCnnReady] = useState(null);
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.health().then((h) => setCnnReady(h.cnn)).catch(() => setCnnReady(false));
  }, []);

  const choose = async (mode) => {
    if (mode === user.detection_mode) return;
    setSaving(mode);
    setError("");
    try {
      setUser(await api.updateMe({ detection_mode: mode }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <Section title="Detection method" desc="How your photos are diagnosed. You can change this at any time; past scans keep their results.">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="mode-list" role="radiogroup" aria-label="Detection method">
        {MODES.map((m) => {
          const selected = user.detection_mode === m.id;
          const disabled = m.id === "hybrid" && cnnReady === false;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`mode ${selected ? "mode-on" : ""}`}
              disabled={disabled || saving !== null}
              onClick={() => choose(m.id)}
            >
              <span className="mode-radio">{selected && <Check size={12} strokeWidth={3} />}</span>
              <span className="mode-body">
                <span className="mode-head">
                  <strong>{m.title}</strong>
                  <span className="mode-tag">{m.tag}</span>
                </span>
                <span className="mode-desc">{m.desc}</span>
                <span className="mode-meta">
                  {disabled ? "Unavailable: no trained CNN found in backend/ml/" : saving === m.id ? "Saving…" : m.meta}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

const LANGUAGES = [
  ["en", "English", "Diagnoses, advice and chat answers in English."],
  ["ne", "नेपाली (Nepali)", "Advice and chat answers in Nepali. Disease names stay in English so they can be searched. Slower to generate on a CPU-only computer."],
];

function Language() {
  const { user, setUser } = useAuth();
  const [saving, setSaving] = useState(null);
  const [error, setError] = useState("");

  const choose = async (lang) => {
    if (lang === (user.language || "en")) return;
    setSaving(lang);
    setError("");
    try {
      setUser(await api.updateMe({ language: lang }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <Section title="Answer language" desc="The language the AI writes advice, recovery notes and chat answers in. Past scans keep their language.">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="mode-list" role="radiogroup" aria-label="Answer language">
        {LANGUAGES.map(([id, title, desc]) => {
          const selected = (user.language || "en") === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={selected}
              className={`mode ${selected ? "mode-on" : ""}`} disabled={saving !== null} onClick={() => choose(id)}>
              <span className="mode-radio">{selected && <Check size={12} strokeWidth={3} />}</span>
              <span className="mode-body">
                <span className="mode-head"><strong>{title}</strong></span>
                <span className="mode-desc">{saving === id ? "Saving…" : desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function Password() {
  const [form, setForm] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.changePassword({ current_password: form.current, new_password: form.next });
      setForm({ current: "", next: "" });
      setMsg({ tone: "success", text: "Password changed." });
    } catch (err) {
      setMsg({ tone: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Section title="Password" desc="At least 8 characters, with a letter and a number.">
      <form onSubmit={save} className="form">
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Field label="Current password" id="cur">
          <PasswordInput id="cur" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        </Field>
        <Field label="New password" id="new">
          <PasswordInput id="new" autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        </Field>
        <div><Button type="submit" variant="secondary" loading={loading} disabled={!form.current || !form.next}>Change password</Button></div>
      </form>
    </Section>
  );
}

function Danger() {
  const { signOut } = useAuth();
  const [password, setPassword] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const del = async (e) => {
    e.preventDefault();
    try {
      await api.deleteAccount(password);
      signOut();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Section title="Delete account" desc="Permanently removes your account, every scan, photo and conversation." danger>
      {!open ? (
        <div><Button variant="danger" onClick={() => setOpen(true)}>Delete my account</Button></div>
      ) : (
        <form onSubmit={del} className="form">
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Enter your password to confirm" id="delpw">
            <PasswordInput id="delpw" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
          </Field>
          <div className="row-gap">
            <Button type="submit" variant="danger" disabled={!password}>Permanently delete</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </Section>
  );
}

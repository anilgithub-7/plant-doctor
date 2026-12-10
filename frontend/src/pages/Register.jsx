import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check } from "lucide-react";
import { api } from "../api";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, PasswordInput } from "../components/ui";

const RULES = [
  ["At least 8 characters", (p) => p.length >= 8],
  ["A letter", (p) => /[A-Za-z]/.test(p)],
  ["A number", (p) => /\d/.test(p)],
];

export default function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const pwOk = RULES.every(([, test]) => test(form.password));
  const mismatch = touched && form.confirm && form.confirm !== form.password;

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!pwOk || form.password !== form.confirm) return;
    setLoading(true);
    setError("");
    try {
      const res = await api.register({ name: form.name, email: form.email, password: form.password });
      navigate("/check-email", { state: { email: form.email.trim().toLowerCase(), devLink: res.dev_link } });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free, and your photos stay on your own machine."
      footer={<>Already have an account? <Link to="/login">Sign in</Link></>}
    >
      <form onSubmit={submit} className="form" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Full name" id="name">
          <input id="name" className="input" autoComplete="name" value={form.name} onChange={set("name")} required autoFocus />
        </Field>
        <Field label="Email" id="email" hint="We'll send a link to confirm it.">
          <input id="email" className="input" type="email" autoComplete="email" value={form.email} onChange={set("email")} required />
        </Field>
        <Field label="Password" id="password">
          <PasswordInput id="password" autoComplete="new-password" value={form.password} onChange={set("password")} required />
          <ul className="pw-rules">
            {RULES.map(([label, test]) => (
              <li key={label} className={test(form.password) ? "ok" : touched ? "bad" : ""}>
                <Check size={12} strokeWidth={3} /> {label}
              </li>
            ))}
          </ul>
        </Field>
        <Field label="Confirm password" id="confirm" error={mismatch ? "Passwords don't match." : null}>
          <PasswordInput id="confirm" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} onBlur={() => setTouched(true)} required />
        </Field>
        <Button type="submit" size="lg" loading={loading} className="btn-block">Create account</Button>
        <p className="fine-print">By creating an account you agree that diagnoses are suggestions, not professional advice.</p>
      </form>
    </AuthShell>
  );
}

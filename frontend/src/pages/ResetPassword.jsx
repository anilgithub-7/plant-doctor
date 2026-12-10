import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, PasswordInput } from "../components/ui";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const token = params.get("token");

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return setError("Passwords don't match.");
    setLoading(true);
    setError("");
    try {
      const res = await api.resetPassword(token, password);
      navigate("/login", { replace: true, state: { message: res.message } });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!token)
    return (
      <AuthShell title="Link didn't work">
        <Alert tone="error">This reset link is incomplete. Request a new one.</Alert>
        <Link to="/forgot-password" className="btn btn-primary btn-block">Request a new link</Link>
      </AuthShell>
    );

  return (
    <AuthShell title="Choose a new password" subtitle="At least 8 characters, with a letter and a number.">
      <form onSubmit={submit} className="form">
        {error && <Alert tone="error">{error}{error.includes("expired") && <> <Link to="/forgot-password">Request a new link</Link></>}</Alert>}
        <Field label="New password" id="password">
          <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        </Field>
        <Field label="Confirm new password" id="confirm">
          <PasswordInput id="confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </Field>
        <Button type="submit" size="lg" loading={loading} className="btn-block">Update password</Button>
      </form>
    </AuthShell>
  );
}

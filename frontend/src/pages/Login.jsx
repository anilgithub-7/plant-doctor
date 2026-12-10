import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, PasswordInput } from "../components/ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      signIn(await api.login({ email, password }));
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to see your scans and diagnose new leaves."
      footer={<>New to Plant Doctor? <Link to="/register">Create an account</Link></>}
    >
      <form onSubmit={submit} className="form" noValidate>
        {error && (
          <Alert tone="error">
            {error.message}
            {error.status === 403 && (
              <> <Link to="/check-email" state={{ email }}>Resend the verification email</Link></>
            )}
          </Alert>
        )}
        {location.state?.message && !error && <Alert tone="success">{location.state.message}</Alert>}
        <Field label="Email" id="email">
          <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label={<span className="label-row">Password <Link to="/forgot-password">Forgot password?</Link></span>} id="password">
          <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" size="lg" loading={loading} className="btn-block">Sign in</Button>
      </form>
    </AuthShell>
  );
}

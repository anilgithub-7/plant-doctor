import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field } from "../components/ui";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      setSent(await api.forgotPassword(email));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email you signed up with and we'll send you a reset link."
      footer={<>Remembered it? <Link to="/login">Back to sign in</Link></>}
    >
      {sent ? (
        <>
          <Alert tone="success">{sent.message} The link expires in 1 hour.</Alert>
          {sent.dev_link && (
            <div className="dev-box">
              <p><strong>Development mode:</strong> email isn't configured, so the link is shown here.</p>
              <a href={sent.dev_link}>Open reset link</a>
            </div>
          )}
        </>
      ) : (
        <form onSubmit={submit} className="form">
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Email" id="email">
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </Field>
          <Button type="submit" size="lg" loading={loading} className="btn-block">Send reset link</Button>
        </form>
      )}
    </AuthShell>
  );
}

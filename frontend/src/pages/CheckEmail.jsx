import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { api } from "../api";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field } from "../components/ui";

export default function CheckEmail() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [devLink, setDevLink] = useState(location.state?.devLink || null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const resend = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.resendVerification(email);
      setMsg(res.message);
      if (res.dev_link) setDevLink(res.dev_link);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Check your inbox"
      footer={<>Already verified? <Link to="/login">Sign in</Link></>}
    >
      <div className="mail-icon"><MailCheck size={26} strokeWidth={1.6} /></div>
      <p className="auth-sub">
        {location.state?.email
          ? <>We sent a confirmation link to <strong>{location.state.email}</strong>. Open it to activate your account. The link works for 24 hours.</>
          : "Enter your email and we'll send you a new confirmation link."}
      </p>

      {devLink && (
        <div className="dev-box">
          <p><strong>Development mode:</strong> email isn't configured, so the link is shown here (and in the backend console).</p>
          <a href={devLink}>Open verification link</a>
        </div>
      )}

      <form onSubmit={resend} className="form">
        {msg && <Alert tone="success">{msg}</Alert>}
        <Field label="Didn't get it? Resend to" id="email">
          <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Button type="submit" variant="secondary" loading={loading} className="btn-block">Resend link</Button>
        <p className="fine-print">Check your spam folder too. The link expires after 24 hours.</p>
      </form>
    </AuthShell>
  );
}

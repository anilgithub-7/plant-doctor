import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CircleCheck, CircleX, Loader2 } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth";
import AuthShell from "../components/AuthShell";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const [state, setState] = useState("working");
  const [error, setError] = useState("");
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // tokens are single-use; avoid a double call in StrictMode
    started.current = true;
    const token = params.get("token");
    if (!token) {
      setState("error");
      setError("This link is missing its token.");
      return;
    }
    api.verifyEmail(token)
      .then((res) => {
        signIn(res);
        setState("done");
        setTimeout(() => navigate("/dashboard", { replace: true }), 1600);
      })
      .catch((err) => {
        setState("error");
        setError(err.message);
      });
  }, [params, signIn, navigate]);

  return (
    <AuthShell title={state === "done" ? "Email confirmed" : state === "error" ? "Link didn't work" : "Confirming your email"}>
      <div className="verify-state">
        {state === "working" && <Loader2 size={28} className="spin" />}
        {state === "done" && (
          <>
            <CircleCheck size={34} strokeWidth={1.6} className="ok" />
            <p>Your account is active. Taking you to your dashboard…</p>
          </>
        )}
        {state === "error" && (
          <>
            <CircleX size={34} strokeWidth={1.6} className="bad" />
            <p>{error}</p>
            <Link to="/check-email" className="btn btn-primary">Send a new link</Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}

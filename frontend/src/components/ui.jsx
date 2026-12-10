import { useState } from "react";
import { AlertTriangle, Check, CircleHelp, Eye, EyeOff, Info, Loader2 } from "lucide-react";

export function Button({ variant = "primary", size, loading, children, className = "", ...props }) {
  return (
    <button className={`btn btn-${variant} ${size ? `btn-${size}` : ""} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 size={16} className="spin" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, id }) {
  return (
    <div className={`field ${error ? "has-error" : ""}`}>
      {label && <label htmlFor={id}>{label}</label>}
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input type={show ? "text" : "password"} className="input" {...props} />
      <button type="button" className="input-icon" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export function Alert({ tone = "info", children }) {
  const Icon = tone === "error" ? AlertTriangle : tone === "success" ? Check : Info;
  return (
    <div className={`alert alert-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon size={16} />
      <div>{children}</div>
    </div>
  );
}

const STATUS = {
  healthy: { label: "Healthy", Icon: Check },
  diseased: { label: "Disease found", Icon: AlertTriangle },
  uncertain: { label: "Needs retake", Icon: CircleHelp },
};

export function StatusTag({ status }) {
  const { label, Icon } = STATUS[status];
  return (
    <span className={`tag tag-${status}`}>
      <Icon size={12} strokeWidth={2.5} />
      {label}
    </span>
  );
}

export function Confidence({ value, status }) {
  const pct = Math.round(value * 100);
  return (
    <div className="confidence">
      <div className="confidence-track">
        <div className={`confidence-fill fill-${status}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="confidence-num">{pct}%</span>
    </div>
  );
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children && <p className="page-sub">{children}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="empty">
      {Icon && <div className="empty-icon"><Icon size={22} strokeWidth={1.6} /></div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function FullPageLoader() {
  return (
    <div className="full-loader">
      <Loader2 size={22} className="spin" />
    </div>
  );
}

export function Logo({ light }) {
  return (
    <span className={`logo ${light ? "logo-light" : ""}`}>
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="currentColor" className="logo-bg" />
        <path d="M9 23c0-8 5-13 14-14-1 9-6 14-14 14Zm0 0 8-8" className="logo-mark" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      <span>Plant Doctor</span>
    </span>
  );
}

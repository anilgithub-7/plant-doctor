import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, History, LayoutDashboard, BellRing, LogOut, Menu, MessagesSquare, ScanLine, Settings, X } from "lucide-react";
import { useAuth } from "../auth";
import { api } from "../api";
import { Logo } from "./ui";

const NAV = [
  ["/dashboard", "Overview", LayoutDashboard],
  ["/diagnose", "New diagnosis", ScanLine],
  ["/advisor", "Ask the advisor", MessagesSquare],
  ["/reminders", "Reminders", BellRing],
  ["/history", "Scan history", History],
  ["/library", "Disease library", BookOpen],
  ["/settings", "Settings", Settings],
];

export default function AppShell() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [health, setHealth] = useState(null);
  const [due, setDue] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setOpen(false);
    api.dueCount().then((d) => setDue(d.count)).catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    const check = () => api.health().then(setHealth).catch(() => setHealth(null));
    check();
    const t = setInterval(check, 20000);
    return () => clearInterval(t);
  }, []);

  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="shell">
      <header className="mobile-bar">
        <Logo />
        <button className="icon-btn" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-top">
          <Logo />
        </div>
        <nav className="side-nav">
          {NAV.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `side-link ${isActive ? "active" : ""}`}>
              <Icon size={18} strokeWidth={1.8} />
              {label}
              {to === "/reminders" && due > 0 && <span className="nav-badge" aria-label={`${due} due`}>{due}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="side-status">
          <p className="side-label">Models</p>
          <StatusLine label="Vision model" ok={health?.vlm} />
          {user.detection_mode === "hybrid" && <StatusLine label="Leaf classifier (CNN)" ok={health?.cnn} />}
        </div>

        <div className="side-user">
          <div className="avatar">{initials}</div>
          <div className="side-user-text">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button className="icon-btn" title="Sign out" onClick={() => { signOut(); navigate("/login"); }}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <main className="main">
        <div className="main-inner">
          <Outlet context={{ health }} />
        </div>
      </main>
    </div>
  );
}

function StatusLine({ label, ok }) {
  return (
    <div className="status-line">
      <span className={`dot ${ok ? "dot-on" : "dot-off"}`} />
      <span>{label}</span>
      <span className="status-word">{ok === undefined ? "…" : ok ? "Ready" : "Offline"}</span>
    </div>
  );
}

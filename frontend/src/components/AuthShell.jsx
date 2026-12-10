import { Link } from "react-router-dom";
import { Logo } from "./ui";
import LeafSpecimen from "./LeafSpecimen";

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <section className="auth-art">
        <Link to="/"><Logo light /></Link>
        <div className="auth-art-body">
          <LeafSpecimen />
          <blockquote>
            "Most crop losses start as a few spots on a lower leaf. Catching them that early is the whole game."
          </blockquote>
          <p className="auth-art-note">Field note, early blight season</p>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-logo"><Link to="/"><Logo /></Link></div>
        <div className="auth-card">
          <h1>{title}</h1>
          {subtitle && <p className="auth-sub">{subtitle}</p>}
          {children}
        </div>
        {footer && <div className="auth-footer">{footer}</div>}
      </section>
    </div>
  );
}

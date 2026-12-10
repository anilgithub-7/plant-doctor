import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { Logo } from "../components/ui";

export default function NotFound() {
  const { user } = useAuth();
  return (
    <div className="notfound">
      <Logo />
      <p className="nf-code">404</p>
      <h1>This page has wilted.</h1>
      <p>The link may be broken, or the page may have moved.</p>
      <Link to={user ? "/dashboard" : "/"} className="btn btn-primary">{user ? "Back to overview" : "Go to the home page"}</Link>
    </div>
  );
}

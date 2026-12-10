import { Component } from "react";
import { AlertTriangle } from "lucide-react";

/** Shows a readable message instead of a blank page if a page crashes. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <AlertTriangle size={26} strokeWidth={1.6} />
        <h1>Something went wrong on this page</h1>
        <p>Your data is safe. Try reloading, or go back to the overview.</p>
        <pre>{String(this.state.error.message || this.state.error)}</pre>
        <div className="row-gap">
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload page</button>
          <a className="btn btn-secondary" href="/dashboard">Back to overview</a>
        </div>
      </div>
    );
  }
}

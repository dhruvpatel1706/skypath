import { Component, type ReactNode } from "react";

/** Catches a rendering bug so the page shows a message instead of going blank. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold">Something broke on this page</h1>
        <p className="mt-2 text-muted">Reloading usually fixes it.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 h-10 rounded-lg bg-signal px-5 font-semibold text-on-signal hover:bg-signal-hover"
        >
          Reload
        </button>
      </main>
    );
  }
}

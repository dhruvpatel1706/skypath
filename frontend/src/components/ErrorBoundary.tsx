import { Component, type ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Something broke on this page</h1>
        <p className="mt-2 text-muted">Reloading usually fixes it.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 h-11 rounded-full bg-accent px-6 font-medium text-white transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed"
        >
          Reload
        </button>
      </main>
    );
  }
}

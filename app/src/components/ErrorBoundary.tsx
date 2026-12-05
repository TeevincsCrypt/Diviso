import { Component, type ErrorInfo, type ReactNode } from "react";

/** Keeps a rendering bug on one page from blanking the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Diviso page error", error, info.componentStack);
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        <p className="font-semibold">This page hit a bug and couldn't be shown.</p>
        <p className="mt-1">Nothing was sent from your wallet. Reload the page; if it keeps happening, please open a GitHub issue with this message:</p>
        <pre className="mono mt-2 overflow-x-auto text-xs">{this.state.error.message}</pre>
      </div>
    );
  }
}

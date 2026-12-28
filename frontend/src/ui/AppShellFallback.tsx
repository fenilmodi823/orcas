import './AppShellFallback.css';

/**
 * Calm Liquid Glass workspace shell shown while lazy route chunks stream in.
 * Token-pure and dependency-free so it stays in the initial entry payload.
 */
export function AppShellFallback() {
  return (
    <div
      className="app-shell-fallback"
      role="status"
      aria-label="Loading simulation workspace"
    >
      <div className="app-shell-fallback__topbar" aria-hidden="true">
        <span className="app-shell-fallback__bar app-shell-fallback__bar--brand" />
        <span className="app-shell-fallback__bar app-shell-fallback__bar--status" />
      </div>
    </div>
  );
}

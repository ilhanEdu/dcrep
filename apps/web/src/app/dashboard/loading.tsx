/** Shown while dashboard, mod, and admin pages fetch their data. */
export default function DashboardLoading() {
  return (
    <div className="loading-wrap">
      <div className="spinner" />
      <span>Loading…</span>
    </div>
  );
}

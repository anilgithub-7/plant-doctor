export function formatDate(iso, opts = { day: "numeric", month: "short", year: "numeric" }) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString(undefined, opts);
}

export function formatDateTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return formatDate(iso);
}

export function scanStatus(scan) {
  if (scan.uncertain) return "uncertain";
  if (scan.healthy) return "healthy";
  return "diseased";
}

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** Find the library entry for a scan's plant + disease name. */
export function findLibraryId(diseases, scan) {
  const norm = (s) => (s || "").toLowerCase().replace(/[^a-z]/g, "");
  const hit = diseases.find((d) => norm(d.plant) === norm(scan.plant) && norm(d.name) === norm(scan.disease));
  return hit?.id;
}

const TOKEN_KEY = "pd_token";

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set: (t) => {
    try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  },
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = "GET", body, form } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";

  let res;
  try {
    res = await fetch(path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running?", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) window.dispatchEvent(new Event("pd:logout"));
  if (!res.ok) {
    const msg = typeof data.detail === "string" ? data.detail : "Something went wrong. Please try again.";
    throw new ApiError(msg, res.status);
  }
  return data;
}

export const api = {
  // auth
  register: (b) => request("/api/auth/register", { method: "POST", body: b }),
  login: (b) => request("/api/auth/login", { method: "POST", body: b }),
  verifyEmail: (token) => request("/api/auth/verify-email", { method: "POST", body: { token } }),
  resendVerification: (email) => request("/api/auth/resend-verification", { method: "POST", body: { email } }),
  forgotPassword: (email) => request("/api/auth/forgot-password", { method: "POST", body: { email } }),
  resetPassword: (token, password) => request("/api/auth/reset-password", { method: "POST", body: { token, password } }),
  me: () => request("/api/auth/me"),
  updateMe: (b) => request("/api/auth/me", { method: "PATCH", body: b }),
  changePassword: (b) => request("/api/auth/change-password", { method: "POST", body: b }),
  deleteAccount: (password) => request("/api/auth/delete-account", { method: "POST", body: { password } }),

  // app
  health: () => request("/api/health"),
  stats: () => request("/api/stats"),
  createScan: (file) => {
    const form = new FormData();
    form.append("file", file);
    return request("/api/scans", { method: "POST", form });
  },
  scans: (q = "", status = "") => request(`/api/scans?q=${encodeURIComponent(q)}&status=${status}`),
  scan: (id) => request(`/api/scans/${id}`),
  saveNotes: (id, notes) => request(`/api/scans/${id}`, { method: "PATCH", body: { notes } }),
  deleteScan: (id) => request(`/api/scans/${id}`, { method: "DELETE" }),
  chat: (id, question) => request(`/api/scans/${id}/chat`, { method: "POST", body: { question } }),
  addFollowup: (id, file) => {
    const form = new FormData();
    form.append("file", file);
    return request(`/api/scans/${id}/followups`, { method: "POST", form });
  },
  reminders: (includeDone = false) => request(`/api/reminders?include_done=${includeDone}`),
  dueCount: () => request("/api/reminders/due-count"),
  addReminder: (b) => request("/api/reminders", { method: "POST", body: b }),
  updateReminder: (id, b) => request(`/api/reminders/${id}`, { method: "PATCH", body: b }),
  deleteReminder: (id) => request(`/api/reminders/${id}`, { method: "DELETE" }),
  conversations: () => request("/api/advisor"),
  conversation: (id) => request(`/api/advisor/${id}`),
  ask: (question, conversation_id) => request("/api/advisor", { method: "POST", body: { question, conversation_id } }),
  deleteConversation: (id) => request(`/api/advisor/${id}`, { method: "DELETE" }),
  exportCsv: async () => {
    const res = await fetch("/api/scans-export.csv", { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
    if (!res.ok) throw new ApiError("Could not export your scans.", res.status);
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: "plant-doctor-scans.csv" });
    a.click();
    URL.revokeObjectURL(url);
  },
  diseases: () => request("/api/diseases"),
  disease: (id) => request(`/api/diseases/${encodeURIComponent(id)}`),
};

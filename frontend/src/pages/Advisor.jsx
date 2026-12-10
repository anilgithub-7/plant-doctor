import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MessagesSquare, Plus, Send, Trash2 } from "lucide-react";
import { api } from "../api";
import { Alert, PageHeader } from "../components/ui";
import { timeAgo } from "../lib/format";

const STARTERS = [
  "My tomato leaves are curling upward. What could cause it?",
  "How often should I water chilli plants in summer?",
  "What is a good organic fertiliser for leafy vegetables?",
  "How do I stop aphids without chemicals?",
];

export default function Advisor() {
  const { id } = useParams();
  const convId = id ? Number(id) : null;
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const logRef = useRef();

  const loadList = () => api.conversations().then(setList).catch((e) => setError(e.message));
  useEffect(() => { loadList(); }, []);

  useEffect(() => {
    setError("");
    if (!convId) { setMessages([]); return; }
    // Skip the reload when we just created this conversation ourselves.
    if (loading) return;
    api.conversation(convId).then((c) => setMessages(c.messages)).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, loading]);

  const send = async (text) => {
    const q = text.trim();
    if (!q || loading) return;
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setLoading(true);
    try {
      const res = await api.ask(q, convId);
      setMessages((m) => [...m, { role: "assistant", content: res.answer }]);
      if (!convId) navigate(`/advisor/${res.conversation_id}`, { replace: true });
      loadList();
    } catch (e) {
      setMessages((m) => [...m, { role: "error", content: e.message }]);
    } finally {
      setLoading(false);
    }
  };

  const remove = async (cid) => {
    if (!window.confirm("Delete this conversation?")) return;
    await api.deleteConversation(cid).catch((e) => setError(e.message));
    if (cid === convId) navigate("/advisor");
    loadList();
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Plant advisor" title="Ask the advisor">
        Ask anything about crops, pests, watering, soil or fertiliser. No photo needed.
      </PageHeader>
      {error && <Alert tone="error">{error}</Alert>}

      <div className="advisor">
        <aside className="panel advisor-list">
          <Link to="/advisor" className="btn btn-primary btn-block"><Plus size={16} /> New conversation</Link>
          {list.length === 0 && <p className="muted small">Your conversations will appear here.</p>}
          {list.map((c) => (
            <div key={c.id} className={`conv ${c.id === convId ? "active" : ""}`}>
              <Link to={`/advisor/${c.id}`}>
                <span className="conv-title">{c.title}</span>
                <span className="conv-time">{timeAgo(c.updated_at)}</span>
              </Link>
              <button className="icon-btn" aria-label="Delete conversation" onClick={() => remove(c.id)}><Trash2 size={15} /></button>
            </div>
          ))}
        </aside>

        <section className="panel chat advisor-chat">
          <div className="chat-log" ref={logRef}>
            {messages.length === 0 && !loading && (
              <div className="advisor-empty">
                <MessagesSquare size={28} strokeWidth={1.5} />
                <p>Start with a question, or try one of these:</p>
                <div className="chat-suggest">
                  {STARTERS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
                </div>
              </div>
            )}
            {messages.map((m, i) => <div key={i} className={`msg msg-${m.role}`}>{m.content}</div>)}
            {loading && <div className="msg msg-assistant typing"><i /><i /><i /></div>}
          </div>
          <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input className="input" value={input} onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about any plant problem, in English or नेपाली" maxLength={2000} autoFocus />
            <button className="btn btn-primary btn-icon" disabled={!input.trim() || loading} aria-label="Send"><Send size={16} /></button>
          </form>
          <p className="muted small advisor-note">Advice is AI-generated. Confirm with a local agronomist and follow product labels.</p>
        </section>
      </div>
    </div>
  );
}

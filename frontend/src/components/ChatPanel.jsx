import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { api } from "../api";

const SUGGESTIONS = ["Is the fruit still safe to eat?", "Will it spread to my other plants?", "How soon should I see improvement?"];

export default function ChatPanel({ scanId, disease, initial }) {
  const [messages, setMessages] = useState(initial);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef();

  // Scroll only the chat log, never the whole page. (Braces matter: an effect must not
  // return a value, or React treats it as a cleanup function.)
  useEffect(() => {
    const log = endRef.current?.parentElement;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, loading]);

  const send = async (text) => {
    const q = text.trim();
    if (!q || loading) return;
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setLoading(true);
    try {
      const { answer } = await api.chat(scanId, q);
      setMessages((m) => [...m, { role: "assistant", content: answer }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "error", content: e.message }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel chat no-print">
      <div className="panel-head">
        <h2>Ask about {disease.toLowerCase() === "unknown" ? "this leaf" : disease}</h2>
      </div>
      <div className="chat-log">
        {messages.length === 0 && !loading && (
          <div className="chat-suggest">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>{m.content}</div>
        ))}
        {loading && <div className="msg msg-assistant typing"><i /><i /><i /></div>}
        <div ref={endRef} />
      </div>
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a follow-up question" maxLength={1000} />
        <button className="btn btn-primary btn-icon" disabled={!input.trim() || loading} aria-label="Send"><Send size={16} /></button>
      </form>
    </section>
  );
}

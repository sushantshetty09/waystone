"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { MessageCircleQuestion, Send, X } from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface AssistantChatProps {
  initialPrompt?: string;
  onClose?: () => void;
}

export default function AssistantChat({ initialPrompt, onClose }: AssistantChatProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sentPromptRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const handleSend = useCallback(
    async (text?: string) => {
      const prompt = text || input.trim();
      if (!prompt || loading) return;
      setInput("");

      const userMsg: ChatMessage = { role: "user", content: prompt };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        const apiKey = process.env.NEXT_PUBLIC_GEMINI_KEY;
        if (!apiKey) {
          setMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content:
                "Gemini API key not configured. Set NEXT_PUBLIC_GEMINI_KEY in your environment variables.",
            },
          ]);
          setLoading(false);
          return;
        }

        const systemPrompt =
          "You are the shipment assistant for Waystone, an expert logistics analyst. Diagnose shipment delays, predict route risks, analyze supply chain bottlenecks. Be concise, precise, and professional.";

        const history = messagesRef.current;
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents: [
                ...history.map((m) => ({
                  role: m.role === "assistant" ? "model" : "user",
                  parts: [{ text: m.content }],
                })),
                { role: "user", parts: [{ text: prompt }] },
              ],
            }),
          }
        );

        if (!res.ok) {
          throw new Error(`Gemini API error: ${res.status}`);
        }

        const data = await res.json();
        const reply =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          "I could not generate a response. Please try again.";

        setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Error: ${err instanceof Error ? err.message : "Could not reach the assistant."}`,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [input, loading]
  );

  useEffect(() => {
    if (!initialPrompt) {
      sentPromptRef.current = undefined;
      return;
    }
    setOpen(true);
    // handleSend changes identity on every keystroke and reply, so guard against resending.
    if (loading || sentPromptRef.current === initialPrompt) return;
    sentPromptRef.current = initialPrompt;
    handleSend(initialPrompt);
  }, [initialPrompt, handleSend, loading]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  function handleClose() {
    setOpen(false);
    onClose?.();
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn btn-primary fixed bottom-5 right-5 z-[90] !min-h-[48px] shadow-[var(--shadow-lg)]"
        >
          <MessageCircleQuestion className="w-5 h-5" /> Ask Waystone
        </button>
      )}

      {open && <div className="fixed inset-0 z-[98] bg-black/60 sm:hidden" onClick={handleClose} />}

      <div
        role="dialog"
        aria-label="Shipment assistant"
        className={`fixed right-0 top-0 z-[99] flex h-dvh flex-col border-l border-[var(--border)] bg-[var(--surface)] transition-[transform,visibility] duration-300 ${open ? "visible translate-x-0 shadow-[var(--shadow-lg)]" : "invisible translate-x-full"}`}
        style={{ width: "var(--panel-w)" }}
      >
        <div className="flex h-16 flex-shrink-0 items-center justify-between border-b border-[var(--border)] pl-5 pr-3">
          <h2 className="text-lg font-extrabold tracking-[-0.03em]">Ask Waystone</h2>
          <button type="button" onClick={handleClose} className="icon-btn" aria-label="Close assistant"><X className="w-5 h-5" /></button>
        </div>

        <div ref={scrollRef} className="flex-grow overflow-y-auto p-5 space-y-4" aria-live="polite">
          {messages.length === 0 && (
            <div>
              <p className="text-[var(--text-secondary)]">Ask about a delay, a route or a risk. To ask about one shipment, use its Ask button in the table.</p>
              <div className="mt-5 border-t border-[var(--border)]">
                {["What usually causes delays on long routes?", "How do I reduce driver stop time?", "How does rain change an ETA?"].map((q) => (
                  <button key={q} type="button" onClick={() => handleSend(q)} className="block w-full border-b border-[var(--border)] py-3 text-left font-semibold text-[var(--link)] hover:underline">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`whitespace-pre-wrap text-[15px] leading-relaxed ${msg.role === "user" ? "ml-10 rounded-md bg-[var(--surface-elevated)] px-4 py-3" : ""}`}
            >
              {msg.content}
            </div>
          ))}

          {loading && (
            <div className="flex gap-1.5 py-2" role="status" aria-label="Writing a reply">
              <div className="typing-dot" /><div className="typing-dot" /><div className="typing-dot" />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); handleSend(); }}
          className="flex flex-shrink-0 gap-2 border-t border-[var(--border)] p-4"
        >
          <input ref={inputRef} type="text" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Your question" placeholder="Type a question" className="field" />
          <button type="submit" disabled={loading || !input.trim()} className="btn btn-primary !px-4" aria-label="Send"><Send className="w-4 h-4" /></button>
        </form>
      </div>
    </>
  );
}

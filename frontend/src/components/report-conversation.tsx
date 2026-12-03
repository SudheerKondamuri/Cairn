"use client";
import { useState, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRemote } from "@/lib/use-remote";
import { safeRandomUUID } from "@/lib/reports";

type Turn = {
  position: number;
  question: string;
  answer: {
    summary: string;
    mode: string;
    model?: string;
    citations: { id: string; text: string }[];
  };
};

export function ReportConversation({ id }: { id: string }) {
  const url = "/api/workspace/investigations/" + id + "/conversation";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedFinding = searchParams.get("finding") || "";
  const selectedBaseline = searchParams.get("baseline") || "";

  const { data, error, reload } = useRemote<{
    turns: Turn[];
    model_available: boolean;
    model_name: string | null;
  }>(url);
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState("offline");
  const [customUrl, setCustomUrl] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [customKey, setCustomKey] = useState("");
  const [includeDetails, setIncludeDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testNotice, setTestNotice] = useState("");
  const [failure, setFailure] = useState("");
  const retry = useRef({ body: "", key: "" });

  function clearCustomCredentials() {
    setCustomUrl("");
    setCustomModel("");
    setCustomKey("");
    setTestNotice("");
    setIncludeDetails(false);
    setMode("offline");
  }

  async function testCustomEndpoint() {
    if (testing) return;
    setTesting(true);
    setTestNotice("");
    setFailure("");
    try {
      const res = await fetch("/api/workspace/chat/test-endpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: {
            base_url: customUrl,
            model: customModel,
            api_key: customKey,
          },
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFailure(body.message || body.error || "Endpoint test failed.");
        return;
      }
      setTestNotice(`Connection succeeded using ${body.model || customModel} (synthetic probe, no report data sent).`);
    } catch {
      setFailure("Unable to reach the endpoint test handler.");
    } finally {
      setTesting(false);
    }
  }

  function jumpToCitation(citationId: string) {
    if (citationId.startsWith("finding-")) {
      const fid = citationId.slice("finding-".length);
      const next = new URLSearchParams(searchParams.toString());
      next.set("tab", "overview");
      next.set("finding", fid);
      router.replace(`${pathname}?${next.toString()}#finding-detail`, { scroll: true });
      return;
    }
    if (/^e-\d+/.test(citationId)) {
      const next = new URLSearchParams(searchParams.toString());
      next.set("tab", "evidence");
      router.replace(`${pathname}?${next.toString()}#evidence-${citationId}`, { scroll: true });
    }
  }

  return (
    <section id="report-conversation" className="content-panel report-conversation-panel">
      <div className="conversation-header">
        <div>
          <h2>Ask about this report</h2>
          <p className="field-hint">
            Grounded strictly on recorded observations, coverage facts, and authorized revisions.
          </p>
        </div>
      </div>
      {(selectedFinding || selectedBaseline) && (
        <p className="field-hint context-pinned-chip">
          Context pinned:
          {selectedFinding ? ` finding ${selectedFinding}` : ""}
          {selectedFinding && selectedBaseline ? " ·" : ""}
          {selectedBaseline ? ` comparison baseline ${selectedBaseline}` : ""}.
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" className="text-button" onClick={reload}>
            Retry
          </button>
        </p>
      )}
      {!data && !error && (
        <p className="field-hint" role="status">
          Loading saved questions…
        </p>
      )}
      {data?.turns.map((t) => (
        <article key={t.position}>
          <h3>{t.question}</h3>
          <p>{t.answer.summary}</p>
          {t.answer.model && (
            <p className="field-hint">Answered via {t.answer.model}</p>
          )}
          <ul>
            {t.answer.citations.map((c) => {
              const clickable = c.id.startsWith("finding-") || /^e-\d+/.test(c.id);
              return (
                <li key={c.id}>
                  {c.text}{" "}
                  {clickable ? (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => jumpToCitation(c.id)}
                    >
                      <code>[{c.id}]</code>
                    </button>
                  ) : (
                    <code>[{c.id}]</code>
                  )}
                </li>
              );
            })}
          </ul>
        </article>
      ))}
      {data && (
        <form
          className="report-conversation-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !question.trim()) return;
            setBusy(true);
            setFailure("");
            const scopeExtras = {
              ...(selectedFinding ? { finding_id: selectedFinding } : {}),
              ...(selectedBaseline ? { baseline_id: selectedBaseline } : {}),
            };
            const payload =
              mode === "custom"
                ? {
                    question,
                    mode,
                    include_details: includeDetails,
                    ...scopeExtras,
                    endpoint: {
                      base_url: customUrl,
                      model: customModel,
                      api_key: customKey,
                    },
                  }
                : mode === "model"
                  ? { question, mode, include_details: includeDetails, ...scopeExtras }
                  : { question, mode, ...scopeExtras };
            const body = JSON.stringify(payload);
            if (retry.current.body !== body)
              retry.current = { body, key: safeRandomUUID() };
            try {
              const response = await fetch(url, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Idempotency-Key": retry.current.key,
                },
                body,
              });
              if (!response.ok) throw Error((await response.json()).error);
              setQuestion("");
              retry.current = { body: "", key: "" };
              reload();
            } catch (err) {
              setFailure(
                err instanceof Error ? err.message : "Could not save question.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="suggested-prompts" role="group" aria-label="Suggested questions">
            {[
              "What checks are covered?",
              "Why was this flagged?",
              "What should I change?",
              ...(selectedBaseline ? ["What did the new revision change?"] : []),
            ].map((promptText) => (
              <button
                key={promptText}
                type="button"
                className="prompt-chip"
                onClick={() => setQuestion(promptText)}
              >
                {promptText}
              </button>
            ))}
          </div>
          <label>
            Question
            <textarea
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={1200}
              rows={2}
              placeholder="What evidence supports this verdict, or what changed in this revision?"
            />
          </label>
          <label>
            Answer method
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setTestNotice("");
                setFailure("");
              }}
            >
              <option value="offline">Local evidence lookup</option>
              {data.model_available && (
                <option value="model">
                  Workspace model · {data.model_name}
                </option>
              )}
              <option value="custom">Use my own LLM endpoint</option>
            </select>
          </label>
          {mode === "custom" && (
            <div className="github-fields">
              <label>
                OpenAI-compatible base URL
                <input
                  type="url"
                  required
                  value={customUrl}
                  onChange={(e) => {
                    setCustomUrl(e.target.value);
                    setTestNotice("");
                  }}
                  placeholder="https://api.example.com/v1 or http://127.0.0.1:11434/v1"
                  maxLength={500}
                />
              </label>
              <label>
                Model name
                <input
                  required
                  value={customModel}
                  onChange={(e) => {
                    setCustomModel(e.target.value);
                    setTestNotice("");
                  }}
                  placeholder="qwen2.5-coder:32b"
                  maxLength={160}
                />
              </label>
              <label>
                API key · optional (used once, never saved)
                <input
                  type="password"
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                  placeholder="Optional Bearer token"
                  autoComplete="off"
                  maxLength={500}
                />
              </label>
              <div className="entry-actions">
                <button
                  type="button"
                  className="subtle-button"
                  disabled={testing || !customUrl.trim() || !customModel.trim()}
                  onClick={() => void testCustomEndpoint()}
                >
                  {testing ? "Testing connection…" : "Test connection"}
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={clearCustomCredentials}
                >
                  Clear credentials
                </button>
              </div>
              {testNotice && (
                <p role="status" className="field-hint">
                  {testNotice}
                </p>
              )}
            </div>
          )}
          {(mode === "model" || mode === "custom") && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={includeDetails}
                onChange={(e) => setIncludeDetails(e.target.checked)}
              />
              Include claim text, source excerpts, and request observations
            </label>
          )}
          <p>
            {mode === "custom"
              ? "Sends this question and selected report facts to your specified endpoint for this request only. Credentials are never stored in Cairn; switching model destinations starts a fresh destination context."
              : mode === "model"
                ? "Sends this question and selected report facts to the administrator’s configured endpoint. Switching destinations never carries unapproved prior questions."
                : "Local lookup retrieves recorded facts by topic without external network calls."}
          </p>
          <button
            className="button primary-button"
            disabled={busy || !question.trim()}
          >
            {busy ? "Answering…" : "Ask question"}
          </button>
          {failure && <p role="alert">{failure}</p>}
        </form>
      )}
    </section>
  );
}

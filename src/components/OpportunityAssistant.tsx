import { useState, type FormEvent } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import {
  useChatAboutOpportunityMutation,
  useExplainOpportunityMutation,
} from "../api/opportunityApi";
import type { ApiErrorShape } from "../api/baseApi";
import type { ChatMessage, StrategyType } from "../api/types";

const HISTORY_LIMIT = 20;
const MESSAGE_MAX_LENGTH = 500;

interface OpportunityAssistantProps {
  symbol: string;
  strategy: StrategyType;
  reason: string;
}

/**
 * The rule-based `reason` string is always shown as the immediate,
 * zero-latency summary. Everything below it is optional and opt-in - the
 * actual Claude/OpenAI-backed explanation and chat only fire when the user
 * asks, so a quiet page never spends AI cost on its own.
 */
export function OpportunityAssistant({ symbol, strategy, reason }: OpportunityAssistantProps) {
  const [explain, explainState] = useExplainOpportunityMutation();
  const [chat, chatState] = useChatAboutOpportunityMutation();
  const [explanation, setExplanation] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");

  const handleExplain = async () => {
    try {
      const result = await explain({ symbol, strategy }).unwrap();
      setExplanation(result.explanation);
    } catch {
      // Surfaced below via explainState.isError.
    }
  };

  const handleAsk = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || chatState.isLoading) return;

    const history = messages.slice(-HISTORY_LIMIT);
    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(nextMessages);
    setQuestion("");

    try {
      const result = await chat({ symbol, strategy, message: trimmed, history }).unwrap();
      setMessages((current) => [...current, { role: "assistant", content: result.reply }]);
    } catch {
      setMessages((current) => [
        ...current,
        { role: "assistant", content: "Couldn't reach QuantPilot.AI just now - try again in a moment." },
      ]);
    }
  };

  return (
    <div className="ai-assistant">
      <p className="ai-base-reason">{reason}</p>

      {!explanation && (
        <button
          type="button"
          className="btn-secondary ai-explain-btn"
          onClick={handleExplain}
          disabled={explainState.isLoading}
        >
          {explainState.isLoading ? (
            <><Loader2 size={14} className="spin" /> Asking QuantPilot.AI…</>
          ) : (
            <><Sparkles size={14} /> Get AI explanation</>
          )}
        </button>
      )}
      {explainState.isError && (
        <p className="form-error">Couldn't generate an explanation right now. {(explainState.error as ApiErrorShape).message}</p>
      )}
      {explanation && <p className="ai-explanation-text">{explanation}</p>}

      <div className="ai-chat">
        {messages.length > 0 && (
          <div className="ai-chat-thread">
            {messages.map((message, index) => (
              <div key={index} className={`ai-bubble ${message.role}`}>
                {message.content}
              </div>
            ))}
            {chatState.isLoading && <div className="ai-bubble assistant thinking">Thinking…</div>}
          </div>
        )}

        <form className="ai-chat-form" onSubmit={handleAsk}>
          <input
            type="text"
            id={`ai-question-${symbol}-${strategy}`}
            placeholder="Ask about this setup - e.g. what's my max loss?"
            value={question}
            maxLength={MESSAGE_MAX_LENGTH}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <button type="submit" aria-label="Send" disabled={chatState.isLoading || !question.trim()}>
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  );
}

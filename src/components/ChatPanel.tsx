import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import type { ChatMessage } from '../shared/types';

const QUICK_CHAT_PHRASES = ['GG', 'Nice pass', 'Watch out', 'Rematch?'];

function formatChatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface RoomChatInlineProps {
  messages: ChatMessage[];
  connected: boolean;
  roomId: string;
  onSend: (text: string) => void;
}

/**
 * Compact inline chat section embedded inside the Multiplayer Lobby modal.
 */
export const RoomChatInline: React.FC<RoomChatInlineProps> = ({
  messages,
  connected,
  roomId,
  onSend,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!connected && !trimmed.startsWith('/')) return;
    onSend(trimmed);
    setDraft('');
  };

  return (
    <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[#eef0f5]">Room chat · {roomId}</span>
        <span className="text-[11px] text-[#646b78]">
          {connected ? 'Live channel' : 'Offline'}
        </span>
      </div>

      <div
        ref={listRef}
        className="h-28 overflow-y-auto space-y-1.5 pr-1 text-xs"
      >
        {messages.length === 0 ? (
          <div className="text-[#646b78] text-[11px] py-2">
            No messages in this room yet
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="leading-snug break-words">
              {m.isSystem ? (
                <span className="text-sky-300/90 text-[11px]">{m.text}</span>
              ) : (
                <>
                  <span className="font-mono text-[10px] text-[#646b78] mr-1.5 tabular-nums">
                    {formatChatTime(m.timestamp)}
                  </span>
                  <span className="font-medium mr-1.5" style={{ color: m.senderColor }}>
                    {m.senderName}:
                  </span>
                  <span className="text-[#eef0f5]">{m.text}</span>
                </>
              )}
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          maxLength={160}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message"
          className="flex-1 rounded-md bg-[#11141c] border border-[#eef0f5]/12 px-3 py-1.5 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
        />
        <button
          type="submit"
          disabled={!draft.trim() || (!connected && !draft.trim().startsWith('/'))}
          aria-label="Send message"
          className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-[#11141c] disabled:text-[#646b78] text-white px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
          Send
        </button>
      </form>
    </div>
  );
};

interface RoomChatDrawerProps {
  messages: ChatMessage[];
  connected: boolean;
  roomId: string;
  showQuickPhrases?: boolean;
  onSend: (text: string) => void;
  onClose: () => void;
}

/**
 * Lightweight, toggleable chat popover for the Race HUD and Title Screen.
 */
export const RoomChatDrawer: React.FC<RoomChatDrawerProps> = ({
  messages,
  connected,
  roomId,
  showQuickPhrases = false,
  onSend,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!connected && !trimmed.startsWith('/')) return;
    onSend(trimmed);
    setDraft('');
  };

  return (
    <div
      className="pointer-events-auto w-72 sm:w-80 rounded-lg bg-[#0b0d14]/95 border border-[#eef0f5]/12 p-4 shadow-2xl space-y-2.5"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center justify-between pb-2 border-b border-[#eef0f5]/8">
        <div className="font-display text-xs font-semibold text-[#eef0f5] truncate">
          Room chat <span className="text-[#a1a7b3] font-sans font-normal">· {roomId}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="p-1 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer transition-colors duration-150"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      <div ref={listRef} className="h-36 overflow-y-auto space-y-1.5 pr-1 text-xs">
        {messages.length === 0 ? (
          <div className="text-[#646b78] text-[11px] py-2 leading-relaxed">
            No messages in this room yet
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="leading-snug break-words">
              {m.isSystem ? (
                <span className="text-sky-300/90 text-[11px]">{m.text}</span>
              ) : (
                <>
                  <span className="font-medium mr-1.5" style={{ color: m.senderColor }}>
                    {m.senderName}:
                  </span>
                  <span className="text-[#eef0f5]">{m.text}</span>
                </>
              )}
            </div>
          ))
        )}
      </div>

      {showQuickPhrases && connected && (
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CHAT_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onSend(phrase)}
              className="rounded-md border bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/10 text-[#a1a7b3] hover:text-[#eef0f5] px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors duration-150"
            >
              {phrase}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          maxLength={160}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message"
          className="flex-1 min-w-0 rounded-md bg-[#11141c] border border-[#eef0f5]/12 px-2.5 py-1.5 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
        />
        <button
          type="submit"
          disabled={!draft.trim() || (!connected && !draft.trim().startsWith('/'))}
          aria-label="Send message"
          className="w-8 h-8 shrink-0 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-[#11141c] disabled:text-[#646b78] text-white flex items-center justify-center cursor-pointer transition-colors duration-150"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </form>
    </div>
  );
};

interface RecentChatFeedProps {
  messages: ChatMessage[];
}

/**
 * Subtle, non-blocking fading feed of the last 2 chat messages while the race chat drawer is closed.
 */
export const RecentChatFeed: React.FC<RecentChatFeedProps> = ({ messages }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (messages.length === 0) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [messages]);

  const recent = messages
    .filter((m) => !m.isSystem && now - m.timestamp < 6500)
    .slice(-2);

  if (recent.length === 0) return null;

  return (
    <div className="pointer-events-none flex flex-col gap-1 max-w-[260px]">
      {recent.map((m) => (
        <div
          key={m.id}
          className="rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/10 px-2.5 py-1 text-[11px] leading-snug truncate"
        >
          <span className="font-medium mr-1.5" style={{ color: m.senderColor }}>
            {m.senderName}:
          </span>
          <span className="text-[#eef0f5]">{m.text}</span>
        </div>
      ))}
    </div>
  );
};

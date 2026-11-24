import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import type { ChatMessage } from '../shared/types';

const QUICK_CHAT_PHRASES = ['GG!', 'Nice pass!', 'Watch out!', 'Rematch?'];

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
    <div className="border-t border-white/10 pt-4 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-200">Room Chat · {roomId}</span>
        <span className="text-[11px] text-slate-500">
          {connected ? 'Live room channel' : 'Offline'}
        </span>
      </div>

      <div
        ref={listRef}
        className="h-28 overflow-y-auto space-y-1.5 pr-1 text-xs"
      >
        {messages.length === 0 ? (
          <div className="text-slate-500 text-[11px] py-2">
            Say hello to players in this room.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="leading-snug break-words">
              {m.isSystem ? (
                <span className="text-sky-300/85 italic text-[11px]">{m.text}</span>
              ) : (
                <>
                  <span className="font-mono text-[10px] text-slate-500 mr-1.5 tabular-nums">
                    {formatChatTime(m.timestamp)}
                  </span>
                  <span className="font-semibold mr-1.5" style={{ color: m.senderColor }}>
                    {m.senderName}:
                  </span>
                  <span className="text-slate-100">{m.text}</span>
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
          placeholder={connected ? 'Message room...' : 'Type a message...'}
          className="flex-1 rounded-md bg-white/[0.04] border border-white/12 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
        />
        <button
          type="submit"
          disabled={!draft.trim() || (!connected && !draft.trim().startsWith('/'))}
          aria-label="Send message"
          className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-white/6 disabled:text-slate-500 text-white px-3 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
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
      className="pointer-events-auto w-72 sm:w-80 rounded-lg bg-[#090b10]/94 border border-white/14 p-3.5 shadow-2xl space-y-2.5"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center justify-between pb-2 border-b border-white/10">
        <div className="font-display text-xs font-bold text-white truncate">
          Room Chat <span className="text-slate-400 font-sans font-normal">· {roomId}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div ref={listRef} className="h-36 overflow-y-auto space-y-1.5 pr-1 text-xs">
        {messages.length === 0 ? (
          <div className="text-slate-400 text-[11px] py-2 leading-relaxed">
            No messages yet. Say hello to racers in your room.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="leading-snug break-words">
              {m.isSystem ? (
                <span className="text-sky-300/85 italic text-[11px]">{m.text}</span>
              ) : (
                <>
                  <span className="font-semibold mr-1.5" style={{ color: m.senderColor }}>
                    {m.senderName}:
                  </span>
                  <span className="text-slate-100">{m.text}</span>
                </>
              )}
            </div>
          ))
        )}
      </div>

      {showQuickPhrases && connected && (
        <div className="flex flex-wrap gap-1">
          {QUICK_CHAT_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onSend(phrase)}
              className="rounded border bg-white/[0.05] hover:bg-white/[0.12] border-white/10 text-slate-200 px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-colors"
            >
              {phrase}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          maxLength={160}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={connected ? 'Send a message...' : 'Type a message...'}
          className="flex-1 min-w-0 rounded-md bg-white/[0.04] border border-white/12 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
        />
        <button
          type="submit"
          disabled={!draft.trim() || (!connected && !draft.trim().startsWith('/'))}
          aria-label="Send message"
          className="w-8 h-8 shrink-0 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-white/6 disabled:text-slate-500 text-white flex items-center justify-center cursor-pointer transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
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
          className="rounded bg-[#090b10]/76 border border-white/10 px-2.5 py-1 text-[11px] leading-snug truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
        >
          <span className="font-semibold mr-1.5" style={{ color: m.senderColor }}>
            {m.senderName}:
          </span>
          <span className="text-slate-100">{m.text}</span>
        </div>
      ))}
    </div>
  );
};

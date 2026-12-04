import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Gift,
  LogIn,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import type {
  GiftWrapStyle,
  MoneyGiftRecord,
  PlayerProfile,
  PublicOnlinePlayer,
  RacerDirectoryEntry,
} from '../shared/types';
import {
  fetchRacerDirectory,
  fetchSentGifts,
  sendMoneyGiftAtomic,
} from '../game/accountSync';
import { soundFX } from '../game/audio';

interface SendMoneyModalProps {
  authUid: string | null;
  profile: PlayerProfile;
  infiniteCoins: boolean;
  onlinePlayers: PublicOnlinePlayer[];
  incomingGifts: MoneyGiftRecord[];
  initialRecipientName?: string | null;
  onUpdateProfile: (next: PlayerProfile) => void;
  onOpenPresent: (gift: MoneyGiftRecord) => void;
  onOpenSignIn: () => void;
  onClose: () => void;
}

type SendModalTab = 'online' | 'offline' | 'inbox' | 'sent';

const AMOUNT_PRESETS = [100, 250, 500, 1000, 5000] as const;

const WRAP_OPTIONS: Array<{
  id: GiftWrapStyle;
  name: string;
  swatchA: string;
  swatchB: string;
}> = [
  { id: 'crimson_gold', name: 'Crimson & Gold', swatchA: '#b91c1c', swatchB: '#fbbf24' },
  { id: 'frost_emerald', name: 'Frost & Emerald', swatchA: '#047857', swatchB: '#38bdf8' },
  { id: 'royal_obsidian', name: 'Royal Obsidian', swatchA: '#312e81', swatchB: '#f59e0b' },
  { id: 'candy_stripe', name: 'Candy Stripe', swatchA: '#e11d48', swatchB: '#f8fafc' },
];

function formatLastSeen(updatedAtMs: number): string {
  if (!Number.isFinite(updatedAtMs) || updatedAtMs <= 0) return 'Offline';
  const diffMs = Math.max(0, Date.now() - updatedAtMs);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Just logged off';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(updatedAtMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const SendMoneyModal: React.FC<SendMoneyModalProps> = ({
  authUid,
  profile,
  infiniteCoins,
  onlinePlayers,
  incomingGifts,
  initialRecipientName,
  onUpdateProfile,
  onOpenPresent,
  onOpenSignIn,
  onClose,
}) => {
  const [tab, setTab] = useState<SendModalTab>('online');
  const [racers, setRacers] = useState<RacerDirectoryEntry[]>([]);
  const [loadingRacers, setLoadingRacers] = useState(false);
  const [sentGifts, setSentGifts] = useState<MoneyGiftRecord[]>([]);
  const [loadingSent, setLoadingSent] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<RacerDirectoryEntry | null>(null);
  const [amountInput, setAmountInput] = useState<string>('250');
  const [wrapStyle, setWrapStyle] = useState<GiftWrapStyle>('crimson_gold');
  const [message, setMessage] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const loadDirectory = async () => {
    if (!authUid) return;
    setLoadingRacers(true);
    try {
      const list = await fetchRacerDirectory(50);
      setRacers(list.filter((r) => r.uid !== authUid));
    } catch {
      // Handled silently; list stays empty
    } finally {
      setLoadingRacers(false);
    }
  };

  const loadSent = async () => {
    if (!authUid) return;
    setLoadingSent(true);
    try {
      const list = await fetchSentGifts(authUid);
      setSentGifts(list);
    } catch {
      // Handled silently
    } finally {
      setLoadingSent(false);
    }
  };

  useEffect(() => {
    void loadDirectory();
  }, [authUid]);

  useEffect(() => {
    if (tab === 'sent') {
      void loadSent();
    }
  }, [tab, authUid]);

  const onlineNameSet = useMemo(() => {
    const s = new Set<string>();
    for (const p of onlinePlayers) {
      s.add(p.playerName.trim().toLowerCase());
    }
    return s;
  }, [onlinePlayers]);

  const { onlineRacers, offlineRacers } = useMemo(() => {
    const online: RacerDirectoryEntry[] = [];
    const offline: RacerDirectoryEntry[] = [];
    const sorted = [...racers].sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
    for (const r of sorted) {
      if (onlineNameSet.has(r.playerName.trim().toLowerCase())) {
        online.push(r);
      } else {
        offline.push(r);
      }
    }
    return { onlineRacers: online, offlineRacers: offline };
  }, [racers, onlineNameSet]);

  // If there are no online registered players on open (and no explicit recipient override), default to Offline Players
  useEffect(() => {
    if (initialRecipientName || loadingRacers) return;
    if (tab === 'online' && onlineRacers.length === 0 && offlineRacers.length > 0 && !selectedRecipient) {
      setTab('offline');
    }
  }, [onlineRacers.length, offlineRacers.length, loadingRacers, initialRecipientName]);

  // Pre-select recipient if launched directly from a racer row in Lobby
  useEffect(() => {
    if (!initialRecipientName || racers.length === 0) return;
    const norm = initialRecipientName.trim().toLowerCase();
    const match = racers.find((r) => r.playerName.trim().toLowerCase() === norm);
    if (match) {
      setSelectedRecipient(match);
      setTab(onlineNameSet.has(norm) ? 'online' : 'offline');
    }
  }, [initialRecipientName, racers, onlineNameSet]);

  const visibleRecipients = useMemo(() => {
    const base = tab === 'offline' ? offlineRacers : onlineRacers;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) => r.playerName.toLowerCase().includes(q));
  }, [tab, onlineRacers, offlineRacers, searchTerm]);

  const unlinkedOnlineGuests = useMemo(() => {
    if (tab !== 'online') return [];
    const registeredNames = new Set(onlineRacers.map((r) => r.playerName.trim().toLowerCase()));
    const selfLower = profile.playerName.trim().toLowerCase();
    const q = searchTerm.trim().toLowerCase();
    return onlinePlayers.filter((p) => {
      const lower = p.playerName.trim().toLowerCase();
      if (lower === selfLower || registeredNames.has(lower)) return false;
      return !q || lower.includes(q);
    });
  }, [tab, onlinePlayers, onlineRacers, profile.playerName, searchTerm]);

  const pendingIncomingCount = useMemo(
    () => incomingGifts.filter((g) => g.status === 'pending').length,
    [incomingGifts],
  );

  const selectedIsOnline = selectedRecipient
    ? onlineNameSet.has(selectedRecipient.playerName.trim().toLowerCase())
    : false;

  const parsedAmount = Math.floor(Number(amountInput) || 0);
  const amountValid = parsedAmount >= 10 && parsedAmount <= 100000;
  const hasEnoughCoins = infiniteCoins || profile.coins >= parsedAmount;
  const canSend = Boolean(authUid && selectedRecipient && amountValid && hasEnoughCoins && !sending);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !selectedRecipient || !canSend) return;
    soundFX.ensureUnlocked();
    setSending(true);
    setFeedback(null);

    try {
      const res = await sendMoneyGiftAtomic({
        senderUid: authUid,
        senderProfile: profile,
        recipientUid: selectedRecipient.uid,
        recipientName: selectedRecipient.playerName,
        amount: parsedAmount,
        wrapStyle,
        message,
      });

      if (!res.ok || !res.nextProfile) {
        setFeedback({ tone: 'error', text: res.errorMessage ?? 'Transfer failed' });
        return;
      }

      soundFX.playGiftSentChime();
      onUpdateProfile(res.nextProfile);
      const wrapName = WRAP_OPTIONS.find((w) => w.id === wrapStyle)?.name ?? 'Gift Box';
      setFeedback({
        tone: 'success',
        text: selectedIsOnline
          ? `Sent ${parsedAmount.toLocaleString()} CR wrapped in ${wrapName} to ${selectedRecipient.playerName}`
          : `Sent ${parsedAmount.toLocaleString()} CR wrapped in ${wrapName} to ${selectedRecipient.playerName}. Their 3D present opens on next login`,
      });
      setMessage('');
      void loadSent();
    } catch (err) {
      let friendly = 'Could not send present right now. Try again';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          friendly = parsed?.error || err.message;
        } catch {
          friendly = err.message;
        }
      }
      setFeedback({ tone: 'error', text: friendly });
    } finally {
      setSending(false);
    }
  };

  const isComposeTab = tab === 'online' || tab === 'offline';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080d]/85 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#a1a7b3]">
              <span>Player transfers</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-amber-300 tabular-nums font-semibold">
                {infiniteCoins ? '∞ CR' : `${profile.coins.toLocaleString()} CR`}
              </span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#eef0f5] mt-0.5">
              Send money &amp; presents
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Send Money"
            className="p-2 rounded-lg text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-[#11141c] border border-[#eef0f5]/10">
          <button
            type="button"
            onClick={() => setTab('online')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors tabular-nums ${
              tab === 'online' ? 'bg-[#eef0f5] text-[#07080d]' : 'text-[#a1a7b3] hover:text-[#eef0f5]'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Online ({onlineRacers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('offline')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors tabular-nums ${
              tab === 'offline' ? 'bg-[#eef0f5] text-[#07080d]' : 'text-[#a1a7b3] hover:text-[#eef0f5]'
            }`}
          >
            <UserMinus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Offline ({offlineRacers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors tabular-nums ${
              tab === 'inbox' ? 'bg-[#eef0f5] text-[#07080d]' : 'text-[#a1a7b3] hover:text-[#eef0f5]'
            }`}
          >
            <Gift className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Presents ({pendingIncomingCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('sent')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'sent' ? 'bg-[#eef0f5] text-[#07080d]' : 'text-[#a1a7b3] hover:text-[#eef0f5]'
            }`}
          >
            <Coins className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Sent</span>
          </button>
        </div>

        {!authUid ? (
          <div className="rounded-xl border border-[#eef0f5]/12 bg-[#11141c] p-5 text-center space-y-3">
            <div className="text-sm font-semibold text-[#eef0f5]">Cloud account required for player transfers</div>
            <p className="text-xs text-[#a1a7b3] max-w-md mx-auto leading-relaxed">
              Sign in with Google or Email to send CR to online or offline drivers and receive 3D wrapped presents on login.
            </p>
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex items-center gap-2 rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] px-4 py-2 text-xs font-semibold cursor-pointer transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />
              Sign in now
            </button>
          </div>
        ) : isComposeTab ? (
          <form onSubmit={(e) => void handleSend(e)} className="space-y-4">
            {tab === 'offline' && (
              <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#a1a7b3]">
                <Clock className="w-4 h-4 text-[#a1a7b3] shrink-0" strokeWidth={1.75} />
                <span>
                  Offline deliveries wait in the cloud — the recipient sees the 3D unwrapping when they next log in
                </span>
              </div>
            )}

            {/* Step 1: Select Recipient */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#eef0f5] flex items-center gap-1.5">
                  {tab === 'offline' ? (
                    <UserMinus className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                  )}
                  {tab === 'offline'
                    ? '1. Choose offline recipient'
                    : '1. Choose online recipient'}
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#646b78] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search driver"
                      className="w-40 rounded-lg bg-[#11141c] border border-[#eef0f5]/12 pl-8 pr-2.5 py-1.5 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadDirectory()}
                    disabled={loadingRacers}
                    title="Refresh registered racers"
                    className="p-1.5 rounded-lg bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRacers ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {loadingRacers && racers.length === 0 ? (
                <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] p-4 text-xs text-[#a1a7b3]">
                  Loading racer directory
                </div>
              ) : visibleRecipients.length === 0 && unlinkedOnlineGuests.length === 0 ? (
                <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] p-4 text-xs text-[#a1a7b3] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {tab === 'online'
                      ? 'No other signed-in drivers are online right now'
                      : 'No matching offline drivers found'}
                  </span>
                  {tab === 'online' && offlineRacers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTab('offline')}
                      className="text-[#eef0f5] hover:text-[#ff3b1f] font-medium cursor-pointer transition-colors"
                    >
                      Browse {offlineRacers.length} offline players
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {visibleRecipients.map((r) => {
                    const isSelected = selectedRecipient?.uid === r.uid;
                    const isOnline = onlineNameSet.has(r.playerName.trim().toLowerCase());
                    return (
                      <button
                        key={r.uid}
                        type="button"
                        onClick={() => setSelectedRecipient(r)}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#191d28] border-[#ff3b1f] text-[#eef0f5]'
                            : 'bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/10 text-[#eef0f5]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: r.paintColor }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{r.playerName}</div>
                            <div className="text-[11px] text-[#a1a7b3] truncate">
                              <span className="capitalize">{r.carModel}</span>
                              <span> · </span>
                              <span className={isOnline ? 'text-emerald-400 font-medium' : 'text-[#646b78]'}>
                                {isOnline ? 'Online now' : formatLastSeen(r.updatedAtMs ?? 0)}
                              </span>
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-[#ff3b1f] shrink-0" strokeWidth={1.75} />}
                      </button>
                    );
                  })}

                  {unlinkedOnlineGuests.map((guest) => (
                    <div
                      key={guest.socketId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#eef0f5]/8 bg-[#0b0d14] px-3 py-2 opacity-65"
                      title="Guest drivers must sign into a cloud account to receive coin gifts"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-xs shrink-0"
                          style={{ backgroundColor: guest.paintColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#a1a7b3] truncate">{guest.playerName}</div>
                          <div className="text-[11px] text-[#646b78] truncate">Guest · No cloud inbox</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 2: Amount & Wrap Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#eef0f5]/10">
              <div className="space-y-2">
                <label htmlFor="gift-amount-input" className="text-xs font-semibold text-[#eef0f5] block">
                  2. Amount to send (10 – 100,000 CR)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AMOUNT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(String(preset))}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold tabular-nums border cursor-pointer transition-colors ${
                        parsedAmount === preset
                          ? 'bg-[#eef0f5] text-[#07080d] border-[#eef0f5]'
                          : 'bg-[#11141c] hover:bg-[#191d28] text-[#eef0f5] border-[#eef0f5]/12'
                      }`}
                    >
                      {preset.toLocaleString()}
                    </button>
                  ))}
                </div>
                <input
                  id="gift-amount-input"
                  type="number"
                  min={10}
                  max={100000}
                  step={10}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full rounded-lg bg-[#11141c] border border-[#eef0f5]/12 px-3 py-2 font-mono text-sm font-semibold text-amber-300 tabular-nums focus:outline-none focus:border-[#eef0f5]/35"
                />
                {!hasEnoughCoins && (
                  <div className="text-xs text-rose-400 tabular-nums">
                    Insufficient CR balance ({profile.coins.toLocaleString()} CR available)
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-[#eef0f5] block">3. 3D gift wrap style</span>
                <div className="grid grid-cols-2 gap-2">
                  {WRAP_OPTIONS.map((w) => {
                    const active = wrapStyle === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setWrapStyle(w.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#191d28] border-[#ff3b1f] text-[#eef0f5]'
                            : 'bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/10 text-[#a1a7b3]'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-xs shrink-0 border border-[#eef0f5]/20 flex overflow-hidden">
                          <span className="w-1/2 h-full" style={{ backgroundColor: w.swatchA }} />
                          <span className="w-1/2 h-full" style={{ backgroundColor: w.swatchB }} />
                        </span>
                        <span className="truncate">{w.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 3: Optional Gift Note */}
            <div className="space-y-1.5">
              <label htmlFor="gift-note-input" className="text-xs font-semibold text-[#eef0f5] block">
                Gift note (optional, max 80 chars)
              </label>
              <input
                id="gift-note-input"
                type="text"
                maxLength={80}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a short gift note"
                className="w-full rounded-lg bg-[#11141c] border border-[#eef0f5]/12 px-3 py-2 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
              />
            </div>

            {feedback && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
                  feedback.tone === 'success'
                    ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                    : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[#a1a7b3]">
                {selectedRecipient
                  ? selectedIsOnline
                    ? `Sending live to ${selectedRecipient.playerName}`
                    : `Queueing gift for ${selectedRecipient.playerName} (opens on next login)`
                  : 'Select a recipient above'}
              </span>
              <button
                type="submit"
                disabled={!canSend}
                className="rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] disabled:opacity-45 text-[#eef0f5] px-5 py-2.5 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors tabular-nums"
              >
                <Gift className="w-4 h-4" strokeWidth={1.75} />
                {sending
                  ? 'Wrapping and sending'
                  : `Send ${amountValid ? parsedAmount.toLocaleString() : '0'} CR present`}
              </button>
            </div>
          </form>
        ) : tab === 'inbox' ? (
          <div className="space-y-2.5">
            {incomingGifts.length === 0 ? (
              <div className="rounded-xl border border-[#eef0f5]/10 bg-[#11141c] p-6 text-center text-xs text-[#a1a7b3]">
                No presents received yet. When another driver sends you CR, their 3D present arrives here
              </div>
            ) : (
              incomingGifts.map((gift) => {
                const isPending = gift.status === 'pending';
                return (
                  <div
                    key={gift.id}
                    className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                      isPending
                        ? 'bg-[#191d28] border-[#ff3b1f]/45'
                        : 'bg-[#11141c] border-[#eef0f5]/10'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: gift.senderColor }}
                        />
                        <span className="font-semibold text-[#eef0f5] truncate">From {gift.senderName}</span>
                        <span className="text-[#646b78]" aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-amber-300 tabular-nums">
                          {isPending ? 'Wrapped gift' : `+${gift.amount.toLocaleString()} CR`}
                        </span>
                      </div>
                      {gift.message && (
                        <p className="text-xs text-[#a1a7b3] truncate">"{gift.message}"</p>
                      )}
                    </div>

                    {isPending ? (
                      <button
                        type="button"
                        onClick={() => onOpenPresent(gift)}
                        className="shrink-0 rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Open 3D present
                      </button>
                    ) : (
                      <span className="shrink-0 text-xs font-medium text-emerald-400">
                        Opened
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {loadingSent && sentGifts.length === 0 ? (
              <div className="rounded-xl border border-[#eef0f5]/10 bg-[#11141c] p-6 text-center text-xs text-[#a1a7b3]">
                Loading sent history
              </div>
            ) : sentGifts.length === 0 ? (
              <div className="rounded-xl border border-[#eef0f5]/10 bg-[#11141c] p-6 text-center text-xs text-[#a1a7b3]">
                You haven&apos;t sent any coin presents yet
              </div>
            ) : (
              sentGifts.map((gift) => (
                <div
                  key={gift.id}
                  className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#eef0f5] truncate">To {gift.recipientName}</span>
                      <span className="text-[#646b78]" aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-amber-300 tabular-nums">
                        {gift.amount.toLocaleString()} CR
                      </span>
                    </div>
                    {gift.message && (
                      <p className="text-xs text-[#a1a7b3] truncate">"{gift.message}"</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium ${
                      gift.status === 'claimed' ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {gift.status === 'claimed' ? 'Opened' : 'Waiting for login'}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

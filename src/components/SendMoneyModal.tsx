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
        setFeedback({ tone: 'error', text: res.errorMessage ?? 'Transfer failed.' });
        return;
      }

      soundFX.playGiftSentChime();
      onUpdateProfile(res.nextProfile);
      const wrapName = WRAP_OPTIONS.find((w) => w.id === wrapStyle)?.name ?? 'Gift Box';
      setFeedback({
        tone: 'success',
        text: selectedIsOnline
          ? `Sent ${parsedAmount.toLocaleString()} CR wrapped in ${wrapName} to ${selectedRecipient.playerName}!`
          : `Sent ${parsedAmount.toLocaleString()} CR wrapped in ${wrapName} to ${selectedRecipient.playerName}. Their 3D present will open automatically when they log back on!`,
      });
      setMessage('');
      void loadSent();
    } catch (err) {
      let friendly = 'Could not send present right now. Please try again.';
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060c]/85 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0b0e16] border border-white/15 p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>Player Transfers</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-amber-300 tabular-nums font-semibold">
                {infiniteCoins ? '∞ CR' : `${profile.coins.toLocaleString()} CR`}
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
              Send Money &amp; Presents
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Send Money"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/10">
          <button
            type="button"
            onClick={() => setTab('online')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'online' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Online ({onlineRacers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('offline')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'offline' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserMinus className="w-3.5 h-3.5" />
            <span>Offline Players ({offlineRacers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'inbox' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Gift className="w-3.5 h-3.5" />
            <span>Presents ({pendingIncomingCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('sent')}
            className={`py-2 px-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'sent' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Sent History</span>
          </button>
        </div>

        {!authUid ? (
          <div className="rounded-lg border border-sky-400/35 bg-sky-500/10 p-5 text-center space-y-3">
            <div className="text-sm font-semibold text-white">Cloud Account Required for Player Transfers</div>
            <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
              Sign in with Google or Email to send CR to online or offline drivers and receive live 3D wrapped presents when you log in.
            </p>
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 px-4 py-2 text-xs font-bold cursor-pointer transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In Now
            </button>
          </div>
        ) : isComposeTab ? (
          <form onSubmit={(e) => void handleSend(e)} className="space-y-4">
            {tab === 'offline' && (
              <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-sky-100">
                <Clock className="w-4 h-4 text-sky-300 shrink-0" />
                <span>
                  Offline deliveries wait safely in the cloud — the recipient receives the 3D present unboxing animation the next time they log on.
                </span>
              </div>
            )}

            {/* Step 1: Select Recipient */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  {tab === 'offline' ? (
                    <UserMinus className="w-3.5 h-3.5 text-sky-300" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
                  )}
                  {tab === 'offline'
                    ? '1. Choose Offline Recipient'
                    : '1. Choose Online Recipient'}
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search driver..."
                      className="w-40 rounded-md bg-white/[0.04] border border-white/12 pl-7 pr-2.5 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadDirectory()}
                    disabled={loadingRacers}
                    title="Refresh registered racers"
                    className="p-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-slate-300 cursor-pointer transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRacers ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {loadingRacers && racers.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400">
                  Loading racer directory...
                </div>
              ) : visibleRecipients.length === 0 && unlinkedOnlineGuests.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-white/[0.02] p-4 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {tab === 'online'
                      ? 'No other signed-in drivers are online right now.'
                      : 'No matching offline drivers found yet.'}
                  </span>
                  {tab === 'online' && offlineRacers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTab('offline')}
                      className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                    >
                      Browse {offlineRacers.length} Offline Players →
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
                            ? 'bg-amber-400/15 border-amber-400 text-white'
                            : 'bg-white/[0.03] hover:bg-white/[0.06] border-white/10 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: r.paintColor }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{r.playerName}</div>
                            <div className="text-[11px] text-slate-400 truncate">
                              <span className="capitalize">{r.carModel}</span>
                              <span> · </span>
                              <span className={isOnline ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                                {isOnline ? 'Online now' : formatLastSeen(r.updatedAtMs ?? 0)}
                              </span>
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-amber-300 shrink-0" />}
                      </button>
                    );
                  })}

                  {unlinkedOnlineGuests.map((guest) => (
                    <div
                      key={guest.socketId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.015] px-3 py-2 opacity-65"
                      title="Guest drivers must sign into a cloud account to receive coin gifts"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-xs shrink-0"
                          style={{ backgroundColor: guest.paintColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-300 truncate">{guest.playerName}</div>
                          <div className="text-[11px] text-slate-500 truncate">Guest · No cloud inbox</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 2: Amount & Wrap Style */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-white/10">
              <div className="space-y-2">
                <label htmlFor="gift-amount-input" className="text-xs font-semibold text-slate-200 block">
                  2. Amount to Send (10 – 100,000 CR)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {AMOUNT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(String(preset))}
                      className={`px-2.5 py-1 rounded text-xs font-mono font-bold tabular-nums border cursor-pointer transition-colors ${
                        parsedAmount === preset
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border-white/12'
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
                  className="w-full rounded-md bg-white/[0.04] border border-white/12 px-3 py-2 font-mono text-sm font-bold text-amber-300 tabular-nums focus:outline-none focus:border-amber-400/65"
                />
                {!hasEnoughCoins && (
                  <div className="text-[11px] text-rose-300">
                    Insufficient CR balance ({profile.coins.toLocaleString()} CR available).
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-200 block">3. 3D Gift Wrap Style</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {WRAP_OPTIONS.map((w) => {
                    const active = wrapStyle === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setWrapStyle(w.id)}
                        className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-white/12 border-amber-400 text-white'
                            : 'bg-white/[0.03] hover:bg-white/[0.06] border-white/10 text-slate-300'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-xs shrink-0 border border-white/25"
                          style={{
                            background: `linear-gradient(135deg, ${w.swatchA} 55%, ${w.swatchB} 55%)`,
                          }}
                        />
                        <span className="truncate">{w.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 3: Optional Gift Note */}
            <div className="space-y-1.5">
              <label htmlFor="gift-note-input" className="text-xs font-semibold text-slate-200 block">
                Gift Note (Optional, max 80 chars)
              </label>
              <input
                id="gift-note-input"
                type="text"
                maxLength={80}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. Merry Christmas! Buy yourself an upgrade!"
                className="w-full rounded-md bg-white/[0.04] border border-white/12 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/65"
              />
            </div>

            {feedback && (
              <div
                className={`rounded-md px-3.5 py-2.5 text-xs font-medium border ${
                  feedback.tone === 'success'
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                    : 'bg-rose-500/15 border-rose-400/45 text-rose-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-400">
                {selectedRecipient
                  ? selectedIsOnline
                    ? `Sending live to ${selectedRecipient.playerName}`
                    : `Queueing gift for ${selectedRecipient.playerName} (opens on next login)`
                  : 'Select a recipient above'}
              </span>
              <button
                type="submit"
                disabled={!canSend}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 px-5 py-2.5 text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Gift className="w-4 h-4" />
                {sending
                  ? 'Wrapping & Sending...'
                  : `Send ${amountValid ? parsedAmount.toLocaleString() : '0'} CR Present`}
              </button>
            </div>
          </form>
        ) : tab === 'inbox' ? (
          <div className="space-y-2.5">
            {incomingGifts.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                No presents received yet. When another driver sends you CR, their 3D wrapped present will arrive right here!
              </div>
            ) : (
              incomingGifts.map((gift) => {
                const isPending = gift.status === 'pending';
                return (
                  <div
                    key={gift.id}
                    className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                      isPending
                        ? 'bg-amber-500/10 border-amber-400/45'
                        : 'bg-white/[0.02] border-white/10'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: gift.senderColor }}
                        />
                        <span className="font-bold text-white truncate">From {gift.senderName}</span>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-amber-300 tabular-nums">
                          {isPending ? 'Wrapped Gift' : `+${gift.amount.toLocaleString()} CR`}
                        </span>
                      </div>
                      {gift.message && (
                        <p className="text-xs text-slate-300 truncate">"{gift.message}"</p>
                      )}
                    </div>

                    {isPending ? (
                      <button
                        type="button"
                        onClick={() => onOpenPresent(gift)}
                        className="shrink-0 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Open 3D Present
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] font-medium text-emerald-300">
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
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                Loading sent history...
              </div>
            ) : sentGifts.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                You haven&apos;t sent any coin presents yet.
              </div>
            ) : (
              sentGifts.map((gift) => (
                <div
                  key={gift.id}
                  className="rounded-lg border border-white/10 bg-white/[0.03] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-white truncate">To {gift.recipientName}</span>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="font-mono font-bold text-amber-300 tabular-nums">
                        {gift.amount.toLocaleString()} CR
                      </span>
                    </div>
                    {gift.message && (
                      <p className="text-xs text-slate-400 truncate">"{gift.message}"</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${
                      gift.status === 'claimed' ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {gift.status === 'claimed' ? 'Opened' : 'Waiting for Login / Open'}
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

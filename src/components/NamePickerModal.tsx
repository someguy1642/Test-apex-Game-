import React, { useEffect, useRef, useState } from 'react';
import { Dices, ArrowRight } from 'lucide-react';

const SUGGESTED_CALLSIGNS = [
  'VIPER-1',
  'STRIKER',
  'PHANTOM',
  'FALCON-X',
  'BLITZ',
  'SHADOW-9',
  'COBALT',
  'MAVERICK',
  'NITRO-7',
  'SPECTRE',
];

interface NamePickerModalProps {
  initialName: string;
  isFirstVisit: boolean;
  onConfirm: (name: string) => void;
  onCancel?: () => void;
}

export const NamePickerModal: React.FC<NamePickerModalProps> = ({
  initialName,
  isFirstVisit,
  onConfirm,
  onCancel,
}) => {
  const [value, setValue] = useState(isFirstVisit && initialName === 'APEX-01' ? '' : initialName);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const pickRandom = () => {
    const choice = SUGGESTED_CALLSIGNS[Math.floor(Math.random() * SUGGESTED_CALLSIGNS.length)];
    setValue(choice);
    inputRef.current?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = value.trim().slice(0, 14);
    if (!clean) return;
    onConfirm(clean);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080d]/85 p-4">
      <div className="w-full max-w-sm rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-6 shadow-2xl space-y-4">
        <div className="space-y-1">
          <div className="text-[11px] font-medium text-[#ff3b1f]">
            Apex Overdrive
          </div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#eef0f5]">
            {isFirstVisit ? 'Choose your driver callsign' : 'Update driver callsign'}
          </h2>
          <p className="text-xs text-[#a1a7b3]">
            Shown on the race grid, leaderboard, and multiplayer chat
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              maxLength={14}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Callsign"
              className="flex-1 min-w-0 rounded-md bg-[#11141c] border border-[#eef0f5]/12 px-3.5 py-2.5 text-sm font-medium text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
            />
            <button
              type="button"
              onClick={pickRandom}
              title="Random callsign"
              aria-label="Generate random driver name"
              className="w-10 h-10 shrink-0 rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors duration-150"
            >
              <Dices className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {!isFirstVisit && onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 px-4 py-2.5 text-xs font-medium text-[#eef0f5] cursor-pointer transition-colors duration-150 whitespace-nowrap"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={!value.trim()}
              className="flex-1 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-[#11141c] disabled:text-[#646b78] text-white px-5 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap"
            >
              {isFirstVisit ? 'Start racing' : 'Save callsign'}
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

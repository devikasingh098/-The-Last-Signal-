import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, HelpCircle, Lock, Radio, Unlock, Wrench, X } from 'lucide-react';
import { audioEngine } from '../game/audio';
import { CABIN_LOCK_CODE } from '../game/data';
import { ItemIcon } from '../game/icons';
import { ItemId } from '../game/types';

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182921]/55 p-4">
      <div
        className={`animate-modal-in w-full ${maxWidth} rounded-2xl bg-[#fbf5e6] border-2 border-[#2a3f35] shadow-2xl overflow-hidden text-[#22352c]`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#f1e4c6] border-b border-[#d5c39c]">
          <div>
            <h2 className="font-display text-2xl font-bold leading-tight text-[#22352c]">{title}</h2>
            {subtitle && <p className="text-sm text-[#4a5f54] mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-[#364d42] hover:bg-[#e5d4ae] transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

/** Puzzle 2/Chest: Open campsite supply chest using the hidden Brass Key */
export function KeyChestModal({
  hasKey,
  alreadyOpened,
  onUnlock,
  onClose,
}: {
  hasKey: boolean;
  alreadyOpened: boolean;
  onUnlock: () => void;
  onClose: () => void;
}) {
  const [hintOpen, setHintOpen] = useState(false);

  return (
    <ModalFrame
      title="Campsite Supply Chest"
      subtitle={alreadyOpened ? 'Opened · Radio Battery collected' : 'A sturdy wooden chest secured with a small brass padlock'}
      onClose={onClose}
    >
      <div className="flex flex-col items-center text-center gap-5">
        <div className="w-24 h-24 rounded-2xl bg-[#e8d6ae] border border-[#c7b181] flex items-center justify-center">
          {alreadyOpened ? (
            <ItemIcon id="battery" className="w-14 h-14" />
          ) : hasKey ? (
            <ItemIcon id="brass_key" className="w-14 h-14" />
          ) : (
            <Lock className="w-11 h-11 text-[#6e5134]" />
          )}
        </div>

        {alreadyOpened ? (
          <p className="text-[#354b40] max-w-sm">
            The chest is already empty — you safely tucked the solar Radio Battery into your backpack.
          </p>
        ) : hasKey ? (
          <>
            <p className="text-[#354b40] max-w-sm">
              Your <strong>Brass Campsite Key</strong> fits smoothly into the padlock! Open the chest to retrieve the missing radio part inside.
            </p>
            <button
              onClick={() => {
                audioEngine.playSuccess();
                onUnlock();
              }}
              className="px-6 py-3 rounded-xl bg-[#2f6f4e] text-[#fbf5e6] font-semibold hover:bg-[#25593e] transition-colors flex items-center gap-2"
            >
              <Unlock className="w-4 h-4" />
              Unlock Chest &amp; Take Battery
            </button>
          </>
        ) : (
          <>
            <p className="text-[#354b40] max-w-sm">
              The brass padlock needs a matching key. Try reading the abandoned campsite journal and exploring nearby.
            </p>
            <button
              onClick={() => setHintOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2f6f4e] hover:underline"
            >
              <HelpCircle className="w-4 h-4" />
              {hintOpen ? 'Hide Hint' : 'Need a hint?'}
            </button>
            {hintOpen && (
              <div className="w-full rounded-xl bg-[#efe2c4] border border-[#d4be91] p-4 text-sm text-[#354b40]">
                Follow the dirt branch leading north-west from the campsite. Look for glowing yellow moss beside the red-capped mushrooms!
              </div>
            )}
          </>
        )}
      </div>
    </ModalFrame>
  );
}

/** Puzzle 3: Three-digit cabin lock using clues found in notes */
export function CabinLockModal({
  alreadyUnlocked,
  cluesFound,
  onSolve,
  onClose,
}: {
  alreadyUnlocked: boolean;
  cluesFound: { camp: boolean; lake: boolean; porch: boolean; photo: boolean };
  onSolve: () => void;
  onClose: () => void;
}) {
  const [digits, setDigits] = useState<[number, number, number]>([0, 0, 0]);
  const [hintTier, setHintTier] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const nudge = (idx: 0 | 1 | 2, delta: number) => {
    audioEngine.playClick();
    setFeedback(null);
    setDigits((prev) => {
      const next: [number, number, number] = [...prev];
      next[idx] = (next[idx] + delta + 10) % 10;
      return next;
    });
  };

  const tryOpen = () => {
    if (
      digits[0] === CABIN_LOCK_CODE[0] &&
      digits[1] === CABIN_LOCK_CODE[1] &&
      digits[2] === CABIN_LOCK_CODE[2]
    ) {
      audioEngine.playSuccess();
      onSolve();
    } else {
      audioEngine.playClick();
      setFeedback('The lock clicks softly, but does not open yet. Check your clues or try a hint.');
    }
  };

  return (
    <ModalFrame
      title="Cabin Lockbox"
      subtitle={alreadyUnlocked ? 'Unlocked · Precision Tuning Dial claimed' : 'Enter the 3-digit code from the island notes'}
      onClose={onClose}
    >
      {alreadyUnlocked ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-20 h-20 rounded-2xl bg-[#dff1e6] border border-[#92c9a9] flex items-center justify-center">
            <ItemIcon id="tuning_dial" className="w-12 h-12" />
          </div>
          <p className="text-[#354b40]">
            The lockbox is open and you already collected the <strong>Precision Tuning Dial</strong> (Radio Part 3 of 3).
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5">
          {/* Clue strip */}
          <div className="w-full grid grid-cols-3 gap-2 text-center text-xs">
            <div className={`rounded-xl p-2.5 border ${cluesFound.camp ? 'bg-[#e3f2e7] border-[#82b992]' : 'bg-[#efe4ca] border-[#d6c59d]'}`}>
              <div className="font-semibold text-[#22352c]">Camp Note</div>
              <div className="text-[#4b6155] mt-0.5 tabular-nums">{cluesFound.camp ? 'Digit: 4' : 'Not read'}</div>
            </div>
            <div className={`rounded-xl p-2.5 border ${cluesFound.lake ? 'bg-[#e3f2e7] border-[#82b992]' : 'bg-[#efe4ca] border-[#d6c59d]'}`}>
              <div className="font-semibold text-[#22352c]">Lake Bottle</div>
              <div className="text-[#4b6155] mt-0.5 tabular-nums">{cluesFound.lake ? 'Digit: 2' : 'Not read'}</div>
            </div>
            <div className={`rounded-xl p-2.5 border ${cluesFound.porch ? 'bg-[#e3f2e7] border-[#82b992]' : 'bg-[#efe4ca] border-[#d6c59d]'}`}>
              <div className="font-semibold text-[#22352c]">Porch Card</div>
              <div className="text-[#4b6155] mt-0.5 tabular-nums">{cluesFound.porch ? 'Digit: 7' : 'Not read'}</div>
            </div>
          </div>

          {/* Rotating 3-digit dial wheels */}
          <div className="flex items-center gap-4">
            {([0, 1, 2] as const).map((idx) => (
              <div key={idx} className="flex flex-col items-center gap-1">
                <button
                  onClick={() => nudge(idx, 1)}
                  className="w-16 h-10 rounded-lg bg-[#ede0c2] hover:bg-[#e1cfa4] border border-[#c9b281] flex items-center justify-center transition-colors"
                  aria-label={`Increase digit ${idx + 1}`}
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <div className="w-16 h-20 rounded-xl bg-[#263b32] text-[#f6c959] font-display text-4xl font-bold flex items-center justify-center tabular-nums border-2 border-[#3c574b] shadow-inner">
                  {digits[idx]}
                </div>
                <button
                  onClick={() => nudge(idx, -1)}
                  className="w-16 h-10 rounded-lg bg-[#ede0c2] hover:bg-[#e1cfa4] border border-[#c9b281] flex items-center justify-center transition-colors"
                  aria-label={`Decrease digit ${idx + 1}`}
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>

          {feedback && (
            <p className="text-sm text-[#b94b30] font-medium text-center">{feedback}</p>
          )}

          <div className="flex items-center gap-3 w-full">
            <button
              onClick={() => setHintTier((t) => Math.min(2, t + 1))}
              className="px-4 py-3 rounded-xl bg-[#ede0c2] hover:bg-[#e2d0a7] text-[#22352c] font-semibold text-sm flex items-center gap-1.5 transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
              {hintTier === 0 ? 'Hint' : hintTier === 1 ? 'Show Code' : 'Hint Shown'}
            </button>
            <button
              onClick={tryOpen}
              className="flex-1 px-5 py-3 rounded-xl bg-[#ee7b54] hover:bg-[#de6941] text-[#fbf5e6] font-semibold transition-colors"
            >
              Unlock Box
            </button>
          </div>

          {hintTier > 0 && (
            <div className="w-full rounded-xl bg-[#efe2c4] border border-[#d4be91] p-3.5 text-sm text-[#354b40] text-center">
              {hintTier === 1
                ? 'Order from the old photograph: Camp Note · Lake Bottle · Porch Postcard.'
                : 'The cabin lockbox code is 4 · 2 · 7.'}
            </div>
          )}
        </div>
      )}
    </ModalFrame>
  );
}

/** Repair step: install collected Battery, Copper Coil, and Tuning Dial */
export function RepairRadioModal({
  inventory,
  repaired,
  onRepairComplete,
  onClose,
}: {
  inventory: Partial<Record<ItemId, number>>;
  repaired: boolean;
  onRepairComplete: () => void;
  onClose: () => void;
}) {
  const parts: Array<{ id: ItemId; label: string; where: string }> = [
    { id: 'battery', label: 'Radio Battery', where: 'Green Forest chest' },
    { id: 'copper_coil', label: 'Copper Signal Coil', where: 'Crystal Lake shore' },
    { id: 'tuning_dial', label: 'Precision Tuning Dial', where: 'Abandoned Cabin lockbox' },
  ];
  const allReady = parts.every((p) => (inventory[p.id] ?? 0) > 0);

  return (
    <ModalFrame
      title="Radio Tower Console"
      subtitle={repaired ? 'Hardware restored · Ready to tune' : 'Install the three missing radio components'}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2.5">
          {parts.map((part) => {
            const has = (inventory[part.id] ?? 0) > 0;
            return (
              <div
                key={part.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border ${
                  has ? 'bg-[#e3f2e7] border-[#81ba92]' : 'bg-[#f1e5c8] border-[#d3c19a]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <ItemIcon id={part.id} className="w-9 h-9 shrink-0" />
                  <div>
                    <div className="font-semibold text-[#22352c]">{part.label}</div>
                    <div className="text-xs text-[#4f6559]">{has ? 'Collected' : `Find in ${part.where}`}</div>
                  </div>
                </div>
                {has ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#236341]">
                    <Check className="w-4 h-4" /> Ready
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#7b674b]">Missing</span>
                )}
              </div>
            );
          })}
        </div>

        <button
          onClick={() => {
            audioEngine.playSuccess();
            onRepairComplete();
          }}
          disabled={!allReady}
          className={`w-full py-3.5 px-5 rounded-xl font-semibold flex items-center justify-center gap-2 transition-colors ${
            allReady
              ? 'bg-[#2f6f4e] hover:bg-[#24593e] text-[#fbf5e6]'
              : 'bg-[#d9ceb5] text-[#6d6a60] cursor-not-allowed'
          }`}
        >
          <Wrench className="w-4 h-4" />
          {repaired ? 'Open Frequency Tuner' : allReady ? 'Install Components & Power Up' : 'Collect All 3 Parts First'}
        </button>
      </div>
    </ModalFrame>
  );
}

/** Puzzle 4: Connect the correct radio frequencies to decode the final message */
export function RadioFrequencyModal({
  onSolved,
  onClose,
}: {
  onSolved: () => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [freq, setFreq] = useState(2.2); // target 4.0
  const [amp, setAmp] = useState(32); // target 52
  const [hintOpen, setHintOpen] = useState(false);

  const targetFreq = 4.0;
  const targetAmp = 52;

  const freqDiff = Math.abs(freq - targetFreq);
  const ampDiff = Math.abs(amp - targetAmp);
  const clarity = Math.max(0, Math.min(1, 1 - freqDiff * 0.38 - ampDiff * 0.018));
  const lockedIn = clarity >= 0.92;

  useEffect(() => {
    audioEngine.setRadioStatic(clarity);
    return () => {
      audioEngine.stopRadioStatic();
    };
  }, [clarity]);

  useEffect(() => {
    let raf = 0;
    let t = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#1f352e';
          ctx.fillRect(0, 0, w, h);

          // Subtle grid
          ctx.strokeStyle = 'rgba(127, 209, 174, 0.14)';
          ctx.lineWidth = 1;
          for (let gx = 0; gx < w; gx += 40) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          // Target golden wave (dashed guide)
          ctx.save();
          ctx.strokeStyle = 'rgba(246, 201, 89, 0.72)';
          ctx.setLineDash([7, 6]);
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 3) {
            const y = h / 2 + Math.sin((x / w) * Math.PI * 2 * targetFreq + t) * targetAmp;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();

          // Player wave
          ctx.strokeStyle = lockedIn ? '#7fd1ae' : '#ee7b54';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 3) {
            const jitter = (1 - clarity) * (Math.random() - 0.5) * 14;
            const y = h / 2 + Math.sin((x / w) * Math.PI * 2 * freq + t) * amp + jitter;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      t += 0.055;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [freq, amp, clarity, lockedIn]);

  return (
    <ModalFrame
      title="Tune The Last Signal"
      subtitle="Align the coral wave with the golden beacon transmission"
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-xl overflow-hidden border-2 border-[#2b4238]">
          <canvas ref={canvasRef} width={520} height={170} className="w-full h-[170px] block" />
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-[#22352c] flex items-center gap-1.5">
            <Radio className="w-4 h-4 text-[#ee7b54]" />
            Signal Clarity
          </span>
          <span className={`font-bold tabular-nums ${lockedIn ? 'text-[#2f6f4e]' : 'text-[#7a5d3b]'}`}>
            {Math.round(clarity * 100)}% {lockedIn ? '· Signal Locked' : '· Adjusting'}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-[#354b40]">
            <span className="flex justify-between">
              <span>Frequency</span>
              <span className="tabular-nums font-semibold">{freq.toFixed(1)} MHz</span>
            </span>
            <input
              type="range"
              min="1.5"
              max="6.5"
              step="0.1"
              value={freq}
              onChange={(e) => setFreq(parseFloat(e.target.value))}
              className="w-full accent-[#ee7b54] cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-[#354b40]">
            <span className="flex justify-between">
              <span>Wave Strength</span>
              <span className="tabular-nums font-semibold">{amp}</span>
            </span>
            <input
              type="range"
              min="18"
              max="72"
              step="1"
              value={amp}
              onChange={(e) => setAmp(parseInt(e.target.value, 10))}
              className="w-full accent-[#2f6f4e] cursor-pointer"
            />
          </label>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={() => setHintOpen((v) => !v)}
            className="px-4 py-3 rounded-xl bg-[#ede0c2] hover:bg-[#e1cfa4] text-[#22352c] font-semibold text-sm flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
            Hint
          </button>
          <button
            onClick={() => {
              audioEngine.stopRadioStatic();
              audioEngine.playSuccess();
              onSolved();
            }}
            disabled={!lockedIn}
            className={`flex-1 py-3 px-5 rounded-xl font-semibold transition-colors ${
              lockedIn
                ? 'bg-[#2f6f4e] hover:bg-[#23573d] text-[#fbf5e6]'
                : 'bg-[#d9ceb5] text-[#6d6a60] cursor-not-allowed'
            }`}
          >
            {lockedIn ? 'Answer the Transmission' : 'Match Waves to 92%+'}
          </button>
        </div>

        {hintOpen && (
          <div className="rounded-xl bg-[#efe2c4] border border-[#d4be91] p-3 text-sm text-[#354b40] text-center">
            Slide Frequency near <strong>4.0 MHz</strong> and Wave Strength near <strong>52</strong> until the coral wave overlays the dashed golden wave.
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

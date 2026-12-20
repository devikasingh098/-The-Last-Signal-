import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Compass,
  Lock,
  MapPin,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS, ASSETS, ITEMS, LEVEL_ORDER, LEVELS, MISSIONS } from '../game/data';
import { ItemIcon } from '../game/icons';
import { DialoguePayload, ItemId, LevelId, SaveState, SoundPrefs } from '../game/types';

export function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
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
        className={`animate-modal-in w-full ${maxWidth} max-h-[88vh] flex flex-col rounded-2xl bg-[#fbf5e6] border-2 border-[#2a3f35] shadow-2xl overflow-hidden text-[#22352c]`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#f1e4c6] border-b border-[#d5c39c] shrink-0">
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
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/** Inventory Panel with clickable clue notes */
export function InventoryModal({
  inventory,
  onClose,
}: {
  inventory: Partial<Record<ItemId, number>>;
  onClose: () => void;
}) {
  const entries = (Object.entries(inventory) as Array<[ItemId, number]>).filter(([, qty]) => qty > 0);
  const [selectedId, setSelectedId] = useState<ItemId | null>(entries[0]?.[0] ?? null);
  const selected = selectedId ? ITEMS[selectedId] : null;

  return (
    <ModalShell
      title="Backpack Inventory"
      subtitle={`${entries.length} unique item${entries.length === 1 ? '' : 's'} carried`}
      onClose={onClose}
    >
      {entries.length === 0 ? (
        <div className="py-10 text-center text-[#556b5f]">
          Your backpack is empty so far. Explore the beach to collect essentials and clues!
        </div>
      ) : (
        <div className="grid md:grid-cols-5 gap-5">
          <div className="md:col-span-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start">
            {entries.map(([id, qty]) => {
              const def = ITEMS[id];
              const active = selectedId === id;
              return (
                <button
                  key={id}
                  onClick={() => setSelectedId(id)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-center transition-all ${
                    active
                      ? 'bg-[#e3f2e7] border-[#2f6f4e] shadow-sm'
                      : 'bg-[#f4ead2] border-[#d6c59d] hover:bg-[#ece0c0]'
                  }`}
                >
                  <ItemIcon id={id} className="w-9 h-9" />
                  <span className="text-xs font-semibold leading-tight text-[#22352c]">{def.name}</span>
                  <span className="text-[11px] text-[#556b5f] tabular-nums">Qty {qty}</span>
                </button>
              );
            })}
          </div>
          <div className="md:col-span-2 rounded-xl bg-[#f1e4c6] border border-[#d6c59d] p-4 flex flex-col gap-3">
            {selected ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#fbf5e6] border border-[#d6c59d] flex items-center justify-center shrink-0">
                    <ItemIcon id={selected.id} className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#22352c] leading-tight">{selected.name}</h3>
                    <p className="text-xs text-[#556b5f] capitalize">{selected.category.replace('_', ' ')}</p>
                  </div>
                </div>
                <p className="text-sm text-[#354b40] leading-relaxed">{selected.description}</p>
                {selected.shortNote && (
                  <div className="rounded-lg bg-[#fbf5e6] border border-[#d6c59d] p-3 text-sm italic text-[#2c4237] leading-relaxed">
                    {selected.shortNote}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-[#556b5f]">Select an item to read its details.</p>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
}

/** Clean hand-crafted interactive SVG Island Map (zero misspelled labels!) */
export function IslandMapModal({
  save,
  onTravel,
  onClose,
}: {
  save: SaveState;
  onTravel: (levelId: LevelId) => void;
  onClose: () => void;
}) {
  return (
    <ModalShell
      title="Island Map"
      subtitle="Select any unlocked location to travel right away"
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border-2 border-[#2b4238] bg-[#36abc0]">
        <svg viewBox="0 0 800 500" className="w-full h-full block">
          {/* Calm ocean rings */}
          <defs>
            <radialGradient id="seaGrad" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#65d4e2" />
              <stop offset="100%" stopColor="#2692a6" />
            </radialGradient>
          </defs>
          <rect width="800" height="500" fill="url(#seaGrad)" />

          {/* Gentle ripple arcs */}
          <g stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" fill="none" strokeLinecap="round">
            <path d="M70 110 q20 -8 40 0" />
            <path d="M680 120 q20 -8 40 0" />
            <path d="M90 410 q25 -8 50 0" />
            <path d="M670 390 q22 -8 44 0" />
            <path d="M380 462 q24 -7 48 0" />
          </g>

          {/* Island outer sandy beach */}
          <path
            d="M125 350 C95 270 135 160 245 125 C315 80 475 72 565 110 C665 115 720 205 685 315 C665 395 570 435 450 422 C355 438 175 430 125 350 Z"
            fill="#ebd6a7"
            stroke="#2a3f35"
            strokeWidth="3"
          />

          {/* Island lush green body */}
          <path
            d="M150 315 C128 248 162 168 258 142 C325 102 470 96 550 128 C640 132 688 212 658 302 C638 368 558 402 446 392 C360 402 225 385 150 315 Z"
            fill="#6cb26e"
          />

          {/* Mountain ridge behind Crystal Lake */}
          <path d="M320 122 L380 68 L435 120 Z" fill="#89aebe" stroke="#2a3f35" strokeWidth="2.2" />
          <path d="M362 84 L380 68 L397 84 L386 81 L380 87 L372 80 Z" fill="#f6fafc" />
          <path d="M398 122 L450 78 L502 122 Z" fill="#779fb0" stroke="#2a3f35" strokeWidth="2.2" />
          <path d="M435 91 L450 78 L466 91 Z" fill="#f6fafc" />

          {/* Crystal Lake water */}
          <ellipse cx="418" cy="175" rx="68" ry="38" fill="#43bfd2" stroke="#2a3f35" strokeWidth="2" />
          <ellipse cx="408" cy="168" rx="34" ry="12" fill="rgba(255,255,255,0.28)" />

          {/* Rocky Radio Tower peak */}
          <path d="M555 170 L608 110 L664 172 Z" fill="#9da9ab" stroke="#2a3f35" strokeWidth="2.2" />

          {/* Cute tiny trees */}
          {[
            [215, 225], [240, 190], [285, 210], [250, 260], [310, 285], [520, 240], [585, 285], [470, 320],
          ].map(([tx, ty], i) => (
            <g key={i} transform={`translate(${tx},${ty})`}>
              <circle r="11" fill="#3f8a5e" stroke="#2a3f35" strokeWidth="1.6" />
              <circle cx="-3" cy="-3" r="5" fill="#63b374" />
            </g>
          ))}

          {/* Winding dotted trail connecting all 5 landmarks */}
          <path
            d="M192 365 Q215 275 268 205 Q335 162 418 145 Q490 210 538 290 Q595 230 605 135"
            fill="none"
            stroke="#f5e6c4"
            strokeWidth="7"
            strokeDasharray="10 8"
            strokeLinecap="round"
          />

          {/* Tiny seaplane icon on beach */}
          <g transform="translate(152,380) rotate(-18)">
            <rect x="-12" y="-4" width="24" height="8" rx="4" fill="#ee7b54" stroke="#2a3f35" strokeWidth="1.4" />
            <rect x="-3" y="-12" width="6" height="24" rx="2" fill="#fbf5e6" stroke="#2a3f35" strokeWidth="1.4" />
          </g>

          {/* Compass rose */}
          <g transform="translate(74, 72)">
            <circle r="24" fill="#fbf5e6" fillOpacity="0.92" stroke="#2a3f35" strokeWidth="2" />
            <path d="M0 -16 L5 0 L0 16 L-5 0 Z" fill="#ee7b54" />
            <path d="M-16 0 L0 -5 L16 0 L0 5 Z" fill="#2f6f4e" />
            <text y="-28" textAnchor="middle" fill="#fbf5e6" fontSize="11" fontWeight="700">N</text>
          </g>
        </svg>

        {/* Interactive Location Pins */}
        {LEVEL_ORDER.map((lvlId) => {
          const lv = LEVELS[lvlId];
          const unlocked = save.unlockedLevels.includes(lvlId);
          const visited = save.visitedLevels.includes(lvlId);
          const current = save.currentLevel === lvlId;
          const completed = save.completedLevels.includes(lvlId);

          return (
            <button
              key={lvlId}
              disabled={!unlocked}
              onClick={() => onTravel(lvlId)}
              style={{ left: `${lv.mapPos.x}%`, top: `${lv.mapPos.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 group transition-transform ${
                unlocked ? 'hover:scale-105 cursor-pointer' : 'opacity-60 cursor-not-allowed'
              }`}
            >
              <span
                className={`w-11 h-11 rounded-full border-2 flex items-center justify-center shadow-md ${
                  current
                    ? 'bg-[#ee7b54] border-[#fbf5e6] text-[#fbf5e6]'
                    : completed
                      ? 'bg-[#2f6f4e] border-[#fbf5e6] text-[#fbf5e6]'
                      : unlocked
                        ? 'bg-[#f6c959] border-[#2a3f35] text-[#22352c]'
                        : 'bg-[#cbd2cf] border-[#5f6b66] text-[#4c5752]'
                }`}
              >
                {current ? (
                  <MapPin className="w-5 h-5" />
                ) : completed ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : unlocked ? (
                  <Compass className="w-5 h-5" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-bold whitespace-nowrap shadow border ${
                  unlocked
                    ? 'bg-[#fbf5e6] text-[#22352c] border-[#2a3f35]'
                    : 'bg-[#e3e6e4] text-[#55615c] border-[#8b9691]'
                }`}
              >
                {lv.name}
                {current ? ' · You' : visited && !completed ? '' : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4f6559] mt-4">
        <span>Current location: <strong className="text-[#22352c]">{LEVELS[save.currentLevel].name}</strong></span>
        <span className="tabular-nums">
          Unlocked {save.unlockedLevels.length}/5 · Visited {save.visitedLevels.length}/5 · Completed {save.completedLevels.length}/5
        </span>
      </div>
    </ModalShell>
  );
}

/** Missions & Achievements panel */
export function MissionsModal({
  save,
  onClose,
}: {
  save: SaveState;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'missions' | 'achievements'>('missions');

  const completionPct = Math.round((save.completedMissions.length / MISSIONS.length) * 100);

  return (
    <ModalShell
      title="Journal & Achievements"
      subtitle={`Progress ${completionPct}% · Score ${save.score} pts · Clues ${save.collectedIds.length}`}
      onClose={onClose}
    >
      <div className="flex items-center gap-1 p-1 bg-[#ede0c2] rounded-xl mb-5 w-fit">
        <button
          onClick={() => setTab('missions')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'missions' ? 'bg-[#fbf5e6] text-[#22352c] shadow-sm' : 'text-[#4c6156] hover:text-[#22352c]'
          }`}
        >
          Missions ({save.completedMissions.length}/{MISSIONS.length})
        </button>
        <button
          onClick={() => setTab('achievements')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'achievements' ? 'bg-[#fbf5e6] text-[#22352c] shadow-sm' : 'text-[#4c6156] hover:text-[#22352c]'
          }`}
        >
          Achievements ({save.achievements.length}/{ACHIEVEMENTS.length})
        </button>
      </div>

      {tab === 'missions' ? (
        <div className="flex flex-col gap-2.5">
          {MISSIONS.map((m) => {
            const done = save.completedMissions.includes(m.id);
            const unlocked = save.unlockedLevels.includes(m.levelId);
            return (
              <div
                key={m.id}
                className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border ${
                  done
                    ? 'bg-[#e3f2e7] border-[#82b992]'
                    : unlocked
                      ? 'bg-[#f4ead2] border-[#d6c59d]'
                      : 'bg-[#eee8d9] border-[#dcd3be] opacity-65'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {done ? (
                      <CheckCircle2 className="w-5 h-5 text-[#2f6f4e]" />
                    ) : unlocked ? (
                      <Compass className="w-5 h-5 text-[#c76a45]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#7c7c73] mt-0.5" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#22352c]">{m.title}</div>
                    <div className="text-xs text-[#4f6559] mt-0.5">{LEVELS[m.levelId].name} · {m.description}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[#2f6f4e] shrink-0">+{m.points}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {ACHIEVEMENTS.map((a) => {
            const earned = save.achievements.includes(a.id);
            return (
              <div
                key={a.id}
                className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border ${
                  earned ? 'bg-[#fff2cf] border-[#e0b857]' : 'bg-[#f0e6ce] border-[#d5c6a3] opacity-70'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      earned ? 'bg-[#f6c959] text-[#22352c]' : 'bg-[#dcd1b7] text-[#6d6a60]'
                    }`}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-[#22352c]">{a.title}</div>
                    <div className="text-xs text-[#4f6559]">{a.description}</div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#6b5320] shrink-0">
                  {earned ? 'Earned' : 'Locked'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
}

export function SettingsModal({
  sound,
  hasSave,
  onChangeSound,
  onRequestReset,
  onClose,
}: {
  sound: SoundPrefs;
  hasSave: boolean;
  onChangeSound: (next: SoundPrefs) => void;
  onRequestReset: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell title="Settings" subtitle="Audio preferences and save data" onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col gap-4">
        <button
          onClick={() => onChangeSound({ ...sound, music: !sound.music })}
          className="flex items-center justify-between px-4 py-3.5 rounded-xl bg-[#f1e4c6] border border-[#d5c39c] hover:bg-[#e8d6af] transition-colors"
        >
          <span className="flex items-center gap-3 font-semibold">
            {sound.music ? <Volume2 className="w-5 h-5 text-[#2f6f4e]" /> : <VolumeX className="w-5 h-5 text-[#7a6d56]" />}
            Island Music &amp; Ambience
          </span>
          <span className={`text-sm font-bold ${sound.music ? 'text-[#2f6f4e]' : 'text-[#7a6d56]'}`}>
            {sound.music ? 'On' : 'Off'}
          </span>
        </button>

        <button
          onClick={() => onChangeSound({ ...sound, sfx: !sound.sfx })}
          className="flex items-center justify-between px-4 py-3.5 rounded-xl bg-[#f1e4c6] border border-[#d5c39c] hover:bg-[#e8d6af] transition-colors"
        >
          <span className="flex items-center gap-3 font-semibold">
            {sound.sfx ? <Volume2 className="w-5 h-5 text-[#2f6f4e]" /> : <VolumeX className="w-5 h-5 text-[#7a6d56]" />}
            Sound Effects &amp; Radio
          </span>
          <span className={`text-sm font-bold ${sound.sfx ? 'text-[#2f6f4e]' : 'text-[#7a6d56]'}`}>
            {sound.sfx ? 'On' : 'Off'}
          </span>
        </button>

        <div className="pt-2 border-t border-[#d8c8a6]">
          <button
            onClick={onRequestReset}
            disabled={!hasSave}
            className={`w-full py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
              hasSave
                ? 'bg-[#f6dfd6] text-[#9f3f26] border border-[#dfafa0] hover:bg-[#f0cfc3]'
                : 'bg-[#e6dec9] text-[#837c6d] cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            Reset Saved Progress
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function ConfirmResetModal({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalShell title="Reset Progress?" subtitle="This will erase your saved island adventure." onClose={onCancel} maxWidth="max-w-sm">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-[#354b40] leading-relaxed">
          All collected items, unlocked locations, missions, score, and achievements will be cleared from your browser.
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl bg-[#ede0c2] hover:bg-[#e1cfa4] font-semibold text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl bg-[#c95334] hover:bg-[#b04327] text-[#fbf5e6] font-semibold text-sm"
          >
            Reset Game
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="How to Play" subtitle="A peaceful island adventure built for exploring at your own pace" onClose={onClose} maxWidth="max-w-lg">
      <div className="flex flex-col gap-4 text-sm text-[#354b40] leading-relaxed">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#f1e4c6] p-3.5 border border-[#d6c59d]">
            <div className="font-bold text-[#22352c] mb-1">Move</div>
            <div>Use <strong>W A S D</strong> or <strong>Arrow Keys</strong> (or the on-screen touch pad on mobile).</div>
          </div>
          <div className="rounded-xl bg-[#f1e4c6] p-3.5 border border-[#d6c59d]">
            <div className="font-bold text-[#22352c] mb-1">Interact</div>
            <div>Walk close to sparkling objects and press <strong>E</strong> or <strong>Space</strong> to collect or inspect.</div>
          </div>
        </div>
        <p>
          Follow the mysterious radio signals across five sunlit island locations. Collect resources, help friendly wildlife, gather clues from notes, and recover the three missing radio parts to repair the hilltop Radio Tower.
        </p>
        <p className="text-xs text-[#556b5f]">
          Progress saves automatically in your browser so you can continue anytime.
        </p>
      </div>
    </ModalShell>
  );
}

export function PauseModal({
  onResume,
  onOpenSettings,
  onReturnTitle,
}: {
  onResume: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}) {
  return (
    <ModalShell title="Paused" subtitle="Your progress is saved automatically" onClose={onResume} maxWidth="max-w-sm">
      <div className="flex flex-col gap-2.5">
        <button
          onClick={onResume}
          className="w-full py-3 rounded-xl bg-[#2f6f4e] hover:bg-[#24593e] text-[#fbf5e6] font-semibold transition-colors"
        >
          Resume Adventure
        </button>
        <button
          onClick={onOpenSettings}
          className="w-full py-3 rounded-xl bg-[#f1e4c6] hover:bg-[#e7d6af] border border-[#d5c39c] font-semibold transition-colors"
        >
          Settings
        </button>
        <button
          onClick={onReturnTitle}
          className="w-full py-3 rounded-xl bg-[#ede0c2] hover:bg-[#e0cea5] text-[#455a4e] font-semibold transition-colors"
        >
          Return to Main Menu
        </button>
      </div>
    </ModalShell>
  );
}

export function DialogueModal({
  dialogue,
  onClose,
}: {
  dialogue: DialoguePayload;
  onClose: () => void;
}) {
  return (
    <ModalShell title={dialogue.title} subtitle={dialogue.badge} onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col gap-3">
        {dialogue.lines.map((line, i) => (
          <p key={i} className="text-[15px] text-[#2b4036] leading-relaxed">
            {line}
          </p>
        ))}
        <div className="pt-2 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-[#2f6f4e] hover:bg-[#24593e] text-[#fbf5e6] font-semibold transition-colors"
          >
            {dialogue.actionLabel ?? 'Continue'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function LevelCompleteModal({
  levelId,
  nextLevelId,
  summary,
  onContinue,
  onStay,
}: {
  levelId: LevelId;
  nextLevelId: LevelId | null;
  summary: string;
  onContinue: () => void;
  onStay: () => void;
}) {
  const lv = LEVELS[levelId];
  const nextLv = nextLevelId ? LEVELS[nextLevelId] : null;
  return (
    <ModalShell
      title={`${lv.name} Complete!`}
      subtitle="+50 Level Completion Bonus"
      onClose={onStay}
      maxWidth="max-w-md"
    >
      <div className="flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-[#f6c959] border-2 border-[#2a3f35] flex items-center justify-center">
          <CheckCircle2 className="w-9 h-9 text-[#22352c]" />
        </div>
        <p className="text-[15px] text-[#354b40] leading-relaxed">{summary}</p>
        <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            onClick={onStay}
            className="flex-1 py-3 px-4 rounded-xl bg-[#ede0c2] hover:bg-[#e1cfa4] font-semibold text-sm"
          >
            Keep Exploring
          </button>
          {nextLv && (
            <button
              onClick={onContinue}
              className="flex-1 py-3 px-4 rounded-xl bg-[#ee7b54] hover:bg-[#dd6940] text-[#fbf5e6] font-semibold text-sm"
            >
              Travel to {nextLv.name}
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

/** Final Illustrated Story Ending */
export function EndingView({
  save,
  onPlayAgain,
  onMainMenu,
}: {
  save: SaveState;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}) {
  const cluesCount = Object.keys(save.inventory).filter((k) => ITEMS[k as ItemId]?.category === 'clue').length;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#233a33] p-4 overflow-y-auto">
      <div className="animate-modal-in w-full max-w-4xl rounded-3xl bg-[#fbf5e6] border-2 border-[#2a3f35] shadow-2xl overflow-hidden my-auto">
        <div className="relative h-64 sm:h-80 w-full bg-gradient-to-br from-[#79c2e8] via-[#f6c959] to-[#ee7b54] overflow-hidden">
          <img
            src={ASSETS.endingScene}
            alt="Sunset rescue seaplane arriving below the glowing hilltop radio tower"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1f332a]/80 via-[#1f332a]/20 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 text-[#fbf5e6]">
            <p className="text-sm font-medium text-[#f6c959]">Final Transmission Received</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1 text-balance">
              “We heard your signal. We’re coming home.”
            </h1>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col gap-6">
          <p className="text-[15px] text-[#354b40] leading-relaxed max-w-2xl">
            As warm golden waves drift from the hilltop tower, a familiar voice breaks softly through the speaker: <em>Maya</em>, the island’s weather-station keeper, has been guiding rescue seaplanes across the bay all along. Down on the turquoise water, a bright cream plane glides in with white ripples behind it — and your little fox and otter friends wave goodbye beside you.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-[#f1e4c6] border border-[#d6c59d] p-3.5">
              <div className="text-xs text-[#556b5f]">Final Score</div>
              <div className="font-display text-2xl font-bold text-[#22352c] tabular-nums mt-0.5">{save.score}</div>
            </div>
            <div className="rounded-xl bg-[#f1e4c6] border border-[#d6c59d] p-3.5">
              <div className="text-xs text-[#556b5f]">Levels Complete</div>
              <div className="font-display text-2xl font-bold text-[#22352c] tabular-nums mt-0.5">
                {save.completedLevels.length}/5
              </div>
            </div>
            <div className="rounded-xl bg-[#f1e4c6] border border-[#d6c59d] p-3.5">
              <div className="text-xs text-[#556b5f]">Clues Discovered</div>
              <div className="font-display text-2xl font-bold text-[#22352c] tabular-nums mt-0.5">{cluesCount}</div>
            </div>
            <div className="rounded-xl bg-[#f1e4c6] border border-[#d6c59d] p-3.5">
              <div className="text-xs text-[#556b5f]">Achievements</div>
              <div className="font-display text-2xl font-bold text-[#22352c] tabular-nums mt-0.5">
                {save.achievements.length}/{ACHIEVEMENTS.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={onPlayAgain}
              className="px-6 py-3 rounded-xl bg-[#ee7b54] hover:bg-[#dc6840] text-[#fbf5e6] font-semibold transition-colors"
            >
              Play Again
            </button>
            <button
              onClick={onMainMenu}
              className="px-6 py-3 rounded-xl bg-[#ede0c2] hover:bg-[#e1cfa4] text-[#22352c] font-semibold transition-colors"
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

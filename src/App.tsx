import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Backpack,
  BookOpen,
  Compass,
  Heart,
  HelpCircle,
  Map as MapIcon,
  Pause,
  Play,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ConfirmResetModal,
  DialogueModal,
  EndingView,
  HowToPlayModal,
  InventoryModal,
  IslandMapModal,
  LevelCompleteModal,
  MissionsModal,
  PauseModal,
  SettingsModal,
} from './components/GameModals';
import {
  CabinLockModal,
  KeyChestModal,
  RadioFrequencyModal,
  RepairRadioModal,
} from './components/PuzzleModals';
import { audioEngine } from './game/audio';
import { ACHIEVEMENTS, ASSETS, ITEMS, LEVEL_ORDER, LEVELS, MISSIONS } from './game/data';
import { AdventureCanvasEngine } from './game/engine';
import {
  clearSaveState,
  createDefaultSave,
  loadSaveState,
  persistSaveState,
} from './game/storage';
import {
  DialoguePayload,
  EngineSnapshot,
  InteractableDef,
  ItemId,
  LevelId,
  ModalType,
  SaveState,
  ScreenMode,
  SoundPrefs,
  ToastNotice,
} from './game/types';

function computeActiveMission(save: SaveState): { title: string; progress: string } {
  const levelMissions = MISSIONS.filter((m) => m.levelId === save.currentLevel);
  const next = levelMissions.find((m) => !save.completedMissions.includes(m.id));
  if (!next) {
    const nextLvl = (save.currentLevel + 1) as LevelId;
    if (LEVELS[nextLvl]) {
      return {
        title: `Follow the trail east to ${LEVELS[nextLvl].name}`,
        progress: 'Ready to travel',
      };
    }
    return { title: 'All island signals restored', progress: 'Complete' };
  }

  // Live progress text for multi-step missions
  let current = 0;
  if (next.id === 'm1_gear') {
    if ((save.inventory.backpack ?? 0) > 0) current++;
    if ((save.inventory.water ?? 0) > 0) current++;
    if ((save.inventory.radio ?? 0) > 0) current++;
  } else if (next.id === 'm1_wood') {
    current = Math.min(3, save.inventory.wood ?? 0);
  } else if (next.id === 'm4_clues') {
    if ((save.inventory.note_cabin_1 ?? 0) > 0) current++;
    if ((save.inventory.note_cabin_2 ?? 0) > 0) current++;
    if ((save.inventory.photo_cabin ?? 0) > 0) current++;
  } else if (save.completedMissions.includes(next.id)) {
    current = next.target;
  }

  return {
    title: next.title,
    progress: next.target > 1 ? `${current}/${next.target}` : LEVELS[save.currentLevel].name,
  };
}

export default function App() {
  const initialSave = useMemo(() => loadSaveState(), []);
  const [save, setSave] = useState<SaveState>(() => initialSave ?? createDefaultSave());
  const [screen, setScreen] = useState<ScreenMode>('TITLE');
  const [modal, setModal] = useState<ModalType>('NONE');
  const [dialogue, setDialogue] = useState<DialoguePayload | null>(null);
  const [levelDoneInfo, setLevelDoneInfo] = useState<{ levelId: LevelId; nextLevelId: LevelId | null } | null>(null);
  const [nearby, setNearby] = useState<EngineSnapshot['nearbyInteractable']>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [showTouchPad, setShowTouchPad] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AdventureCanvasEngine | null>(null);
  const saveRef = useRef<SaveState>(save);
  const toastIdRef = useRef(1);
  const interactHandlerRef = useRef<(item: InteractableDef) => void>(() => {});
  const pendingLevelDoneRef = useRef<LevelId | null>(null);

  saveRef.current = save;

  // Detect touch device or compact screen for mobile controls
  useEffect(() => {
    const check = () => {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setShowTouchPad(hasTouch || window.innerWidth < 860);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Persist audio preferences immediately
  useEffect(() => {
    audioEngine.setPrefs(save.sound);
  }, [save.sound]);

  // Persist save automatically whenever progress changes after starting
  useEffect(() => {
    if (save.hasSave) {
      persistSaveState(save);
    }
  }, [save]);

  const pushToast = useCallback((title: string, tone: ToastNotice['tone'] = 'pickup', detail?: string) => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, title, detail, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  /** Central state updater that awards points safely once, checks missions, levels, & achievements */
  const applyProgress = useCallback(
    (updater: (prev: SaveState) => SaveState) => {
      setSave((prev) => {
        let next = updater(prev);
        next.hasSave = true;

        const addScoreOnce = (key: string, pts: number) => {
          if (pts <= 0 || next.scoredIds.includes(key)) return;
          next = {
            ...next,
            score: next.score + pts,
            scoredIds: [...next.scoredIds, key],
          };
        };

        const completeMission = (id: string) => {
          if (next.completedMissions.includes(id)) return;
          const m = MISSIONS.find((x) => x.id === id);
          if (!m) return;
          next = {
            ...next,
            completedMissions: [...next.completedMissions, id],
          };
          addScoreOnce(`mission_${id}`, m.points);
          pushToast(`Objective Complete: ${m.title}`, 'mission', `+${m.points} pts`);
        };

        // Check mission completion rules
        if (
          (next.inventory.backpack ?? 0) > 0 &&
          (next.inventory.water ?? 0) > 0 &&
          (next.inventory.radio ?? 0) > 0
        ) {
          completeMission('m1_gear');
        }
        if ((next.inventory.wood ?? 0) >= 3) {
          completeMission('m1_wood');
        }
        if (next.flags.includes('signal_1_found')) {
          completeMission('m1_signal');
        }
        if (next.flags.includes('read_camp_note')) {
          completeMission('m2_note');
        }
        if (next.flags.includes('forest_key_found')) {
          completeMission('m2_key');
        }
        if (next.flags.includes('chest_opened')) {
          completeMission('m2_battery');
        }
        if (next.flags.includes('otter_helped')) {
          completeMission('m3_whistle');
        }
        if (next.flags.includes('coil_found')) {
          completeMission('m3_coil');
        }
        if (next.flags.includes('read_lake_note')) {
          completeMission('m3_note');
        }
        if (
          (next.inventory.note_cabin_1 ?? 0) > 0 &&
          (next.inventory.note_cabin_2 ?? 0) > 0 &&
          (next.inventory.photo_cabin ?? 0) > 0
        ) {
          completeMission('m4_clues');
        }
        if (next.flags.includes('cabin_unlocked')) {
          completeMission('m4_lock');
        }
        if (next.flags.includes('tower_repaired')) {
          completeMission('m5_repair');
        }
        if (next.flags.includes('tower_tuned')) {
          completeMission('m5_tune');
        }

        // Check level completion & unlocks
        const completeLevel = (levelId: LevelId, unlockNext?: LevelId) => {
          if (next.completedLevels.includes(levelId)) return;
          next = {
            ...next,
            completedLevels: [...next.completedLevels, levelId],
            unlockedLevels:
              unlockNext && !next.unlockedLevels.includes(unlockNext)
                ? [...next.unlockedLevels, unlockNext]
                : next.unlockedLevels,
          };
          addScoreOnce(`level_${levelId}`, 50);
          audioEngine.playSuccess();
          pendingLevelDoneRef.current = levelId;
        };

        if (
          next.completedMissions.includes('m1_gear') &&
          next.completedMissions.includes('m1_wood') &&
          next.completedMissions.includes('m1_signal')
        ) {
          completeLevel(1, 2);
        }
        if (next.completedMissions.includes('m2_battery')) {
          completeLevel(2, 3);
        }
        if (
          next.completedMissions.includes('m3_whistle') &&
          next.completedMissions.includes('m3_coil')
        ) {
          completeLevel(3, 4);
        }
        if (next.completedMissions.includes('m4_lock')) {
          completeLevel(4, 5);
        }
        if (next.completedMissions.includes('m5_tune') && !next.completedLevels.includes(5)) {
          next = {
            ...next,
            completedLevels: [...next.completedLevels, 5],
            gameFinished: true,
          };
          addScoreOnce('level_5', 50);
          addScoreOnce('finish_bonus', 100);
        }

        // Achievements
        const awardAchievement = (id: string) => {
          if (next.achievements.includes(id)) return;
          const a = ACHIEVEMENTS.find((x) => x.id === id);
          if (!a) return;
          next = {
            ...next,
            achievements: [...next.achievements, id],
          };
          addScoreOnce(`ach_${id}`, a.points);
          pushToast(`Achievement: ${a.title}`, 'achievement', `+${a.points} pts`);
        };

        if (next.flags.includes('signal_1_found')) {
          awardAchievement('first_discovery');
        }
        const totalResources =
          (next.inventory.wood ?? 0) + (next.inventory.berries ?? 0) + (next.inventory.water ?? 0);
        if (totalResources >= 6) {
          awardAchievement('resource_collector');
        }
        if (next.puzzlesSolved.length >= 2) {
          awardAchievement('puzzle_solver');
        }
        if (LEVEL_ORDER.every((l) => next.visitedLevels.includes(l))) {
          awardAchievement('island_explorer');
        }
        if (next.flags.includes('tower_tuned')) {
          awardAchievement('signal_restored');
        }

        return next;
      });
    },
    [pushToast]
  );

  // Show Level Complete modal gracefully once dialogue closes (if triggered)
  useEffect(() => {
    if (screen === 'PLAYING' && modal === 'NONE' && pendingLevelDoneRef.current) {
      const doneLvl = pendingLevelDoneRef.current;
      pendingLevelDoneRef.current = null;
      const nextId = doneLvl < 5 ? ((doneLvl + 1) as LevelId) : null;
      setLevelDoneInfo({ levelId: doneLvl, nextLevelId: nextId });
      setModal('LEVEL_COMPLETE');
    }
  }, [modal, screen, save.completedLevels]);

  const travelToLevel = useCallback(
    (levelId: LevelId, customPos?: { x: number; y: number }) => {
      if (!saveRef.current.unlockedLevels.includes(levelId)) {
        pushToast(`Complete earlier areas to unlock ${LEVELS[levelId].name}.`, 'info');
        return;
      }
      audioEngine.playClick();
      const targetPos = customPos ?? LEVELS[levelId].spawn;
      engineRef.current?.loadLevel(levelId, targetPos);
      setModal('NONE');
      setSave((prev) => ({
        ...prev,
        currentLevel: levelId,
        playerPos: targetPos,
        visitedLevels: prev.visitedLevels.includes(levelId)
          ? prev.visitedLevels
          : [...prev.visitedLevels, levelId],
      }));
      pushToast(`Arrived at ${LEVELS[levelId].name}`, 'info');
    },
    [pushToast]
  );

  // Handle canvas interaction triggers
  const handleInteract = useCallback(
    (item: InteractableDef) => {
      const cur = saveRef.current;
      audioEngine.unlock();

      if (item.kind === 'exit_gate' && item.targetLevel) {
        if (!cur.unlockedLevels.includes(item.targetLevel)) {
          audioEngine.playClick();
          setDialogue({
            title: `${LEVELS[item.targetLevel].name} Locked`,
            badge: 'Complete Current Area First',
            lines: [
              `The trail ahead is waiting for you to finish your current objective.`,
              LEVELS[cur.currentLevel].objectiveSummary,
            ],
          });
          setModal('DIALOGUE');
          return;
        }
        travelToLevel(item.targetLevel);
        return;
      }

      if (item.kind === 'chest') {
        audioEngine.playClick();
        setModal('PUZZLE_KEY_CHEST');
        return;
      }

      if (item.kind === 'cabin_door') {
        audioEngine.playClick();
        setModal('PUZZLE_CABIN_LOCK');
        return;
      }

      if (item.kind === 'radio_console') {
        audioEngine.playClick();
        if (cur.flags.includes('tower_repaired')) {
          setModal('PUZZLE_RADIO_FREQ');
        } else {
          setModal('PUZZLE_REPAIR');
        }
        return;
      }

      if (item.kind === 'animal' && item.id === 'l3_otter') {
        if (cur.flags.includes('otter_helped')) {
          audioEngine.playPickup();
          setDialogue({
            title: 'Pip the Otter',
            badge: 'Happy Friend',
            lines: [
              'Pip gives a joyful chirp and taps the carved driftwood whistle.',
              '"Thank you! The shiny Copper Coil is waiting on the pebbles along the east shore!"',
            ],
          });
          setModal('DIALOGUE');
          return;
        }
        if ((cur.inventory.whistle ?? 0) > 0) {
          audioEngine.playSuccess();
          engineRef.current?.spawnBurst(item.x, item.y, '#79c2e8', 18);
          applyProgress((prev) => ({
            ...prev,
            flags: prev.flags.includes('otter_helped') ? prev.flags : [...prev.flags, 'otter_helped'],
            score: prev.scoredIds.includes('help_otter') ? prev.score : prev.score + 30,
            scoredIds: prev.scoredIds.includes('help_otter') ? prev.scoredIds : [...prev.scoredIds, 'help_otter'],
            puzzlesSolved: prev.puzzlesSolved.includes('otter_whistle')
              ? prev.puzzlesSolved
              : [...prev.puzzlesSolved, 'otter_whistle'],
          }));
          setDialogue({
            title: 'Pip the Otter Is Delighted!',
            badge: '+30 pts · East Shore Unlocked',
            lines: [
              'Pip claps happily as you return the carved driftwood whistle!',
              'With a grateful splash, Pip points toward the eastern shore — something coppery and shiny just glinted in the sun!',
            ],
          });
          setModal('DIALOGUE');
          return;
        }
        audioEngine.playClick();
        setDialogue({
          title: 'Pip the Otter',
          badge: 'Friendly Animal',
          lines: [
            'The little otter tilts its head and gazes sadly toward the western reeds.',
            'It looks like Pip dropped a favorite blue wooden whistle somewhere along the west bank of the lake!',
          ],
        });
        setModal('DIALOGUE');
        return;
      }

      // Pickups / Clues / Signals / Hidden Key search spots
      const alreadyCollected = cur.collectedIds.includes(item.id);
      if (item.itemId) {
        const def = ITEMS[item.itemId];
        const pts = item.points ?? def.points;
        const qty = item.qty ?? 1;

        if (item.kind === 'signal') {
          audioEngine.playRadioPing();
          engineRef.current?.spawnBurst(item.x, item.y, '#f6c959', 18);
        } else if (def.category === 'clue' || item.kind === 'search_spot') {
          audioEngine.playClue();
          engineRef.current?.spawnBurst(item.x, item.y, '#f6c959', 16);
        } else {
          audioEngine.playPickup();
          engineRef.current?.spawnBurst(item.x, item.y, '#7fd1ae', 12);
        }

        engineRef.current?.spawnFloatingText(item.x, item.y, `+${def.name}`, '#fbf5e6');

        applyProgress((prev) => {
          const isNew = !prev.collectedIds.includes(item.id);
          const nextInv = { ...prev.inventory };
          if (isNew) {
            nextInv[item.itemId!] = (nextInv[item.itemId!] ?? 0) + qty;
          }
          const scoreKey = `collect_${item.id}`;
          const shouldScore = isNew && !prev.scoredIds.includes(scoreKey);
          const nextFlags =
            item.setsFlag && !prev.flags.includes(item.setsFlag)
              ? [...prev.flags, item.setsFlag]
              : prev.flags;
          const nextPuzzles =
            item.id === 'l2_hidden_key' && !prev.puzzlesSolved.includes('hidden_key')
              ? [...prev.puzzlesSolved, 'hidden_key']
              : prev.puzzlesSolved;

          return {
            ...prev,
            inventory: nextInv,
            collectedIds: isNew ? [...prev.collectedIds, item.id] : prev.collectedIds,
            flags: nextFlags,
            puzzlesSolved: nextPuzzles,
            score: shouldScore ? prev.score + pts : prev.score,
            scoredIds: shouldScore ? [...prev.scoredIds, scoreKey] : prev.scoredIds,
          };
        });

        pushToast(
          `${def.name} collected!`,
          def.category === 'clue' ? 'clue' : 'pickup',
          alreadyCollected ? undefined : `+${pts} pts`
        );
      } else if (item.setsFlag && !alreadyCollected) {
        audioEngine.playClue();
        applyProgress((prev) => ({
          ...prev,
          collectedIds: [...prev.collectedIds, item.id],
          flags: prev.flags.includes(item.setsFlag!) ? prev.flags : [...prev.flags, item.setsFlag!],
          score: prev.scoredIds.includes(`inspect_${item.id}`) ? prev.score : prev.score + (item.points ?? 20),
          scoredIds: prev.scoredIds.includes(`inspect_${item.id}`)
            ? prev.scoredIds
            : [...prev.scoredIds, `inspect_${item.id}`],
        }));
      }

      if (item.dialogueTitle && item.dialogueBody) {
        setDialogue({
          title: item.dialogueTitle,
          badge: item.points ? `+${item.points} pts` : undefined,
          lines: item.dialogueBody,
        });
        setModal('DIALOGUE');
      }
    },
    [applyProgress, pushToast, travelToLevel]
  );

  interactHandlerRef.current = handleInteract;

  // Mount & maintain isolated Canvas 2D engine when playing
  useEffect(() => {
    if (screen !== 'PLAYING' || !canvasRef.current) return;
    const engine = new AdventureCanvasEngine(canvasRef.current, {
      onSnapshot: (snap) => {
        setNearby(snap.nearbyInteractable);
        setSave((prev) => {
          if (
            Math.abs(prev.playerPos.x - snap.playerPos.x) < 10 &&
            Math.abs(prev.playerPos.y - snap.playerPos.y) < 10
          ) {
            return prev;
          }
          return { ...prev, playerPos: snap.playerPos };
        });
      },
      onInteract: (item) => interactHandlerRef.current(item),
    });
    engineRef.current = engine;
    const s = saveRef.current;
    engine.syncWorldState({
      levelId: s.currentLevel,
      collectedIds: new Set(s.collectedIds),
      flags: new Set(s.flags),
      hasBackpack: (s.inventory.backpack ?? 0) > 0,
      unlockedLevels: new Set(s.unlockedLevels),
    });
    engine.loadLevel(s.currentLevel, s.playerPos, s.facing);
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [screen]);

  // Keep engine synced with inventory/flags/unlocks without re-mounting canvas
  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.syncWorldState({
      levelId: save.currentLevel,
      collectedIds: new Set(save.collectedIds),
      flags: new Set(save.flags),
      hasBackpack: (save.inventory.backpack ?? 0) > 0,
      unlockedLevels: new Set(save.unlockedLevels),
    });
  }, [save.currentLevel, save.collectedIds, save.flags, save.inventory.backpack, save.unlockedLevels]);

  // Pause engine simulation whenever a modal covers the screen
  useEffect(() => {
    engineRef.current?.setPaused(modal !== 'NONE');
  }, [modal]);

  // Escape key to pause/close modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && screen === 'PLAYING') {
        if (modal !== 'NONE') setModal('NONE');
        else setModal('PAUSE');
      } else if (e.key === 'm' && screen === 'PLAYING' && modal === 'NONE') {
        setModal('MAP');
      } else if (e.key === 'i' && screen === 'PLAYING' && modal === 'NONE') {
        setModal('INVENTORY');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, modal]);

  const startNewGame = () => {
    audioEngine.unlock();
    audioEngine.playClick();
    const fresh = createDefaultSave(save.sound);
    fresh.hasSave = true;
    persistSaveState(fresh);
    setSave(fresh);
    setModal('NONE');
    pendingLevelDoneRef.current = null;
    setScreen('PLAYING');
    window.setTimeout(() => {
      setDialogue({
        title: 'You Wake Up on the Shore',
        badge: 'Level 1 · The Crash Site',
        lines: [
          'Soft turquoise waves lap gently against golden sand. Your small seaplane rests safely nearby, though your backpack is missing and your radio is cracked.',
          'Wait… is that a faint musical chime pulsing from the plane? Collect your gear, gather 3 pieces of wood, and follow the signal!',
        ],
        actionLabel: 'Begin Exploring',
      });
      setModal('DIALOGUE');
    }, 180);
  };

  const continueGame = () => {
    audioEngine.unlock();
    audioEngine.playClick();
    if (!save.hasSave) {
      startNewGame();
      return;
    }
    setModal('NONE');
    setScreen(save.gameFinished ? 'ENDING' : 'PLAYING');
  };

  const handleSoundChange = (next: SoundPrefs) => {
    audioEngine.unlock();
    setSave((prev) => ({ ...prev, sound: next }));
    audioEngine.playClick();
  };

  const handleResetConfirm = () => {
    clearSaveState();
    const fresh = createDefaultSave(save.sound);
    setSave(fresh);
    setModal('NONE');
    setScreen('TITLE');
    pushToast('Saved progress cleared.', 'info');
  };

  const activeMission = useMemo(() => computeActiveMission(save), [save]);

  // Mobile directional press helpers
  const setPad = (x: number, y: number) => {
    engineRef.current?.setTouchVector(x, y);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#2b6b7a]">
      {/* TITLE SCREEN */}
      {screen === 'TITLE' && (
        <div className="relative w-full h-full flex items-center overflow-hidden bg-[#79c2e8]">
          <img
            src={ASSETS.titleHero}
            alt="Sunlit illustrated island with beach seaplane, forest, mountain lake, cabin, and radio tower"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-right scale-[1.01]"
          />
          {/* Subtle readability scrim on the left open sky third */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#f8f0dc]/90 via-[#f8f0dc]/55 to-transparent sm:w-3/4 pointer-events-none" />

          {/* Top-right Sound toggle */}
          <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
            <button
              onClick={() =>
                handleSoundChange({
                  music: !save.sound.music,
                  sfx: !save.sound.music,
                })
              }
              className="w-11 h-11 rounded-xl bg-[#fbf5e6]/95 border-2 border-[#2a3f35] text-[#22352c] flex items-center justify-center shadow-md hover:bg-[#f2e6c9] transition-colors"
              aria-label={save.sound.music ? 'Mute audio' : 'Unmute audio'}
              title={save.sound.music ? 'Sound On' : 'Sound Off'}
            >
              {save.sound.music ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>

          <div className="relative z-10 max-w-xl px-7 sm:px-14 flex flex-col items-start gap-6">
            {/* Bespoke Title Lockup SVG */}
            <div className="flex flex-col items-start gap-2.5">
              <div className="flex items-center gap-2.5 text-[#2f6f4e] font-semibold text-sm">
                <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" fill="none">
                  <path d="M14 12L8 25h12l-6-13Z" fill="#ee7b54" stroke="#22352c" strokeWidth="2" strokeLinejoin="round" />
                  <circle cx="14" cy="11" r="2.8" fill="#f6c959" stroke="#22352c" strokeWidth="1.8" />
                  <path d="M8.5 11a6 6 0 0 1 0-6M19.5 5a6 6 0 0 1 0 6" stroke="#2f6f4e" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <span>Island Adventure</span>
              </div>
              <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#1e3128] leading-[1.03] text-balance">
                The Last Signal
              </h1>
              <p className="text-lg text-[#30473c] font-medium">
                Every signal has a story.
              </p>
            </div>

            {/* Menu Actions */}
            <div className="flex flex-col gap-3 w-full max-w-xs">
              <button
                onClick={startNewGame}
                className="w-full py-3.5 px-6 rounded-xl bg-[#ee7b54] hover:bg-[#dc6840] text-[#fbf5e6] font-bold text-base shadow-lg border-2 border-[#2a3f35] flex items-center justify-center gap-2 transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Play className="w-5 h-5 fill-current" />
                Play
              </button>

              {save.hasSave && (
                <button
                  onClick={continueGame}
                  className="w-full py-3 px-6 rounded-xl bg-[#2f6f4e] hover:bg-[#25593e] text-[#fbf5e6] font-semibold text-base shadow-md border-2 border-[#22352c] flex items-center justify-center gap-2 transition-transform hover:-translate-y-0.5"
                >
                  <Compass className="w-4 h-4" />
                  Continue · {LEVELS[save.currentLevel].name}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playClick();
                    setModal('HOW_TO_PLAY');
                  }}
                  className="py-2.5 px-4 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f2e6c9] text-[#22352c] font-semibold text-sm border-2 border-[#2a3f35] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <HelpCircle className="w-4 h-4" />
                  How to Play
                </button>
                <button
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playClick();
                    setModal('SETTINGS');
                  }}
                  className="py-2.5 px-4 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f2e6c9] text-[#22352c] font-semibold text-sm border-2 border-[#2a3f35] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Settings className="w-4 h-4" />
                  Settings
                </button>
              </div>
            </div>

            <p className="text-xs font-semibold text-[#2d4439]/90">
              WASD / Arrows to move · E or Space to interact · Esc to pause
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE GAME VIEWPORT */}
      {screen === 'PLAYING' && (
        <div className="relative w-full h-full overflow-hidden">
          <canvas ref={canvasRef} className="block w-full h-full" />

          {/* Perimeter HUD Overlay (pointer-events-none so canvas stays crisp & unobstructed) */}
          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
            {/* Top Row */}
            <div className="flex items-start justify-between gap-3">
              {/* Top-left: Player Avatar, Current Level & Health */}
              <div className="pointer-events-auto flex items-center gap-3 px-3 py-2 rounded-2xl bg-[#fbf5e6]/95 border-2 border-[#2a3f35] shadow-md">
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#2a3f35] bg-[#e3f2e7] shrink-0">
                  <img
                    src={ASSETS.avatar}
                    alt="Explorer portrait"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="leading-tight pr-1">
                  <div className="font-display font-bold text-sm sm:text-base text-[#22352c] whitespace-nowrap">
                    {LEVELS[save.currentLevel].name}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#4b6155] mt-0.5 whitespace-nowrap">
                    <span>Level {save.currentLevel}/5</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2f6f4e] tabular-nums">
                      <Heart className="w-3.5 h-3.5 fill-[#ee7b54] text-[#ee7b54]" />
                      {save.health}
                    </span>
                  </div>
                </div>
              </div>

              {/* Top-right: Score & Utility Buttons */}
              <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
                <div className="hidden sm:flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#fbf5e6]/95 border-2 border-[#2a3f35] shadow-md text-sm font-bold text-[#22352c] tabular-nums">
                  <Award className="w-4 h-4 text-[#d6971c]" />
                  {save.score} pts
                </div>

                <button
                  onClick={() => setModal('INVENTORY')}
                  className="h-11 px-3 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f1e4c6] border-2 border-[#2a3f35] shadow-md flex items-center gap-1.5 text-sm font-semibold text-[#22352c] transition-colors"
                  title="Inventory (I)"
                  aria-label="Open Inventory"
                >
                  <Backpack className="w-4 h-4 text-[#ee7b54]" />
                  <span className="hidden md:inline">Pack</span>
                </button>

                <button
                  onClick={() => setModal('MAP')}
                  className="h-11 px-3 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f1e4c6] border-2 border-[#2a3f35] shadow-md flex items-center gap-1.5 text-sm font-semibold text-[#22352c] transition-colors"
                  title="Island Map (M)"
                  aria-label="Open Island Map"
                >
                  <MapIcon className="w-4 h-4 text-[#2ea7b8]" />
                  <span className="hidden md:inline">Map</span>
                </button>

                <button
                  onClick={() => setModal('MISSIONS')}
                  className="h-11 px-3 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f1e4c6] border-2 border-[#2a3f35] shadow-md flex items-center gap-1.5 text-sm font-semibold text-[#22352c] transition-colors"
                  title="Journal & Achievements"
                  aria-label="Open Journal"
                >
                  <BookOpen className="w-4 h-4 text-[#2f6f4e]" />
                  <span className="hidden md:inline">Journal</span>
                </button>

                <button
                  onClick={() => setModal('SETTINGS')}
                  className="w-11 h-11 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f1e4c6] border-2 border-[#2a3f35] shadow-md flex items-center justify-center text-[#22352c] transition-colors"
                  title="Settings"
                  aria-label="Open Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setModal('PAUSE')}
                  className="w-11 h-11 rounded-xl bg-[#fbf5e6]/95 hover:bg-[#f1e4c6] border-2 border-[#2a3f35] shadow-md flex items-center justify-center text-[#22352c] transition-colors"
                  title="Pause (Esc)"
                  aria-label="Pause Game"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bottom Row: Current Mission & Mobile Controls */}
            <div className="flex items-end justify-between gap-3">
              {/* Mobile D-Pad */}
              {showTouchPad && (
                <div className="pointer-events-auto grid grid-cols-3 gap-1.5 select-none">
                  <div />
                  <button
                    onPointerDown={() => setPad(0, -1)}
                    onPointerUp={() => setPad(0, 0)}
                    onPointerLeave={() => setPad(0, 0)}
                    onPointerCancel={() => setPad(0, 0)}
                    className="w-12 h-12 rounded-xl bg-[#fbf5e6]/90 border-2 border-[#2a3f35] flex items-center justify-center active:bg-[#f6c959]"
                    aria-label="Move Up"
                  >
                    <ArrowUp className="w-5 h-5" />
                  </button>
                  <div />
                  <button
                    onPointerDown={() => setPad(-1, 0)}
                    onPointerUp={() => setPad(0, 0)}
                    onPointerLeave={() => setPad(0, 0)}
                    onPointerCancel={() => setPad(0, 0)}
                    className="w-12 h-12 rounded-xl bg-[#fbf5e6]/90 border-2 border-[#2a3f35] flex items-center justify-center active:bg-[#f6c959]"
                    aria-label="Move Left"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    onPointerDown={() => setPad(0, 1)}
                    onPointerUp={() => setPad(0, 0)}
                    onPointerLeave={() => setPad(0, 0)}
                    onPointerCancel={() => setPad(0, 0)}
                    className="w-12 h-12 rounded-xl bg-[#fbf5e6]/90 border-2 border-[#2a3f35] flex items-center justify-center active:bg-[#f6c959]"
                    aria-label="Move Down"
                  >
                    <ArrowDown className="w-5 h-5" />
                  </button>
                  <button
                    onPointerDown={() => setPad(1, 0)}
                    onPointerUp={() => setPad(0, 0)}
                    onPointerLeave={() => setPad(0, 0)}
                    onPointerCancel={() => setPad(0, 0)}
                    className="w-12 h-12 rounded-xl bg-[#fbf5e6]/90 border-2 border-[#2a3f35] flex items-center justify-center active:bg-[#f6c959]"
                    aria-label="Move Right"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              )}

              {/* Current Mission Bar */}
              <div className="pointer-events-auto mx-auto px-4 py-2.5 rounded-2xl bg-[#fbf5e6]/95 border-2 border-[#2a3f35] shadow-md max-w-md flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#f6c959] border border-[#2a3f35] flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4 text-[#22352c]" />
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="text-xs font-semibold text-[#556b5f] tabular-nums">
                    Objective · {activeMission.progress}
                  </div>
                  <div className="text-sm font-bold text-[#22352c] truncate">
                    {activeMission.title}
                  </div>
                </div>
              </div>

              {/* Action / Interact Button */}
              <div className="pointer-events-auto shrink-0">
                {nearby ? (
                  <button
                    onClick={() => engineRef.current?.triggerInteract()}
                    className="h-12 px-5 rounded-xl bg-[#ee7b54] hover:bg-[#dc6840] text-[#fbf5e6] font-bold text-sm border-2 border-[#2a3f35] shadow-lg transition-transform active:scale-95 whitespace-nowrap"
                  >
                    {nearby.promptText} <span className="hidden sm:inline opacity-85">[E]</span>
                  </button>
                ) : (
                  <div className="hidden lg:block px-3 py-2 rounded-xl bg-[#fbf5e6]/88 border border-[#2a3f35]/40 text-xs font-medium text-[#2f453a] whitespace-nowrap">
                    WASD Move · E Interact · M Map
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Notification Toasts */}
          <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`animate-toast-pop px-4 py-2 rounded-xl border-2 shadow-lg text-sm font-semibold flex items-center gap-2 whitespace-nowrap ${
                  t.tone === 'achievement'
                    ? 'bg-[#fff2cf] border-[#d6971c] text-[#453108]'
                    : t.tone === 'mission'
                      ? 'bg-[#dff2e6] border-[#2f6f4e] text-[#1d4430]'
                      : t.tone === 'clue'
                        ? 'bg-[#e6f4fb] border-[#2ea7b8] text-[#1b4652]'
                        : 'bg-[#fbf5e6] border-[#2a3f35] text-[#22352c]'
                }`}
              >
                <span>{t.title}</span>
                {t.detail && <span className="opacity-75 tabular-nums">· {t.detail}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ENDING VIEW */}
      {screen === 'ENDING' && (
        <EndingView
          save={save}
          onPlayAgain={startNewGame}
          onMainMenu={() => {
            setModal('NONE');
            setScreen('TITLE');
          }}
        />
      )}

      {/* MODALS */}
      {modal === 'INVENTORY' && (
        <InventoryModal inventory={save.inventory} onClose={() => setModal('NONE')} />
      )}
      {modal === 'MAP' && (
        <IslandMapModal
          save={save}
          onTravel={(lvl) => travelToLevel(lvl)}
          onClose={() => setModal('NONE')}
        />
      )}
      {modal === 'MISSIONS' && (
        <MissionsModal save={save} onClose={() => setModal('NONE')} />
      )}
      {modal === 'SETTINGS' && (
        <SettingsModal
          sound={save.sound}
          hasSave={save.hasSave}
          onChangeSound={handleSoundChange}
          onRequestReset={() => setModal('CONFIRM_RESET')}
          onClose={() => setModal('NONE')}
        />
      )}
      {modal === 'CONFIRM_RESET' && (
        <ConfirmResetModal
          onConfirm={handleResetConfirm}
          onCancel={() => setModal('SETTINGS')}
        />
      )}
      {modal === 'HOW_TO_PLAY' && <HowToPlayModal onClose={() => setModal('NONE')} />}
      {modal === 'PAUSE' && (
        <PauseModal
          onResume={() => setModal('NONE')}
          onOpenSettings={() => setModal('SETTINGS')}
          onReturnTitle={() => {
            setModal('NONE');
            setScreen('TITLE');
          }}
        />
      )}
      {modal === 'DIALOGUE' && dialogue && (
        <DialogueModal
          dialogue={dialogue}
          onClose={() => {
            const cb = dialogue.onCloseAction;
            setDialogue(null);
            setModal('NONE');
            if (cb) cb();
          }}
        />
      )}
      {modal === 'PUZZLE_KEY_CHEST' && (
        <KeyChestModal
          hasKey={(save.inventory.brass_key ?? 0) > 0}
          alreadyOpened={save.flags.includes('chest_opened')}
          onUnlock={() => {
            applyProgress((prev) => ({
              ...prev,
              flags: prev.flags.includes('chest_opened') ? prev.flags : [...prev.flags, 'chest_opened'],
              inventory: {
                ...prev.inventory,
                battery: (prev.inventory.battery ?? 0) + (prev.flags.includes('chest_opened') ? 0 : 1),
              },
              score: prev.scoredIds.includes('puzzle_chest') ? prev.score : prev.score + 30,
              scoredIds: prev.scoredIds.includes('puzzle_chest')
                ? prev.scoredIds
                : [...prev.scoredIds, 'puzzle_chest'],
              puzzlesSolved: prev.puzzlesSolved.includes('chest_battery')
                ? prev.puzzlesSolved
                : [...prev.puzzlesSolved, 'chest_battery'],
            }));
            pushToast('Radio Battery collected! (Part 1/3)', 'pickup', '+30 pts');
            setModal('NONE');
          }}
          onClose={() => setModal('NONE')}
        />
      )}
      {modal === 'PUZZLE_CABIN_LOCK' && (
        <CabinLockModal
          alreadyUnlocked={save.flags.includes('cabin_unlocked')}
          cluesFound={{
            camp: (save.inventory.note_camp ?? 0) > 0,
            lake: (save.inventory.note_lake ?? 0) > 0,
            porch: (save.inventory.note_cabin_1 ?? 0) > 0,
            photo: (save.inventory.photo_cabin ?? 0) > 0,
          }}
          onSolve={() => {
            applyProgress((prev) => ({
              ...prev,
              flags: prev.flags.includes('cabin_unlocked') ? prev.flags : [...prev.flags, 'cabin_unlocked'],
              inventory: {
                ...prev.inventory,
                tuning_dial:
                  (prev.inventory.tuning_dial ?? 0) + (prev.flags.includes('cabin_unlocked') ? 0 : 1),
              },
              score: prev.scoredIds.includes('puzzle_cabin_lock') ? prev.score : prev.score + 30,
              scoredIds: prev.scoredIds.includes('puzzle_cabin_lock')
                ? prev.scoredIds
                : [...prev.scoredIds, 'puzzle_cabin_lock'],
              puzzlesSolved: prev.puzzlesSolved.includes('cabin_lock')
                ? prev.puzzlesSolved
                : [...prev.puzzlesSolved, 'cabin_lock'],
            }));
            pushToast('Precision Tuning Dial collected! (Part 3/3)', 'pickup', '+30 pts');
            setModal('NONE');
          }}
          onClose={() => setModal('NONE')}
        />
      )}
      {modal === 'PUZZLE_REPAIR' && (
        <RepairRadioModal
          inventory={save.inventory}
          repaired={save.flags.includes('tower_repaired')}
          onRepairComplete={() => {
            applyProgress((prev) => ({
              ...prev,
              flags: prev.flags.includes('tower_repaired') ? prev.flags : [...prev.flags, 'tower_repaired'],
              score: prev.scoredIds.includes('repair_tower') ? prev.score : prev.score + 30,
              scoredIds: prev.scoredIds.includes('repair_tower')
                ? prev.scoredIds
                : [...prev.scoredIds, 'repair_tower'],
            }));
            pushToast('Radio Tower Repaired!', 'mission', '+30 pts');
            setModal('PUZZLE_RADIO_FREQ');
          }}
          onClose={() => setModal('NONE')}
        />
      )}
      {modal === 'PUZZLE_RADIO_FREQ' && (
        <RadioFrequencyModal
          onSolved={() => {
            applyProgress((prev) => ({
              ...prev,
              flags: prev.flags.includes('tower_tuned') ? prev.flags : [...prev.flags, 'tower_tuned'],
              inventory: { ...prev.inventory, tower_badge: 1 },
              score: prev.scoredIds.includes('puzzle_radio_freq') ? prev.score : prev.score + 30,
              scoredIds: prev.scoredIds.includes('puzzle_radio_freq')
                ? prev.scoredIds
                : [...prev.scoredIds, 'puzzle_radio_freq'],
              puzzlesSolved: prev.puzzlesSolved.includes('radio_freq')
                ? prev.puzzlesSolved
                : [...prev.puzzlesSolved, 'radio_freq'],
            }));
            setModal('NONE');
            setScreen('ENDING');
          }}
          onClose={() => setModal('NONE')}
        />
      )}
      {modal === 'LEVEL_COMPLETE' && levelDoneInfo && (
        <LevelCompleteModal
          levelId={levelDoneInfo.levelId}
          nextLevelId={levelDoneInfo.nextLevelId}
          summary={LEVELS[levelDoneInfo.levelId].completeSummary}
          onContinue={() => {
            if (levelDoneInfo.nextLevelId) {
              travelToLevel(levelDoneInfo.nextLevelId);
            } else {
              setModal('NONE');
            }
            setLevelDoneInfo(null);
          }}
          onStay={() => {
            setModal('NONE');
            setLevelDoneInfo(null);
          }}
        />
      )}
    </div>
  );
}

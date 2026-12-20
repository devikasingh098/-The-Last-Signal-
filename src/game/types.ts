export type LevelId = 1 | 2 | 3 | 4 | 5;

export type ScreenMode =
  | 'TITLE'
  | 'PLAYING'
  | 'ENDING';

export type ModalType =
  | 'NONE'
  | 'INVENTORY'
  | 'MAP'
  | 'MISSIONS'
  | 'SETTINGS'
  | 'HOW_TO_PLAY'
  | 'PAUSE'
  | 'DIALOGUE'
  | 'PUZZLE_KEY_CHEST'
  | 'PUZZLE_CABIN_LOCK'
  | 'PUZZLE_RADIO_FREQ'
  | 'PUZZLE_REPAIR'
  | 'LEVEL_COMPLETE'
  | 'CONFIRM_RESET';

export type ItemId =
  | 'backpack'
  | 'water'
  | 'radio'
  | 'wood'
  | 'berries'
  | 'brass_key'
  | 'battery'
  | 'whistle'
  | 'copper_coil'
  | 'tuning_dial'
  | 'note_beach'
  | 'note_camp'
  | 'note_lake'
  | 'note_cabin_1'
  | 'note_cabin_2'
  | 'photo_cabin'
  | 'tower_badge';

export type ItemCategory = 'gear' | 'resource' | 'radio_part' | 'clue' | 'special';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  description: string;
  shortNote?: string;
  points: number;
  icon: string;
}

export type ObstacleKind =
  | 'pine'
  | 'oak'
  | 'palm'
  | 'rock'
  | 'boulder'
  | 'plane'
  | 'tent'
  | 'campfire'
  | 'cabin'
  | 'tower'
  | 'fence_h'
  | 'fence_v'
  | 'crate'
  | 'bush'
  | 'log'
  | 'stump'
  | 'mailbox'
  | 'signpost';

export interface Obstacle {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  /** Collision shape: circle if r provided, rect if w & h provided */
  r?: number;
  w?: number;
  h?: number;
  scale?: number;
  solid?: boolean;
  label?: string;
}

export interface DecorPatch {
  kind: 'flower_cluster' | 'mushroom' | 'lilypad' | 'shell' | 'grass_tuft' | 'pebbles' | 'reed' | 'lantern_post' | 'photo_frame' | 'moss_sparkle';
  x: number;
  y: number;
  color?: string;
  scale?: number;
}

export interface WaterZone {
  shape: 'rect' | 'ellipse' | 'poly';
  x: number;
  y: number;
  w?: number;
  h?: number;
  rx?: number;
  ry?: number;
  points?: Array<{ x: number; y: number }>;
  solid: boolean;
}

export interface AnimalDef {
  id: string;
  kind: 'crab' | 'seagull' | 'fox' | 'otter' | 'bunny' | 'butterfly';
  x: number;
  y: number;
  patrolRadius: number;
  speed: number;
  phase: number;
  interactableId?: string;
}

export type InteractableKind =
  | 'pickup'
  | 'inspect'
  | 'signal'
  | 'animal'
  | 'chest'
  | 'cabin_door'
  | 'radio_console'
  | 'exit_gate'
  | 'search_spot';

export interface InteractableDef {
  id: string;
  kind: InteractableKind;
  name: string;
  x: number;
  y: number;
  radius?: number;
  itemId?: ItemId;
  qty?: number;
  points?: number;
  promptText: string;
  dialogueTitle?: string;
  dialogueBody?: string[];
  /** Hidden until condition met */
  requiresFlag?: string;
  /** Sets this flag when interacted */
  setsFlag?: string;
  /** Level exit target */
  targetLevel?: LevelId;
  /** Custom visual icon / style */
  visual:
    | 'backpack'
    | 'water'
    | 'radio'
    | 'wood'
    | 'berries'
    | 'note'
    | 'photo'
    | 'signal_beacon'
    | 'moss_glow'
    | 'chest'
    | 'key'
    | 'battery'
    | 'whistle'
    | 'otter'
    | 'fox'
    | 'coil'
    | 'cabin_lock'
    | 'dial'
    | 'console'
    | 'trail_sign'
    | 'shell_sparkle';
}

export interface LevelDef {
  id: LevelId;
  name: string;
  subtitle: string;
  theme: 'beach' | 'forest' | 'lake' | 'cabin' | 'tower';
  width: number;
  height: number;
  spawn: { x: number; y: number };
  objectiveSummary: string;
  groundColor: string;
  pathColor: string;
  waterColor?: string;
  ambientLight: string;
  paths: Array<Array<{ x: number; y: number }>>;
  waterZones: WaterZone[];
  obstacles: Obstacle[];
  decor: DecorPatch[];
  animals: AnimalDef[];
  interactables: InteractableDef[];
  mapPos: { x: number; y: number }; // percentage coords on SVG island map
  unlockText: string;
  completeSummary: string;
}

export interface MissionDef {
  id: string;
  levelId: LevelId;
  title: string;
  description: string;
  target: number;
  points: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  points: number;
}

export interface ToastNotice {
  id: number;
  title: string;
  detail?: string;
  tone: 'pickup' | 'clue' | 'mission' | 'achievement' | 'info';
}

export interface SoundPrefs {
  music: boolean;
  sfx: boolean;
}

export interface DialoguePayload {
  title: string;
  lines: string[];
  badge?: string;
  actionLabel?: string;
  onCloseAction?: () => void;
}

export interface SaveState {
  version: number;
  hasSave: boolean;
  currentLevel: LevelId;
  playerPos: { x: number; y: number };
  facing: 'down' | 'up' | 'left' | 'right';
  health: number;
  maxHealth: number;
  score: number;
  inventory: Partial<Record<ItemId, number>>;
  collectedIds: string[];
  scoredIds: string[];
  flags: string[];
  completedMissions: string[];
  completedLevels: LevelId[];
  unlockedLevels: LevelId[];
  visitedLevels: LevelId[];
  achievements: string[];
  puzzlesSolved: string[];
  sound: SoundPrefs;
  gameFinished: boolean;
  updatedAt: number;
}

export interface EngineSnapshot {
  levelId: LevelId;
  playerPos: { x: number; y: number };
  nearbyInteractable: {
    id: string;
    name: string;
    promptText: string;
    kind: InteractableKind;
  } | null;
}

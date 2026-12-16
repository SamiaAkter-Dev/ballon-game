"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Mode = "timed" | "endless";
type Screen = "start" | "playing" | "paused" | "over";
type MenuPanel = "badges" | "themes" | null;
type BalloonKind = "round" | "oval" | "heart" | "star" | "gem" | "bear" | "cat" | "twist" | "gold" | "ice" | "bomb" | "color-bomb" | "striped" | "mega";
type PowerKind = "color-bomb" | "striped" | "mega";
type BadgeId = "combo-master" | "gold-hunter" | "pop-legend";
type ThemeId = "classic" | "sunny-beach" | "festival-night" | "outer-space";
type RGB = readonly [number, number, number];
type SkyPalette = readonly [RGB, RGB, RGB];
type ThemeDefinition = {
  id: ThemeId;
  name: string;
  description: string;
  icon: string;
  unlockScore: number;
  day: SkyPalette;
  night: SkyPalette;
};
type GameNotification = { title: string; message: string; icon: string };
type Balloon = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  drift: number;
  phase: number;
  kind: BalloonKind;
  color: string;
  points: number;
  wobble: number;
};
type Particle = { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; size: number; color: string; rotation: number; spin: number; gravity?: number; sparkle?: boolean };
type FloatText = { x: number; y: number; text: string; color: string; life: number };
type BeamEffect = { x: number; y: number; axis: "horizontal" | "vertical"; life: number; maxLife: number };
type ShockwaveEffect = { x: number; y: number; radius: number; life: number; maxLife: number };
type ZapEffect = { x: number; y: number; targetX: number; targetY: number; color: string; life: number; maxLife: number };
type GameState = {
  balloons: Balloon[];
  particles: Particle[];
  texts: FloatText[];
  beams: BeamEffect[];
  shockwaves: ShockwaveEffect[];
  zaps: ZapEffect[];
  lastSpawn: number;
  elapsed: number;
  remaining: number;
  score: number;
  lives: number;
  combo: number;
  lastPop: number;
  freezeUntil: number;
  running: boolean;
  mode: Mode;
  frame: number;
  width: number;
  height: number;
  skyProgress: number;
  pops: number;
  goldPops: number;
  shakeUntil: number;
  shakeStrength: number;
  shakeDuration: number;
  shakeDirection: "both" | "horizontal" | "vertical";
  flashUntil: number;
  flashColor: string;
};

const colors = ["#ff5e9f", "#ffba55", "#7cdeae", "#61c9ff", "#ad85ff", "#ff7394", "#ffe36e"];
const rainbowColors = ["#ff5370", "#ffb84d", "#fff06a", "#66e59c", "#57caff", "#a57aff"];
const powerTrailColors: Record<PowerKind, readonly string[]> = {
  "color-bomb": rainbowColors,
  striped: ["#56f3ff", "#c5ffff", "#ffffff"],
  mega: ["#d99aff", "#ffdc75", "#ffffff"],
};
const balloonKinds: BalloonKind[] = ["round", "round", "oval", "heart", "star", "gem", "bear", "cat", "twist"];
const BADGES: { id: BadgeId; name: string; description: string; icon: string }[] = [
  { id: "combo-master", name: "Combo Master", description: "Reach a 10-pop combo streak in one game.", icon: "⚡" },
  { id: "gold-hunter", name: "Gold Hunter", description: "Pop 5 golden balloons in one game.", icon: "🌟" },
  { id: "pop-legend", name: "Pop Legend", description: "Pop 50 balloons in one game.", icon: "🎈" },
];
const THEMES: ThemeDefinition[] = [
  {
    id: "classic",
    name: "Fiesta Classic",
    description: "The original bright fiesta sky.",
    icon: "🎉",
    unlockScore: 0,
    day: [[104, 176, 246], [247, 185, 180], [255, 222, 179]],
    night: [[27, 38, 122], [73, 67, 141], [67, 63, 131]],
  },
  {
    id: "sunny-beach",
    name: "Sunny Beach",
    description: "Turquoise skies and golden sand.",
    icon: "🏖️",
    unlockScore: 1500,
    day: [[65, 190, 255], [116, 221, 238], [255, 213, 147]],
    night: [[20, 75, 142], [54, 117, 166], [67, 96, 135]],
  },
  {
    id: "festival-night",
    name: "Festival Night",
    description: "A glowing sunset over the festival.",
    icon: "🎆",
    unlockScore: 3500,
    day: [[255, 122, 134], [255, 174, 113], [255, 213, 154]],
    night: [[37, 27, 105], [88, 44, 125], [39, 35, 102]],
  },
  {
    id: "outer-space",
    name: "Outer Space",
    description: "A cosmic sky full of stars.",
    icon: "🪐",
    unlockScore: 7000,
    day: [[89, 103, 230], [141, 103, 211], [243, 119, 189]],
    night: [[7, 10, 42], [25, 17, 76], [55, 24, 108]],
  },
];
const BADGE_IDS = BADGES.map((badge) => badge.id);
const THEME_IDS = THEMES.map((theme) => theme.id);
const BADGES_STORAGE_KEY = "nishat-pop-fiesta-badges";
const THEMES_STORAGE_KEY = "nishat-pop-fiesta-themes";
const SELECTED_THEME_STORAGE_KEY = "nishat-pop-fiesta-selected-theme";
const initialState = (): GameState => ({
  balloons: [], particles: [], texts: [], beams: [], shockwaves: [], zaps: [], lastSpawn: 0, elapsed: 0, remaining: 60, score: 0,
  lives: 3, combo: 0, lastPop: 0, freezeUntil: 0, running: false, mode: "timed",
  frame: 0, width: 0, height: 0, skyProgress: 0, pops: 0, goldPops: 0, shakeUntil: 0, shakeStrength: 0,
  shakeDuration: 650, shakeDirection: "both", flashUntil: 0, flashColor: "#ffffff",
});

function isPowerBalloon(kind: BalloonKind): kind is PowerKind {
  return kind === "color-bomb" || kind === "striped" || kind === "mega";
}

function rgbaFromHex(hex: string, alpha: number) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function readStoredValues<T extends string>(key: string, validValues: readonly T[]): T[] {
  const stored = window.localStorage.getItem(key);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is T =>
      typeof value === "string" && validValues.some((validValue) => validValue === value)
    );
  } catch (error) {
    console.error(`Unable to read saved game data for ${key}.`, error);
    return [];
  }
}

function blendSkyColor(day: RGB, night: RGB, progress: number) {
  const channels = day.map((value, index) => Math.round(value + (night[index] - value) * progress));
  return `rgb(${channels.join(", ")})`;
}

function pathStar(ctx: CanvasRenderingContext2D, points = 5, outer = 1, inner = 0.48) {
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function balloonPath(ctx: CanvasRenderingContext2D, kind: BalloonKind) {
  switch (kind) {
    case "heart":
      ctx.moveTo(0, 0.38);
      ctx.bezierCurveTo(-1.28, -0.32, -0.9, -1.02, -0.35, -0.91);
      ctx.quadraticCurveTo(0, -0.84, 0, -0.5);
      ctx.quadraticCurveTo(0.13, -1.15, 0.72, -0.88);
      ctx.bezierCurveTo(1.35, -0.6, 0.87, 0.02, 0, 0.38);
      ctx.closePath();
      break;
    case "star":
      pathStar(ctx, 5, 1, 0.51);
      break;
    case "gem":
      ctx.moveTo(0, -1);
      ctx.lineTo(0.82, -0.4);
      ctx.lineTo(0.65, 0.55);
      ctx.lineTo(0, 1);
      ctx.lineTo(-0.65, 0.55);
      ctx.lineTo(-0.82, -0.4);
      ctx.closePath();
      break;
    case "bear":
      ctx.arc(-0.62, -0.71, 0.39, 0, Math.PI * 2);
      ctx.arc(0.62, -0.71, 0.39, 0, Math.PI * 2);
      ctx.moveTo(0, -1);
      ctx.bezierCurveTo(0.95, -1, 0.98, 0.65, 0, 0.72);
      ctx.bezierCurveTo(-0.98, 0.65, -0.95, -1, 0, -1);
      ctx.closePath();
      break;
    case "cat":
      ctx.moveTo(-1, -0.38);
      ctx.lineTo(-0.74, -1);
      ctx.lineTo(-0.24, -0.66);
      ctx.quadraticCurveTo(0, -0.76, 0.24, -0.66);
      ctx.lineTo(0.74, -1);
      ctx.lineTo(1, -0.38);
      ctx.bezierCurveTo(1.04, 0.48, 0.6, 0.9, 0, 0.9);
      ctx.bezierCurveTo(-0.6, 0.9, -1.04, 0.48, -1, -0.38);
      ctx.closePath();
      break;
    case "twist":
      ctx.moveTo(-0.78, -0.82);
      ctx.bezierCurveTo(-0.4, -0.42, 0.55, -0.42, 0.75, -0.05);
      ctx.bezierCurveTo(0.96, 0.33, 0.24, 0.28, -0.28, 0.5);
      ctx.bezierCurveTo(-0.76, 0.7, -0.3, 0.99, 0.45, 0.82);
      ctx.lineTo(0.58, 0.65);
      ctx.bezierCurveTo(-0.05, 0.77, -0.35, 0.7, 0.02, 0.57);
      ctx.bezierCurveTo(0.72, 0.31, 1.08, -0.02, 0.63, -0.34);
      ctx.bezierCurveTo(0.34, -0.57, -0.34, -0.58, -0.58, -0.88);
      ctx.closePath();
      break;
    default:
      ctx.ellipse(0, 0, kind === "oval" ? 0.76 : 0.82, 1, 0, 0, Math.PI * 2);
  }
}

function drawBalloon(ctx: CanvasRenderingContext2D, balloon: Balloon, time: number) {
  const { x, y, radius, kind, color } = balloon;
  const scaleX = kind === "oval" ? 0.78 : kind === "gem" ? 0.86 : 1;
  ctx.save();
  ctx.translate(x + Math.sin(time * 1.8 + balloon.phase) * balloon.wobble, y);
  ctx.rotate(Math.sin(time * 1.3 + balloon.phase) * 0.08);
  ctx.scale(radius * scaleX, radius * (kind === "oval" ? 1.18 : 1));

  if (isPowerBalloon(kind)) {
    const pulse = 0.78 + Math.sin(time * 7 + balloon.phase) * 0.22;
    const glowColors = powerTrailColors[kind];
    const aura = ctx.createRadialGradient(0, 0, 0.18, 0, 0, 1.82);
    aura.addColorStop(0, rgbaFromHex("#ffffff", 0.52 * pulse));
    if (kind === "color-bomb") {
      glowColors.forEach((glowColor, index) => {
        aura.addColorStop(0.24 + index * 0.1, rgbaFromHex(glowColor, 0.4 * pulse));
      });
    } else {
      aura.addColorStop(0.34, rgbaFromHex(glowColors[0], 0.48 * pulse));
      aura.addColorStop(0.76, rgbaFromHex(glowColors[0], 0.2 * pulse));
    }
    aura.addColorStop(1, rgbaFromHex(glowColors[0], 0));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = aura;
    ctx.shadowColor = glowColors[0];
    ctx.shadowBlur = 0.28 + pulse * 0.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.82, 1.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.45 + pulse * 0.45;
    ctx.strokeStyle = kind === "color-bomb" ? "#fff" : glowColors[0];
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.16, 1.16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  balloonPath(ctx, kind);
  const gradient = ctx.createLinearGradient(-0.7, -1, 0.75, 0.9);
  gradient.addColorStop(0, "rgba(255,255,255,.77)");
  if (kind === "color-bomb") {
    rainbowColors.forEach((rainbowColor, index) => gradient.addColorStop(0.12 + index * 0.14, rainbowColor));
  } else {
    gradient.addColorStop(0.17, color);
    gradient.addColorStop(0.68, color);
  }
  gradient.addColorStop(1, "rgba(33,14,66,.42)");
  ctx.fillStyle = gradient;
  ctx.shadowColor = color;
  ctx.shadowBlur = ["gold", "color-bomb", "striped", "mega"].includes(kind) ? 24 : 12;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = "rgba(255,255,255,.55)";
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(-0.37, -0.48, 0.15, 0.27, -0.36, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.25, 0.22, 0.55, 0.21, -0.28, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.12)";
  ctx.fill();
  ctx.restore();

  if (kind === "color-bomb") {
    ctx.save();
    ctx.clip();
    ctx.rotate(time * 2.2);
    const swirl = ctx.createLinearGradient(-1, -1, 1, 1);
    rainbowColors.forEach((rainbowColor, index) => swirl.addColorStop(index / (rainbowColors.length - 1), rainbowColor));
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const progress = i / 90;
      const angle = progress * Math.PI * 5;
      const distance = 0.06 + progress * 0.72;
      const px = Math.cos(angle) * distance;
      const py = Math.sin(angle) * distance;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = swirl;
    ctx.lineWidth = 0.14;
    ctx.shadowColor = "#fff";
    ctx.shadowBlur = 0.12;
    ctx.stroke();
    ctx.restore();
  } else if (kind === "striped") {
    ctx.save();
    ctx.clip();
    ctx.rotate(-0.55 + Math.sin(time * 2 + balloon.phase) * 0.12);
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 0.17;
    for (let stripe = -4; stripe <= 4; stripe++) {
      ctx.beginPath();
      ctx.moveTo(stripe * 0.42, -1.2);
      ctx.lineTo(stripe * 0.42, 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (kind === "gold" || kind === "ice" || kind === "bomb" || kind === "bear" || kind === "cat" || kind === "color-bomb" || kind === "striped" || kind === "mega") {
    ctx.fillStyle = kind === "ice" ? "#dff9ff" : kind === "bomb" ? "#fff0f2" : kind === "color-bomb" || kind === "striped" || kind === "mega" ? "#fff" : "rgba(70,31,66,.72)";
    ctx.font = "bold 0.64px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const icon = kind === "gold" ? "★" : kind === "ice" ? "❄" : kind === "bomb" ? "✦" : kind === "color-bomb" ? "✦" : kind === "striped" ? "⚡" : kind === "mega" ? "✹" : "•";
    if (["bear", "cat"].includes(kind)) {
      ctx.beginPath(); ctx.arc(-0.3, -0.03, 0.055, 0, Math.PI * 2); ctx.arc(0.3, -0.03, 0.055, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0.2, 0.075, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillText(icon, 0, 0.04);
    }
  }
  if (kind === "bomb") {
    ctx.strokeStyle = "#f9d55f";
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(0.35, -0.7);
    ctx.quadraticCurveTo(0.65, -1.02, 0.74, -0.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.74, -0.9, 0.1, 0, Math.PI * 2);
    ctx.fillStyle = "#ffb94e";
    ctx.fill();
  }
  ctx.restore();

  if (!["star", "gem", "twist"].includes(kind)) {
    ctx.beginPath();
    ctx.moveTo(x, y + radius * 0.88);
    ctx.quadraticCurveTo(x + 2, y + radius + 7, x - 1, y + radius + 15);
    ctx.strokeStyle = "rgba(255,255,255,.65)";
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

function newBalloon(width: number, height: number, elapsed: number, mode: Mode): Balloon {
  const roll = Math.random();
  let kind: BalloonKind;
  if (roll < 0.035) kind = "gold";
  else if (roll < 0.09) kind = "ice";
  else if (roll < 0.24) kind = "bomb";
  else if (roll < 0.27) kind = "color-bomb";
  else if (roll < 0.30) kind = "striped";
  else if (roll < 0.33) kind = "mega";
  else kind = balloonKinds[Math.floor(Math.random() * balloonKinds.length)];
  const radius = 25 + Math.random() * 13;
  return {
    x: radius + Math.random() * Math.max(1, width - radius * 2),
    y: height + radius + Math.random() * 80,
    radius,
    speed: (90 + Math.random() * 45) * (1 + Math.min(elapsed / 55, 1.8)) * (mode === "timed" ? 1.65 : 1),
    drift: (Math.random() - 0.5) * 24,
    phase: Math.random() * Math.PI * 2,
    kind,
    color: kind === "gold" ? "#ffd45b" : kind === "ice" ? "#76e5ff" : kind === "bomb" ? "#6d516f" : kind === "color-bomb" ? "#fa70d5" : kind === "striped" ? "#42e3f5" : kind === "mega" ? "#c47aff" : colors[Math.floor(Math.random() * colors.length)],
    points: kind === "gold" ? 30 : kind === "ice" ? 15 : kind === "bomb" ? 0 : kind === "star" || kind === "gem" || kind === "color-bomb" || kind === "striped" || kind === "mega" ? 20 : 10,
    wobble: 3 + Math.random() * 8,
  };
}

function addBurstParticles(state: GameState, x: number, y: number, particleColors: readonly string[], count: number, speedScale = 1) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (50 + Math.random() * 190) * speedScale;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 35,
      life: 0.45 + Math.random() * 0.55, maxLife: 1, size: 3 + Math.random() * 6,
      color: particleColors[Math.floor(Math.random() * particleColors.length)],
      rotation: Math.random() * 6, spin: (Math.random() - 0.5) * 9,
    });
  }
}

function addSparkleParticle(state: GameState, x: number, y: number, color: string) {
  const life = 0.28 + Math.random() * 0.28;
  state.particles.push({
    x, y, vx: (Math.random() - 0.5) * 28, vy: 12 + Math.random() * 28,
    life, maxLife: life, size: 2.5 + Math.random() * 4, color,
    rotation: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 3,
    gravity: -18, sparkle: true,
  });
}

function makeAudio() {
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AudioContextClass ? new AudioContextClass() : null;
}

function playPop(audio: AudioContext | null, kind: BalloonKind) {
  if (!audio || audio.state !== "running") return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = kind === "gold" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(kind === "ice" ? 680 : kind === "gold" ? 880 : 510 + Math.random() * 180, now);
  oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.11);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.13);
}

function playPowerTone(audio: AudioContext, waveform: OscillatorType, start: number, duration: number, startFrequency: number, endFrequency: number, volume: number) {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(startFrequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.02, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playPowerSound(audio: AudioContext | null, kind: PowerKind) {
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  if (kind === "color-bomb") {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) => {
      playPowerTone(audio, "sine", now + index * 0.065, 0.34, frequency, frequency * 1.12, 0.16);
    });
    playPowerTone(audio, "triangle", now + 0.08, 0.42, 1568, 784, 0.07);
  } else if (kind === "striped") {
    playPowerTone(audio, "sawtooth", now, 0.32, 1180, 105, 0.19);
    playPowerTone(audio, "sine", now, 0.22, 210, 62, 0.12);
  } else {
    playPowerTone(audio, "sine", now, 0.78, 92, 32, 0.3);
    playPowerTone(audio, "triangle", now + 0.015, 0.58, 185, 42, 0.11);
    playPowerTone(audio, "sawtooth", now, 0.48, 65, 28, 0.075);
  }
}

function playMusicTone(audio: AudioContext, frequency: number, duration: number, volume: number) {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(initialState());
  const audioRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const musicAllowedRef = useRef(false);
  const musicStepRef = useRef(0);
  const animationRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const highScoreRef = useRef(0);
  const unlockedBadgesRef = useRef<BadgeId[]>([]);
  const unlockedThemesRef = useRef<ThemeId[]>(["classic"]);
  const notificationQueueRef = useRef<GameNotification[]>([]);
  const notificationTimerRef = useRef<number | null>(null);
  const [screen, setScreen] = useState<Screen>("start");
  const [mode, setMode] = useState<Mode>("timed");
  const [menuPanel, setMenuPanel] = useState<MenuPanel>(null);
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState({ score: 0, lives: 3, remaining: 60, combo: 0, frozen: false });
  const [highScore, setHighScore] = useState(0);
  const [finalScore, setFinalScore] = useState(0);
  const [bestAtEnd, setBestAtEnd] = useState(false);
  const [unlockedBadges, setUnlockedBadges] = useState<BadgeId[]>([]);
  const [unlockedThemes, setUnlockedThemes] = useState<ThemeId[]>(["classic"]);
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>("classic");
  const [notification, setNotification] = useState<GameNotification | null>(null);

  const enqueueNotification = useCallback((next: GameNotification) => {
    notificationQueueRef.current.push(next);
    if (notificationTimerRef.current !== null) return;

    const showNext = () => {
      const current = notificationQueueRef.current.shift();
      setNotification(current ?? null);
      if (current) {
        notificationTimerRef.current = window.setTimeout(showNext, 2800);
      } else {
        notificationTimerRef.current = null;
      }
    };
    showNext();
  }, []);

  const unlockBadge = useCallback((badgeId: BadgeId) => {
    if (unlockedBadgesRef.current.includes(badgeId)) return;
    const updated = [...unlockedBadgesRef.current, badgeId];
    unlockedBadgesRef.current = updated;
    setUnlockedBadges(updated);
    window.localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(updated));
    const badge = BADGES.find((item) => item.id === badgeId);
    if (badge) {
      enqueueNotification({ title: "Badge unlocked!", message: badge.name, icon: badge.icon });
    }
  }, [enqueueNotification]);

  const unlockThemesForScore = useCallback((score: number) => {
    const updated = [...unlockedThemesRef.current];
    let didUnlock = false;
    for (const theme of THEMES) {
      if (score >= theme.unlockScore && !updated.includes(theme.id)) {
        updated.push(theme.id);
        didUnlock = true;
        enqueueNotification({ title: "New theme unlocked!", message: theme.name, icon: theme.icon });
      }
    }
    if (didUnlock) {
      unlockedThemesRef.current = updated;
      setUnlockedThemes(updated);
      window.localStorage.setItem(THEMES_STORAGE_KEY, JSON.stringify(updated));
    }
  }, [enqueueNotification]);

  const recordBestScore = useCallback((score: number) => {
    if (score <= highScoreRef.current) return;
    highScoreRef.current = score;
    setHighScore(score);
    window.localStorage.setItem("nishat-pop-fiesta-high-score", String(score));
    unlockThemesForScore(score);
  }, [unlockThemesForScore]);

  const stopBackgroundMusic = useCallback(() => {
    musicAllowedRef.current = false;
    if (musicTimerRef.current !== null) {
      window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
    }
  }, []);

  const startBackgroundMusic = useCallback(() => {
    if (!audioRef.current) audioRef.current = makeAudio();
    const audio = audioRef.current;
    if (!audio) return;
    musicAllowedRef.current = true;

    const startSequence = () => {
      if (!musicAllowedRef.current || musicTimerRef.current !== null) return;
      const melody = [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 698.46, 880, 698.46, 659.25, 783.99, 1046.5, 880, 783.99, 659.25];
      const bass = [130.81, 164.81, 196, 174.61];
      const playStep = () => {
        const step = musicStepRef.current++;
        playMusicTone(audio, melody[step % melody.length], 0.2, 0.025);
        if (step % 4 === 0) playMusicTone(audio, bass[Math.floor(step / 4) % bass.length], 0.42, 0.014);
      };
      playStep();
      musicTimerRef.current = window.setInterval(playStep, 230);
    };

    if (audio.state === "running") {
      startSequence();
    } else {
      void audio.resume().then(startSequence).catch((error: unknown) => {
        console.error("Unable to start background music.", error);
      });
    }
  }, []);

  useEffect(() => {
    const stored = Number(window.localStorage.getItem("nishat-pop-fiesta-high-score") || "0");
    const savedHighScore = Number.isFinite(stored) ? stored : 0;
    highScoreRef.current = savedHighScore;
    setHighScore(savedHighScore);
    const savedBadges = readStoredValues(BADGES_STORAGE_KEY, BADGE_IDS);
    unlockedBadgesRef.current = savedBadges;
    setUnlockedBadges(savedBadges);
    const savedThemes = Array.from(new Set<ThemeId>(["classic", ...readStoredValues(THEMES_STORAGE_KEY, THEME_IDS)]));
    unlockedThemesRef.current = savedThemes;
    setUnlockedThemes(savedThemes);
    unlockThemesForScore(savedHighScore);
    const storedTheme = window.localStorage.getItem(SELECTED_THEME_STORAGE_KEY);
    const savedTheme = THEMES.find((theme) => theme.id === storedTheme && unlockedThemesRef.current.includes(theme.id));
    if (savedTheme) setSelectedTheme(savedTheme.id);
  }, [unlockThemesForScore]);

  useEffect(() => () => {
    if (notificationTimerRef.current !== null) window.clearTimeout(notificationTimerRef.current);
  }, []);

  const equipTheme = useCallback((themeId: ThemeId) => {
    if (!unlockedThemesRef.current.includes(themeId)) return;
    setSelectedTheme(themeId);
    window.localStorage.setItem(SELECTED_THEME_STORAGE_KEY, themeId);
    setMenuPanel(null);
  }, []);

  const gameOver = useCallback(() => {
    const state = stateRef.current;
    if (!state.running) return;
    state.running = false;
    stopBackgroundMusic();
    setFinalScore(state.score);
    const newBest = state.score > highScoreRef.current;
    if (newBest) recordBestScore(state.score);
    setBestAtEnd(newBest);
    setScreen("over");
  }, [recordBestScore, stopBackgroundMusic]);

  const startGame = useCallback((selectedMode: Mode) => {
    const state = stateRef.current;
    Object.assign(state, initialState(), {
      running: true,
      mode: selectedMode,
      remaining: selectedMode === "timed" ? 60 : 0,
      width: canvasRef.current?.clientWidth || window.innerWidth,
      height: canvasRef.current?.clientHeight || window.innerHeight,
      lastSpawn: performance.now(),
    });
    setMode(selectedMode);
    setHud({ score: 0, lives: 3, remaining: 60, combo: 0, frozen: false });
    setScreen("playing");
    if (!muted) startBackgroundMusic();
  }, [muted, startBackgroundMusic]);

  const togglePause = useCallback(() => {
    const state = stateRef.current;
    if (screen === "playing") {
      state.running = false;
      stopBackgroundMusic();
      setScreen("paused");
    } else if (screen === "paused") {
      state.running = true;
      lastFrameRef.current = performance.now();
      if (!muted) startBackgroundMusic();
      setScreen("playing");
    }
  }, [muted, screen, startBackgroundMusic, stopBackgroundMusic]);

  const toggleMute = useCallback(() => {
    if (muted) {
      setMuted(false);
      if (stateRef.current.running) startBackgroundMusic();
    } else {
      setMuted(true);
      stopBackgroundMusic();
    }
  }, [muted, startBackgroundMusic, stopBackgroundMusic]);

  useEffect(() => stopBackgroundMusic, [stopBackgroundMusic]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const theme = THEMES.find((item) => item.id === selectedTheme) ?? THEMES[0];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stateRef.current.width = width;
      stateRef.current.height = height;
    };
    resize();
    window.addEventListener("resize", resize);

    const frame = (timestamp: number) => {
      const state = stateRef.current;
      const width = state.width || canvas.clientWidth;
      const height = state.height || canvas.clientHeight;
      const dt = Math.min((timestamp - (lastFrameRef.current || timestamp)) / 1000, 0.04);
      lastFrameRef.current = timestamp;
      state.frame = timestamp;
      ctx.save();
      const shakeProgress = Math.max(0, (state.shakeUntil - timestamp) / Math.max(1, state.shakeDuration));
      if (shakeProgress > 0) {
        const shake = state.shakeStrength * shakeProgress * shakeProgress;
        const horizontal = state.shakeDirection !== "vertical" ? (Math.random() - 0.5) * shake * 2 : 0;
        const vertical = state.shakeDirection !== "horizontal" ? (Math.random() - 0.5) * shake * 2 : 0;
        ctx.translate(horizontal, vertical);
      }
      const targetSkyProgress = Math.min(state.score / 900, 1);
      state.skyProgress += (targetSkyProgress - state.skyProgress) * Math.min(dt * 1.4, 1);
      const progress = state.skyProgress;
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, blendSkyColor(theme.day[0], theme.night[0], progress));
      sky.addColorStop(0.58, blendSkyColor(theme.day[1], theme.night[1], progress));
      sky.addColorStop(1, blendSkyColor(theme.day[2], theme.night[2], progress));
      ctx.fillStyle = sky;
      ctx.fillRect(-24, -24, width + 48, height + 48);

      if (progress > 0.36) {
        const night = Math.min((progress - 0.36) / 0.64, 1);
        for (let i = 0; i < 80; i++) {
          const x = ((i * 197 + 31) % width);
          const y = ((i * 113 + 17) % Math.max(1, height * 0.7));
          const twinkle = 0.35 + Math.abs(Math.sin(timestamp / 800 + i)) * 0.65;
          ctx.globalAlpha = night * twinkle;
          ctx.fillStyle = "#fff8d5";
          ctx.beginPath();
          ctx.arc(x, y, i % 8 === 0 ? 1.6 : 1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      const sunX = width * (0.78 - progress * 0.28);
      const sunY = height * (0.19 + progress * 0.35);
      const sunGradient = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 70);
      sunGradient.addColorStop(0, `rgba(255,249,199,${1 - progress * 0.8})`);
      sunGradient.addColorStop(1, "rgba(255,249,199,0)");
      ctx.fillStyle = sunGradient;
      ctx.beginPath(); ctx.arc(sunX, sunY, 70, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,244,183,${1 - progress * 0.72})`;
      ctx.beginPath(); ctx.arc(sunX, sunY, 24, 0, Math.PI * 2); ctx.fill();

      if (state.running) {
        const frozen = timestamp < state.freezeUntil;
        if (!frozen) {
          state.elapsed += dt;
          if (state.mode === "timed") {
            state.remaining = Math.max(0, state.remaining - dt);
            if (state.remaining <= 0) gameOver();
          }
          const baseSpawnEvery = Math.max(480, 980 - state.elapsed * 6 - Math.min(state.score, 1200) * 0.1);
          const spawnEvery = state.mode === "timed" ? Math.max(300, baseSpawnEvery * 0.62) : baseSpawnEvery;
          if (timestamp - state.lastSpawn >= spawnEvery) {
            const baseSpawnCount = 1 + Math.min(3, Math.floor(state.elapsed / 20));
            const spawnCount = state.mode === "timed" ? Math.min(7, Math.ceil(baseSpawnCount * 1.7)) : baseSpawnCount;
            for (let i = 0; i < spawnCount; i++) {
              state.balloons.push(newBalloon(width, height, state.elapsed, state.mode));
            }
            state.lastSpawn = timestamp;
          }
          state.balloons = state.balloons.filter((balloon) => {
            balloon.y -= balloon.speed * dt;
            balloon.x += balloon.drift * dt;
            if (isPowerBalloon(balloon.kind) && Math.random() < dt * 12) {
              const trailColors = powerTrailColors[balloon.kind];
              addSparkleParticle(state, balloon.x, balloon.y + balloon.radius * 0.8, trailColors[Math.floor(Math.random() * trailColors.length)]);
            }
            return balloon.y > -balloon.radius * 1.5;
          });
        }
        if (state.combo > 0 && timestamp - state.lastPop > 1150) state.combo = 0;
      }

      for (const balloon of state.balloons) drawBalloon(ctx, balloon, timestamp / 1000);
      state.beams = state.beams.filter((beam) => beam.life > 0);
      for (const beam of state.beams) {
        beam.life -= dt;
        const alpha = Math.max(0, beam.life / beam.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineCap = "round";
        ctx.strokeStyle = "#56f3ff";
        ctx.shadowColor = "#8ffaff";
        ctx.shadowBlur = 38;
        ctx.lineWidth = 46;
        ctx.beginPath();
        ctx.moveTo(beam.axis === "horizontal" ? 0 : beam.x, beam.axis === "horizontal" ? beam.y : 0);
        ctx.lineTo(beam.axis === "horizontal" ? width : beam.x, beam.axis === "horizontal" ? beam.y : height);
        ctx.stroke();
        ctx.strokeStyle = "#fff";
        ctx.shadowBlur = 16;
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.strokeStyle = "#efffff";
        ctx.shadowBlur = 8;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }
      state.shockwaves = state.shockwaves.filter((shockwave) => shockwave.life > 0);
      for (const shockwave of state.shockwaves) {
        shockwave.life -= dt;
        const progress = 1 - shockwave.life / shockwave.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, shockwave.life / shockwave.maxLife);
        ctx.strokeStyle = "#f4b4ff";
        ctx.shadowColor = "#e984ff";
        ctx.shadowBlur = 34;
        ctx.lineWidth = 18 * (1 - progress) + 2;
        ctx.beginPath();
        ctx.arc(shockwave.x, shockwave.y, shockwave.radius * progress, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "#fff";
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3 * (1 - progress) + 1;
        ctx.stroke();
        ctx.restore();
      }
      state.zaps = state.zaps.filter((zap) => zap.life > 0);
      for (const zap of state.zaps) {
        zap.life -= dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, zap.life / zap.maxLife);
        ctx.lineCap = "round";
        const dx = zap.targetX - zap.x;
        const dy = zap.targetY - zap.y;
        const segments = Math.max(4, Math.ceil(Math.hypot(dx, dy) / 20));
        ctx.beginPath();
        ctx.moveTo(zap.x, zap.y);
        for (let segment = 1; segment < segments; segment++) {
          const progress = segment / segments;
          const jitter = (Math.random() - 0.5) * 24;
          ctx.lineTo(zap.x + dx * progress - (dy / Math.max(1, Math.hypot(dx, dy))) * jitter, zap.y + dy * progress + (dx / Math.max(1, Math.hypot(dx, dy))) * jitter);
        }
        ctx.lineTo(zap.targetX, zap.targetY);
        ctx.strokeStyle = zap.color;
        ctx.shadowColor = zap.color;
        ctx.shadowBlur = 30;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = "#fff";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      state.particles = state.particles.filter((particle) => particle.life > 0);
      for (const particle of state.particles) {
        particle.life -= dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += (particle.gravity ?? 110) * dt;
        particle.rotation += particle.spin * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.fillStyle = particle.color;
        if (particle.sparkle) {
          const sparkleSize = particle.size * (0.55 + (particle.life / particle.maxLife) * 0.45);
          ctx.globalCompositeOperation = "lighter";
          ctx.shadowColor = particle.color;
          ctx.shadowBlur = particle.size * 2.8;
          ctx.strokeStyle = particle.color;
          ctx.lineWidth = Math.max(1, particle.size * 0.22);
          ctx.beginPath();
          ctx.moveTo(-sparkleSize, 0);
          ctx.lineTo(sparkleSize, 0);
          ctx.moveTo(0, -sparkleSize);
          ctx.lineTo(0, sparkleSize);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, particle.size * 0.24, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.68);
        }
        ctx.restore();
      }
      state.texts = state.texts.filter((text) => text.life > 0);
      for (const text of state.texts) {
        text.life -= dt;
        text.y -= 34 * dt;
        ctx.globalAlpha = Math.min(1, text.life * 1.5);
        ctx.textAlign = "center";
        ctx.font = text.text === "SCORE RESET!" ? "900 32px var(--font-display), sans-serif" : "900 22px var(--font-display), sans-serif";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(39,20,71,.55)";
        ctx.strokeText(text.text, text.x, text.y);
        ctx.fillStyle = text.color;
        ctx.shadowColor = text.color;
        ctx.shadowBlur = text.text === "SCORE RESET!" ? 24 : 0;
        ctx.fillText(text.text, text.x, text.y);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      if (state.flashUntil > timestamp) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.42, ((state.flashUntil - timestamp) / 180) * 0.42);
        ctx.fillStyle = state.flashColor;
        ctx.fillRect(-24, -24, width + 48, height + 48);
        ctx.restore();
      }
      ctx.restore();
      if (state.running && state.frame % 7 < 1) {
        setHud({ score: state.score, lives: state.lives, remaining: state.remaining, combo: state.combo, frozen: timestamp < state.freezeUntil });
      }
      animationRef.current = requestAnimationFrame(frame);
    };
    animationRef.current = requestAnimationFrame(frame);
    return () => {
      window.removeEventListener("resize", resize);
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    };
  }, [gameOver, selectedTheme]);

  const popAt = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const state = stateRef.current;
    if (!state.running) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let hit = -1;
    for (let i = state.balloons.length - 1; i >= 0; i--) {
      const balloon = state.balloons[i];
      const dx = x - balloon.x;
      const dy = y - balloon.y;
      if (Math.sqrt(dx * dx + dy * dy) <= balloon.radius + 12) {
        hit = i;
        break;
      }
    }
    if (hit < 0) return;
    const [balloon] = state.balloons.splice(hit, 1);
    const now = performance.now();
    const activatedPowerKinds: PowerKind[] = [];
    if (balloon.kind === "bomb") {
      state.pops += 1;
      if (state.mode === "timed") {
        state.score = 0;
        state.combo = 0;
        state.shakeUntil = now + 650;
        state.shakeStrength = 19;
        state.shakeDuration = 650;
        state.shakeDirection = "both";
        state.texts.push({ x: balloon.x, y: balloon.y, text: "SCORE RESET!", color: "#ff344d", life: 1.4 });
        addBurstParticles(state, balloon.x, balloon.y, ["#ff344d", "#ff8a4c", "#ffe36e"], 54, 1.45);
      } else {
        state.lives -= 1;
        state.texts.push({ x: balloon.x, y: balloon.y, text: "−1 LIFE", color: "#ff7188", life: 0.9 });
        addBurstParticles(state, balloon.x, balloon.y, ["#ff7083", "#ffb94e"], 22);
      }
      if (state.lives <= 0) gameOver();
    } else {
      const popQueue = [balloon];
      const specialKinds = new Set<BalloonKind>(["color-bomb", "striped", "mega"]);
      while (popQueue.length > 0) {
        const popped = popQueue.shift();
        if (!popped) continue;
        state.pops += 1;
        if (popped.kind === "gold") state.goldPops += 1;
        state.combo = now - state.lastPop < 1100 ? state.combo + 1 : 1;
        state.lastPop = now;
        const multiplier = Math.min(1 + Math.floor((state.combo - 1) / 3), 5);
        const points = popped.kind === "gold" ? 30 : popped.points * multiplier;
        state.score += points;
        state.texts.push({ x: popped.x, y: popped.y, text: `+${points}${multiplier > 1 ? ` ×${multiplier}` : ""}`, color: popped.color, life: 1 });
        if (popped.kind === "ice") state.freezeUntil = now + 2400;
        if (isPowerBalloon(popped.kind)) activatedPowerKinds.push(popped.kind);
        const particleColors = popped.kind === "color-bomb" ? rainbowColors : [popped.color];
        const burstCount = popped.kind === "mega" ? 112 : popped.kind === "color-bomb" ? 48 : popped.kind === "striped" ? 40 : 18;
        addBurstParticles(state, popped.x, popped.y, popped.kind === "mega" ? powerTrailColors.mega : particleColors, burstCount, popped.kind === "mega" ? 1.75 : 1);

        let targets: Balloon[] = [];
        if (popped.kind === "color-bomb") {
          state.shakeUntil = now + 390;
          state.shakeStrength = 13;
          state.shakeDuration = 390;
          state.shakeDirection = "both";
          const colorCounts = new Map<string, number>();
          for (const candidate of state.balloons) {
            if (candidate.kind !== "bomb" && !specialKinds.has(candidate.kind)) {
              colorCounts.set(candidate.color, (colorCounts.get(candidate.color) ?? 0) + 1);
            }
          }
          let mostCommonColor: string | null = null;
          let mostCommonCount = 0;
          colorCounts.forEach((count, candidateColor) => {
            if (count > mostCommonCount) {
              mostCommonColor = candidateColor;
              mostCommonCount = count;
            }
          });
          if (mostCommonColor) {
            targets = state.balloons.filter((candidate) => candidate.kind !== "bomb" && candidate.color === mostCommonColor);
            for (const target of targets) {
              state.zaps.push({ x: popped.x, y: popped.y, targetX: target.x, targetY: target.y, color: mostCommonColor, life: 0.32, maxLife: 0.32 });
            }
            state.texts.push({ x: popped.x, y: popped.y - 28, text: "COLOR ZAP!", color: "#fff1a8", life: 0.9 });
          }
        } else if (popped.kind === "striped") {
          const axis = Math.random() < 0.5 ? "horizontal" : "vertical";
          state.shakeUntil = now + 470;
          state.shakeStrength = 18;
          state.shakeDuration = 470;
          state.shakeDirection = axis;
          targets = state.balloons.filter((candidate) =>
            candidate.kind !== "bomb" && Math.abs(axis === "horizontal" ? candidate.y - popped.y : candidate.x - popped.x) <= 34
          );
          state.beams.push({ x: popped.x, y: popped.y, axis, life: 0.42, maxLife: 0.42 });
          for (let spark = 0; spark < 32; spark++) {
            const position = Math.random() * (axis === "horizontal" ? state.width : state.height);
            addSparkleParticle(
              state,
              axis === "horizontal" ? position : popped.x,
              axis === "horizontal" ? popped.y : position,
              powerTrailColors.striped[Math.floor(Math.random() * powerTrailColors.striped.length)]
            );
          }
          state.texts.push({ x: popped.x, y: popped.y - 28, text: "STRIPED BLAST!", color: "#b7fbff", life: 0.9 });
        } else if (popped.kind === "mega") {
          state.shakeUntil = now + 980;
          state.shakeStrength = 30;
          state.shakeDuration = 980;
          state.shakeDirection = "both";
          state.flashUntil = now + 180;
          state.flashColor = "#f4ddff";
          const radius = Math.max(150, Math.min(state.width, state.height) * 0.24);
          const radiusSquared = radius * radius;
          targets = state.balloons.filter((candidate) => {
            const dx = candidate.x - popped.x;
            const dy = candidate.y - popped.y;
            return candidate.kind !== "bomb" && dx * dx + dy * dy <= radiusSquared;
          });
          for (let ring = 0; ring < 3; ring++) {
            const ringRadius = radius * (0.65 + ring * 0.34);
            state.shockwaves.push({ x: popped.x, y: popped.y, radius: ringRadius, life: 0.72, maxLife: 0.72 });
          }
          state.texts.push({ x: popped.x, y: popped.y - 28, text: "MEGA BURST!", color: "#f6d2ff", life: 0.9 });
        }

        if (targets.length > 0) {
          const targetSet = new Set(targets);
          state.balloons = state.balloons.filter((candidate) => !targetSet.has(candidate));
          popQueue.push(...targets);
        }
      }
      recordBestScore(state.score);
    }
    if (state.combo >= 10) unlockBadge("combo-master");
    if (state.goldPops >= 5) unlockBadge("gold-hunter");
    if (state.pops >= 50) unlockBadge("pop-legend");
    if (!muted) {
      if (!audioRef.current) audioRef.current = makeAudio();
      const audio = audioRef.current;
      if (audio) {
        void audio.resume().then(() => {
          if (!isPowerBalloon(balloon.kind)) playPop(audio, balloon.kind);
          activatedPowerKinds.forEach((kind) => playPowerSound(audio, kind));
        }).catch((error: unknown) => {
          console.error("Unable to play balloon sound.", error);
        });
      }
    }
    setHud({ score: state.score, lives: state.lives, remaining: state.remaining, combo: state.combo, frozen: performance.now() < state.freezeUntil });
  }, [gameOver, muted, recordBestScore, unlockBadge]);

  const formattedTime = `${String(Math.floor(hud.remaining / 60)).padStart(2, "0")}:${String(Math.ceil(hud.remaining % 60)).padStart(2, "0")}`;
  const closeOverlay = screen === "playing";

  return (
    <main className="game-shell relative isolate w-full bg-[#100d25]">
      <canvas ref={canvasRef} className="canvas-layer" onPointerDown={popAt} aria-label="Balloon popping game area" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#100d25]/20 via-transparent to-[#100d25]/35" />

      {closeOverlay && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3 sm:p-5">
          <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-[#211b43]/55 px-3 py-2 backdrop-blur-md sm:px-4">
            <span className="text-[10px] font-black uppercase tracking-[.18em] text-white/55 sm:text-xs">Score</span>
            <span className="min-w-[2ch] text-xl font-black tabular-nums text-white sm:text-2xl">{hud.score}</span>
          </div>
          <div className={`rounded-2xl border px-4 py-2 text-lg font-black tabular-nums backdrop-blur-md sm:text-2xl ${mode === "timed" && hud.remaining <= 10 ? "animate-pulse border-rose-300/60 bg-rose-500/30 text-rose-50" : "border-white/15 bg-[#211b43]/55 text-white"}`}>
            {mode === "timed" ? formattedTime : <span aria-label="Endless mode">∞</span>}
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            {mode === "endless" && <div className="rounded-2xl border border-white/15 bg-[#211b43]/55 px-3 py-2 text-lg tracking-[.12em]">{Array.from({ length: 3 }, (_, i) => <span key={i} className={i < hud.lives ? "text-rose-300" : "text-white/20"}>♥</span>)}</div>}
            <button type="button" className="icon-button" onClick={toggleMute} aria-label={muted ? "Turn sound on" : "Mute sound"} title={muted ? "Sound on" : "Mute"}>
              {muted ? <SoundOffIcon /> : <SoundOnIcon />}
            </button>
            <button type="button" className="icon-button" onClick={togglePause} aria-label="Pause game"><PauseIcon /></button>
          </div>
        </div>
      )}

      {closeOverlay && hud.combo >= 3 && (
        <div className="pointer-events-none absolute left-1/2 top-[18%] z-10 -translate-x-1/2 text-center">
          <div className="rounded-full border border-amber-100/35 bg-amber-300/20 px-4 py-1 text-sm font-black tracking-[.18em] text-amber-50 backdrop-blur-sm">COMBO ×{Math.min(1 + Math.floor((hud.combo - 1) / 3), 5)}</div>
        </div>
      )}
      {closeOverlay && hud.frozen && <div className="pointer-events-none absolute inset-0 z-[5] border-[5px] border-cyan-100/30 shadow-[inset_0_0_90px_rgba(89,224,255,.22)]" />}
      {closeOverlay && <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1a1539]/35 px-4 py-2 text-xs font-bold tracking-wide text-white/65 backdrop-blur-sm sm:text-sm">Tap balloons to pop · Avoid the spiky bombs</div>}

      {screen === "start" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#100d25]/20 px-4 py-6">
          <section className="start-card glass-panel relative w-full max-w-[500px] rounded-[30px] px-5 py-6 text-center sm:px-10 sm:py-9">
            <div className="absolute -left-7 top-10 text-4xl opacity-80 bob" aria-hidden="true">🎈</div>
            <div className="absolute -right-5 top-20 text-3xl opacity-80 bob" style={{ animationDelay: ".7s" }} aria-hidden="true">⭐</div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-200/20 bg-amber-200/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.22em] text-amber-100/90 sm:text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_#6ee7b7]" /> A little burst of joy
            </div>
            <div className="mx-auto mb-2 flex h-[82px] items-center justify-center gap-1 text-[50px] drop-shadow-[0_12px_18px_rgba(8,5,24,.35)]" aria-hidden="true">
              <span className="bob">🎈</span><span className="bob text-[42px]" style={{ animationDelay: ".25s" }}>🎈</span><span className="bob text-[35px]" style={{ animationDelay: ".55s" }}>🎈</span>
            </div>
            <h1 className="title-gradient text-[2.4rem] font-black leading-[.98] tracking-[-.055em] sm:text-[3.55rem]">Nishat Pop<br className="sm:hidden" /> Fiesta</h1>
            <p className="mx-auto mt-3 max-w-[350px] text-sm font-semibold leading-relaxed text-white/65 sm:text-base">Pop your way through a sky full of color. Ready, set, fiesta!</p>

            <div className="mt-6 grid grid-cols-2 gap-3 text-left">
              <button type="button" className="mode-card rounded-2xl p-3.5 text-left sm:p-4" onClick={() => startGame("timed")}>
                <span className="mb-2 grid h-9 w-9 place-items-center rounded-xl bg-pink-400/15 text-xl text-pink-200">◷</span>
                <span className="block text-sm font-black text-white sm:text-base">60 second dash</span>
                <span className="mt-1 block text-xs font-semibold text-white/50">Bombs reset score. Beat your best.</span>
              </button>
              <button type="button" className="mode-card rounded-2xl p-3.5 text-left sm:p-4" onClick={() => startGame("endless")}>
                <span className="mb-2 grid h-9 w-9 place-items-center rounded-xl bg-violet-400/15 text-xl text-violet-200">♥</span>
                <span className="block text-sm font-black text-white sm:text-base">Endless fiesta</span>
                <span className="mt-1 block text-xs font-semibold text-white/50">3 lives. How long can you last?</span>
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl border border-white/10 bg-white/[.045] px-3 py-2.5 text-[11px] font-bold text-white/65 sm:gap-x-4 sm:text-xs">
              <span><b className="text-amber-200">★</b> +30 bonus</span>
              <span><b className="text-cyan-200">❄</b> time freeze</span>
              <span><b className="text-rose-300">✹</b> avoid bombs</span>
              <span><b className="text-pink-200">🌈</b> color zap</span>
              <span><b className="text-cyan-200">⚡</b> striped beam</span>
              <span><b className="text-violet-200">✹</b> mega burst</span>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-white/45"><TrophyIcon /> Personal best <span className="text-white/80">{highScore}</span></div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" className="mode-card rounded-2xl px-3 py-2.5 text-sm font-black text-white" onClick={() => setMenuPanel("badges")}>
                🏅 Badges <span className="ml-1 text-xs text-white/55">{unlockedBadges.length}/{BADGES.length}</span>
              </button>
              <button type="button" className="mode-card rounded-2xl px-3 py-2.5 text-sm font-black text-white" onClick={() => setMenuPanel("themes")}>
                🎨 Themes <span className="ml-1 text-xs text-white/55">{unlockedThemes.length}/{THEMES.length}</span>
              </button>
            </div>
          </section>
          <div className="absolute bottom-3 left-0 right-0 text-center text-[10px] font-bold tracking-[.18em] text-white/30">MADE FOR HAPPY THUMBS</div>
        </div>
      )}

      {screen === "start" && menuPanel && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#100d25]/55 px-4 py-5 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="menu-panel-title" className="glass-panel max-h-[90svh] w-full max-w-[460px] overflow-y-auto rounded-[28px] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-pink-200">Fiesta collection</p>
                <h2 id="menu-panel-title" className="mt-1 text-2xl font-black text-white">
                  {menuPanel === "badges" ? "Badges" : "Choose a theme"}
                </h2>
                {menuPanel === "themes" && <p className="mt-1 text-xs font-semibold text-white/50">Reach a personal best score to unlock themes.</p>}
              </div>
              <button type="button" className="icon-button shrink-0" aria-label="Close collection" onClick={() => setMenuPanel(null)}>×</button>
            </div>

            {menuPanel === "badges" ? (
              <div className="mt-5 grid gap-2.5">
                {BADGES.map((badge) => {
                  const unlocked = unlockedBadges.includes(badge.id);
                  return (
                    <div key={badge.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-3 ${unlocked ? "border-amber-200/30 bg-amber-200/[.09]" : "border-white/10 bg-white/[.035] opacity-65"}`}>
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/[.07] text-2xl">{unlocked ? badge.icon : "🔒"}</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-black text-white">{badge.name}</div>
                        <p className="text-xs leading-relaxed text-white/55">{badge.description}</p>
                      </div>
                      <span className={`text-[10px] font-black uppercase tracking-wider ${unlocked ? "text-amber-200" : "text-white/35"}`}>{unlocked ? "Earned" : "Locked"}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3">
                {THEMES.map((theme) => {
                  const unlocked = unlockedThemes.includes(theme.id);
                  const equipped = selectedTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => equipTheme(theme.id)}
                      className={`mode-card rounded-2xl p-3 text-left ${unlocked ? "" : "cursor-not-allowed opacity-55"} ${equipped ? "border-pink-200/70 bg-pink-200/[.12]" : ""}`}
                    >
                      <span className="text-2xl">{unlocked ? theme.icon : "🔒"}</span>
                      <span className="mt-1 block text-sm font-black text-white">{theme.name}</span>
                      <span className="mt-1 block min-h-8 text-[11px] leading-relaxed text-white/55">{theme.description}</span>
                      <span className={`mt-2 block text-[10px] font-black uppercase tracking-wider ${equipped ? "text-pink-200" : unlocked ? "text-emerald-200" : "text-white/40"}`}>
                        {equipped ? "Equipped" : unlocked ? "Tap to equip" : `Unlock at ${theme.unlockScore.toLocaleString()} pts`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {notification && (
        <div role="status" aria-live="polite" className="pointer-events-none absolute left-1/2 top-4 z-50 flex w-[min(90vw,360px)] -translate-x-1/2 items-center gap-3 rounded-2xl border border-amber-100/35 bg-[#251b49]/90 px-4 py-3 shadow-[0_14px_50px_rgba(9,5,28,.45)] backdrop-blur-xl">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-200/15 text-2xl">{notification.icon}</span>
          <span className="min-w-0 text-left">
            <span className="block text-[10px] font-black uppercase tracking-[.17em] text-amber-200">{notification.title}</span>
            <span className="mt-0.5 block truncate text-sm font-black text-white">{notification.message}</span>
          </span>
        </div>
      )}

      {screen === "paused" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#100d25]/35 px-4 backdrop-blur-[3px]">
          <section className="glass-panel w-full max-w-[360px] rounded-[28px] p-8 text-center">
            <div className="mb-2 text-4xl">⏸️</div>
            <h2 className="text-3xl font-black">Take a breather</h2>
            <p className="mt-2 text-sm font-semibold text-white/60">Your balloons will wait right here.</p>
            <button type="button" className="soft-glow mt-6 w-full rounded-2xl bg-gradient-to-r from-pink-400 to-violet-400 px-5 py-3.5 font-black text-[#24143d] transition hover:brightness-110" onClick={togglePause}>Back to fiesta <span className="ml-1">→</span></button>
            <button type="button" className="mt-3 rounded-xl px-5 py-2 text-sm font-bold text-white/55 hover:text-white" onClick={() => setScreen("start")}>Quit to home</button>
          </section>
        </div>
      )}

      {screen === "over" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#100d25]/40 px-4 backdrop-blur-[3px]">
          <section className="glass-panel relative w-full max-w-[390px] rounded-[28px] px-7 py-8 text-center">
            <div className="absolute left-7 top-5 text-2xl">✨</div><div className="absolute right-8 top-8 text-xl">🎉</div>
            <div className="mx-auto mb-3 grid h-[66px] w-[66px] place-items-center rounded-[22px] bg-gradient-to-br from-amber-200/25 to-pink-300/20 text-3xl">{bestAtEnd ? "🏆" : "🎈"}</div>
            <p className="text-xs font-black uppercase tracking-[.22em] text-pink-200">{bestAtEnd ? "New personal best!" : "Fiesta complete"}</p>
            <h2 className="mt-1 text-3xl font-black sm:text-4xl">What a pop!</h2>
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.055] px-5 py-4">
              <div className="text-[10px] font-black uppercase tracking-[.2em] text-white/45">Your score</div>
              <div className="mt-1 text-5xl font-black tabular-nums text-white">{finalScore}</div>
              <div className="mt-2 flex items-center justify-center gap-2 text-xs font-bold text-white/50"><TrophyIcon /> Personal best <span className="text-amber-100">{Math.max(highScore, finalScore)}</span></div>
            </div>
            <button type="button" className="soft-glow mt-5 w-full rounded-2xl bg-gradient-to-r from-pink-400 to-violet-400 px-5 py-3.5 font-black text-[#24143d] transition hover:brightness-110" onClick={() => startGame(mode)}>Play again <span className="ml-1">↻</span></button>
            <button type="button" className="mt-2 rounded-xl px-5 py-2 text-sm font-bold text-white/55 hover:text-white" onClick={() => setScreen("start")}>Choose another mode</button>
          </section>
        </div>
      )}
    </main>
  );
}

function SoundOnIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>;
}

function SoundOffIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="m16 9 5 6m0-6-5 6" /></svg>;
}

function PauseIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.3" /><rect x="14" y="5" width="4" height="14" rx="1.3" /></svg>;
}

function TrophyIcon() {
  return <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h8v4a4 4 0 0 1-8 0V3ZM10 11v4m-3 2h6m-6-2h6M6 5H3v2a3 3 0 0 0 3 3m8-5h3v2a3 3 0 0 1-3 3" /></svg>;
}

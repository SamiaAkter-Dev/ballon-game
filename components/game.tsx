"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Mode = "timed" | "endless";
type Screen = "start" | "playing" | "paused" | "over";
type BalloonKind = "round" | "oval" | "heart" | "star" | "gem" | "bear" | "cat" | "twist" | "gold" | "ice" | "bomb";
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
type Particle = { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; size: number; color: string; rotation: number; spin: number };
type FloatText = { x: number; y: number; text: string; color: string; life: number };
type GameState = {
  balloons: Balloon[];
  particles: Particle[];
  texts: FloatText[];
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
};

const colors = ["#ff5e9f", "#ffba55", "#7cdeae", "#61c9ff", "#ad85ff", "#ff7394", "#ffe36e"];
const balloonKinds: BalloonKind[] = ["round", "round", "oval", "heart", "star", "gem", "bear", "cat", "twist"];
const initialState = (): GameState => ({
  balloons: [], particles: [], texts: [], lastSpawn: 0, elapsed: 0, remaining: 60, score: 0,
  lives: 3, combo: 0, lastPop: 0, freezeUntil: 0, running: false, mode: "timed",
  frame: 0, width: 0, height: 0, skyProgress: 0,
});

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

  ctx.beginPath();
  balloonPath(ctx, kind);
  const gradient = ctx.createLinearGradient(-0.7, -1, 0.75, 0.9);
  gradient.addColorStop(0, "rgba(255,255,255,.77)");
  gradient.addColorStop(0.17, color);
  gradient.addColorStop(0.68, color);
  gradient.addColorStop(1, "rgba(33,14,66,.42)");
  ctx.fillStyle = gradient;
  ctx.shadowColor = color;
  ctx.shadowBlur = kind === "gold" ? 22 : 12;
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

  if (kind === "gold" || kind === "ice" || kind === "bomb" || kind === "bear" || kind === "cat") {
    ctx.fillStyle = kind === "ice" ? "#dff9ff" : kind === "bomb" ? "#fff0f2" : "rgba(70,31,66,.72)";
    ctx.font = "bold 0.64px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const icon = kind === "gold" ? "★" : kind === "ice" ? "❄" : kind === "bomb" ? "✦" : kind === "cat" ? "•" : "•";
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

function newBalloon(width: number, height: number, elapsed: number): Balloon {
  const roll = Math.random();
  let kind: BalloonKind;
  if (roll < 0.035) kind = "gold";
  else if (roll < 0.09) kind = "ice";
  else if (roll < 0.155) kind = "bomb";
  else kind = balloonKinds[Math.floor(Math.random() * balloonKinds.length)];
  const radius = 25 + Math.random() * 13;
  return {
    x: radius + Math.random() * Math.max(1, width - radius * 2),
    y: height + radius + Math.random() * 80,
    radius,
    speed: (90 + Math.random() * 45) * (1 + Math.min(elapsed / 55, 1.8)),
    drift: (Math.random() - 0.5) * 24,
    phase: Math.random() * Math.PI * 2,
    kind,
    color: kind === "gold" ? "#ffd45b" : kind === "ice" ? "#76e5ff" : kind === "bomb" ? "#6d516f" : colors[Math.floor(Math.random() * colors.length)],
    points: kind === "gold" ? 30 : kind === "ice" ? 15 : kind === "bomb" ? 0 : kind === "star" || kind === "gem" ? 15 : 10,
    wobble: 3 + Math.random() * 8,
  };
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
  const [screen, setScreen] = useState<Screen>("start");
  const [mode, setMode] = useState<Mode>("timed");
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState({ score: 0, lives: 3, remaining: 60, combo: 0, frozen: false });
  const [highScore, setHighScore] = useState(0);
  const [finalScore, setFinalScore] = useState(0);
  const [bestAtEnd, setBestAtEnd] = useState(false);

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
    setHighScore(Number.isFinite(stored) ? stored : 0);
  }, []);

  const gameOver = useCallback(() => {
    const state = stateRef.current;
    if (!state.running) return;
    state.running = false;
    stopBackgroundMusic();
    setFinalScore(state.score);
    const newBest = state.score > highScore;
    if (newBest) {
      setHighScore(state.score);
      window.localStorage.setItem("nishat-pop-fiesta-high-score", String(state.score));
    }
    setBestAtEnd(newBest);
    setScreen("over");
  }, [highScore, stopBackgroundMusic]);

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
      const targetSkyProgress = Math.min(state.score / 900, 1);
      state.skyProgress += (targetSkyProgress - state.skyProgress) * Math.min(dt * 1.4, 1);
      const progress = state.skyProgress;
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, `rgb(${Math.round(104 - progress * 77)}, ${Math.round(176 - progress * 138)}, ${Math.round(246 - progress * 124)})`);
      sky.addColorStop(0.58, `rgb(${Math.round(247 - progress * 174)}, ${Math.round(185 - progress * 118)}, ${Math.round(180 - progress * 39)})`);
      sky.addColorStop(1, `rgb(${Math.round(255 - progress * 188)}, ${Math.round(222 - progress * 159)}, ${Math.round(179 - progress * 48)})`);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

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
          const spawnEvery = Math.max(480, 980 - state.elapsed * 6 - Math.min(state.score, 1200) * 0.1);
          if (timestamp - state.lastSpawn >= spawnEvery) {
            const spawnCount = 1 + Math.min(3, Math.floor(state.elapsed / 20));
            for (let i = 0; i < spawnCount; i++) {
              state.balloons.push(newBalloon(width, height, state.elapsed));
            }
            state.lastSpawn = timestamp;
          }
          state.balloons = state.balloons.filter((balloon) => {
            balloon.y -= balloon.speed * dt;
            balloon.x += balloon.drift * dt;
            if (balloon.kind === "bomb" && balloon.y < -balloon.radius && state.mode === "endless") {
              state.lives -= 1;
              if (state.lives <= 0) gameOver();
              return false;
            }
            return balloon.y > -balloon.radius * 1.5;
          });
        }
        if (state.combo > 0 && timestamp - state.lastPop > 1150) state.combo = 0;
      }

      for (const balloon of state.balloons) drawBalloon(ctx, balloon, timestamp / 1000);
      state.particles = state.particles.filter((particle) => particle.life > 0);
      for (const particle of state.particles) {
        particle.life -= dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += 110 * dt;
        particle.rotation += particle.spin * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.fillStyle = particle.color;
        ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.68);
        ctx.restore();
      }
      state.texts = state.texts.filter((text) => text.life > 0);
      for (const text of state.texts) {
        text.life -= dt;
        text.y -= 34 * dt;
        ctx.globalAlpha = Math.min(1, text.life * 1.5);
        ctx.textAlign = "center";
        ctx.font = "900 22px var(--font-display), sans-serif";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(39,20,71,.55)";
        ctx.strokeText(text.text, text.x, text.y);
        ctx.fillStyle = text.color;
        ctx.fillText(text.text, text.x, text.y);
      }
      ctx.globalAlpha = 1;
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
  }, [gameOver]);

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
    if (balloon.kind === "bomb") {
      if (state.mode === "endless") state.lives -= 1;
      state.texts.push({ x: balloon.x, y: balloon.y, text: state.mode === "endless" ? "−1 LIFE" : "BOOM!", color: "#ff7188", life: 0.9 });
      if (state.lives <= 0) gameOver();
    } else {
      state.combo = now - state.lastPop < 1100 ? state.combo + 1 : 1;
      state.lastPop = now;
      const multiplier = Math.min(1 + Math.floor((state.combo - 1) / 3), 5);
      const points = balloon.kind === "gold" ? 30 : balloon.points * multiplier;
      state.score += points;
      state.texts.push({ x: balloon.x, y: balloon.y, text: `+${points}${multiplier > 1 ? ` ×${multiplier}` : ""}`, color: balloon.color, life: 1 });
      if (balloon.kind === "ice") state.freezeUntil = now + 2400;
    }
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 190;
      state.particles.push({
        x: balloon.x, y: balloon.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 35,
        life: 0.45 + Math.random() * 0.55, maxLife: 1, size: 3 + Math.random() * 6,
        color: balloon.kind === "bomb" ? "#ff7083" : balloon.color, rotation: Math.random() * 6, spin: (Math.random() - 0.5) * 9,
      });
    }
    if (!muted) {
      if (!audioRef.current) audioRef.current = makeAudio();
      void audioRef.current?.resume().then(() => playPop(audioRef.current, balloon.kind));
    }
    setHud({ score: state.score, lives: state.lives, remaining: state.remaining, combo: state.combo, frozen: performance.now() < state.freezeUntil });
  }, [gameOver, muted]);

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
                <span className="mt-1 block text-xs font-semibold text-white/50">Pop fast. Beat your best.</span>
              </button>
              <button type="button" className="mode-card rounded-2xl p-3.5 text-left sm:p-4" onClick={() => startGame("endless")}>
                <span className="mb-2 grid h-9 w-9 place-items-center rounded-xl bg-violet-400/15 text-xl text-violet-200">♥</span>
                <span className="block text-sm font-black text-white sm:text-base">Endless fiesta</span>
                <span className="mt-1 block text-xs font-semibold text-white/50">3 lives. How long can you last?</span>
              </button>
            </div>

            <div className="mt-5 flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[.045] px-3 py-2.5 text-[11px] font-bold text-white/65 sm:gap-4 sm:text-xs">
              <span><b className="text-amber-200">★</b> +30 bonus</span><span className="text-white/20">•</span>
              <span><b className="text-cyan-200">❄</b> time freeze</span><span className="text-white/20">•</span>
              <span><b className="text-rose-300">✹</b> avoid bombs</span>
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-white/45"><TrophyIcon /> Personal best <span className="text-white/80">{highScore}</span></div>
          </section>
          <div className="absolute bottom-3 left-0 right-0 text-center text-[10px] font-bold tracking-[.18em] text-white/30">MADE FOR HAPPY THUMBS</div>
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

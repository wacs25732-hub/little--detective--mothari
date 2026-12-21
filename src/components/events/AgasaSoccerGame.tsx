import { useCallback, useEffect, useRef, useState } from "react";
import { Language } from "../../lib/i18n";
import {
  playDeductionChord,
  playSoccerKick,
  playSuccessBell,
  playWrongTone,
} from "../../lib/conanSfx";
import { Heart, Play, RefreshCw, ShieldAlert, Sparkles, Trophy, Zap } from "lucide-react";

interface AgasaSoccerGameProps {
  language: Language;
  phoneMode?: boolean;
  onComplete: (xp: number, score: number, streak?: number) => void;
}

type GamePhase = "idle" | "playing" | "finished";

interface TargetEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  radius: number;
  kind: "suspect" | "gold" | "ally";
  labelAr: string;
  labelEn: string;
}

interface BallState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  powerRatio: number;
  trail: Array<{ x: number; y: number }>;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const ARENA_W = 640;
const ARENA_H = 380;
const SHOOTER_X = ARENA_W / 2;
const SHOOTER_Y = ARENA_H - 30;
const ROUND_SECONDS = 45;
const MAX_HEARTS = 3;

export default function AgasaSoccerGame({
  language,
  phoneMode = false,
  onComplete,
}: AgasaSoccerGameProps) {
  const isAr = language === "ar";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [phase, setPhase] = useState<GamePhase>("idle");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [hitsCount, setHitsCount] = useState(0);
  const [bankShots, setBankShots] = useState(0);
  const [powerDial, setPowerDial] = useState(0.75);
  const [aimAngle, setAimAngle] = useState(-Math.PI / 2);

  // Mutable simulation refs for smooth 60fps canvas loop
  const phaseRef = useRef<GamePhase>("idle");
  const aimAngleRef = useRef(-Math.PI / 2);
  const powerOscRef = useRef(0.75);
  const chargingRef = useRef(false);
  const chargeDirRef = useRef(1);
  const scoreRef = useRef(0);
  const heartsRef = useRef(MAX_HEARTS);
  const streakRef = useRef(0);
  const maxStreakRef = useRef(0);
  const hitsRef = useRef(0);
  const bankShotsRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const finishHandledRef = useRef(false);

  const targetsRef = useRef<TargetEntity[]>([]);
  const nextTargetIdRef = useRef(1);
  const ballRef = useRef<BallState>({
    active: false,
    x: SHOOTER_X,
    y: SHOOTER_Y,
    vx: 0,
    vy: 0,
    bounces: 0,
    powerRatio: 0.75,
    trail: [],
  });
  const particlesRef = useRef<Particle[]>([]);
  const calloutsRef = useRef<FloatingCallout[]>([]);

  const spawnTarget = useCallback((existingCount: number): TargetEntity => {
    const roll = Math.random();
    const kind: TargetEntity["kind"] =
      roll < 0.16 ? "gold" : roll < 0.34 && existingCount >= 2 ? "ally" : "suspect";

    const y = 58 + Math.random() * 145;
    const fromLeft = Math.random() < 0.5;
    const speedBase = kind === "gold" ? 2.8 : kind === "ally" ? 1.85 : 1.7 + Math.random() * 1.4;

    const suspectNames = [
      { ar: "المجرم الهارب", en: "Culprit" },
      { ar: "سارق الجواهر", en: "Thief" },
      { ar: "عضو مقنّع", en: "Agent" },
    ];
    const allyNames = [
      { ar: "الضابط تاكاغي", en: "Takagi" },
      { ar: "مدني بريء", en: "Civilian" },
    ];

    const label =
      kind === "gold"
        ? { ar: "حقيبة سرية", en: "Org Case" }
        : kind === "ally"
        ? allyNames[Math.floor(Math.random() * allyNames.length)]
        : suspectNames[Math.floor(Math.random() * suspectNames.length)];

    return {
      id: nextTargetIdRef.current++,
      x: fromLeft ? 46 : ARENA_W - 46,
      y,
      vx: fromLeft ? speedBase : -speedBase,
      radius: kind === "gold" ? 18 : 22,
      kind,
      labelAr: label.ar,
      labelEn: label.en,
    };
  }, []);

  const finishGame = useCallback(() => {
    if (finishHandledRef.current) return;
    finishHandledRef.current = true;
    phaseRef.current = "finished";
    setPhase("finished");
    playDeductionChord();

    const finalScore = scoreRef.current;
    const finalStreak = maxStreakRef.current;
    const xp = Math.max(20, Math.min(180, Math.round(finalScore / 14)));
    onComplete(xp, finalScore, finalStreak);
  }, [onComplete]);

  const spawnBurst = (x: number, y: number, color: string, count = 16) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.8 + Math.random() * 4.2;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        color,
        size: 2.5 + Math.random() * 3,
      });
    }
  };

  const kickBall = useCallback((forcedPower?: number) => {
    if (phaseRef.current !== "playing") return;
    if (ballRef.current.active) return;

    const power = Math.max(0.35, Math.min(1, forcedPower ?? powerOscRef.current));
    const speed = 9.2 + power * 7.8;
    const angle = aimAngleRef.current;

    ballRef.current = {
      active: true,
      x: SHOOTER_X,
      y: SHOOTER_Y - 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      bounces: 0,
      powerRatio: power,
      trail: [],
    };
    chargingRef.current = false;
    playSoccerKick(power);
  }, []);

  const startGame = () => {
    finishHandledRef.current = false;
    scoreRef.current = 0;
    heartsRef.current = MAX_HEARTS;
    streakRef.current = 0;
    maxStreakRef.current = 0;
    hitsRef.current = 0;
    bankShotsRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    aimAngleRef.current = -Math.PI / 2;
    powerOscRef.current = 0.78;
    chargingRef.current = false;

    ballRef.current = {
      active: false,
      x: SHOOTER_X,
      y: SHOOTER_Y,
      vx: 0,
      vy: 0,
      bounces: 0,
      powerRatio: 0.78,
      trail: [],
    };
    particlesRef.current = [];
    calloutsRef.current = [];

    const initial: TargetEntity[] = [];
    for (let i = 0; i < 4; i++) {
      const t = spawnTarget(initial.length);
      t.x = 90 + i * 145;
      initial.push(t);
    }
    targetsRef.current = initial;

    setScore(0);
    setHearts(MAX_HEARTS);
    setStreak(0);
    setMaxStreak(0);
    setHitsCount(0);
    setBankShots(0);
    setTimeLeft(ROUND_SECONDS);
    setPowerDial(0.78);
    setAimAngle(-Math.PI / 2);

    phaseRef.current = "playing";
    setPhase("playing");
  };

  // Countdown timer while playing
  useEffect(() => {
    if (phase !== "playing") return;
    const interval = window.setInterval(() => {
      timeLeftRef.current = Math.max(0, timeLeftRef.current - 1);
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) {
        finishGame();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase, finishGame]);

  // Keyboard support (Left/Right arrows aim, Space fires)
  useEffect(() => {
    if (phase !== "playing") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft") {
        e.preventDefault();
        aimAngleRef.current = Math.max(-Math.PI + 0.28, aimAngleRef.current - 0.08);
        setAimAngle(aimAngleRef.current);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        aimAngleRef.current = Math.min(-0.28, aimAngleRef.current + 0.08);
        setAimAngle(aimAngleRef.current);
      } else if (e.code === "Space") {
        e.preventDefault();
        kickBall();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, kickBall]);

  // Main 60fps requestAnimationFrame loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

    const renderFrame = () => {
      // High-DPI scaling
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== ARENA_W * dpr || canvas.height !== ARENA_H * dpr) {
        canvas.width = ARENA_W * dpr;
        canvas.height = ARENA_H * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);

      // Update game physics when playing
      if (phaseRef.current === "playing") {
        // Oscillate power shoe gauge while charging or idle gentle sweep
        if (chargingRef.current) {
          powerOscRef.current += chargeDirRef.current * 0.025;
          if (powerOscRef.current >= 1) {
            powerOscRef.current = 1;
            chargeDirRef.current = -1;
          } else if (powerOscRef.current <= 0.35) {
            powerOscRef.current = 0.35;
            chargeDirRef.current = 1;
          }
          setPowerDial(Number(powerOscRef.current.toFixed(2)));
        }

        // Move targets
        while (targetsRef.current.length < 4) {
          targetsRef.current.push(spawnTarget(targetsRef.current.length));
        }

        for (const tgt of targetsRef.current) {
          tgt.x += tgt.vx;
          if (tgt.x < tgt.radius + 14) {
            tgt.x = tgt.radius + 14;
            tgt.vx = Math.abs(tgt.vx);
          } else if (tgt.x > ARENA_W - tgt.radius - 14) {
            tgt.x = ARENA_W - tgt.radius - 14;
            tgt.vx = -Math.abs(tgt.vx);
          }
        }

        // Update active soccer ball
        const ball = ballRef.current;
        if (ball.active) {
          ball.trail.push({ x: ball.x, y: ball.y });
          if (ball.trail.length > 14) ball.trail.shift();

          ball.x += ball.vx;
          ball.y += ball.vy;

          // Side wall ricochet (bank shot!)
          if (ball.x <= 14) {
            ball.x = 14;
            ball.vx = Math.abs(ball.vx);
            ball.bounces += 1;
            spawnBurst(ball.x, ball.y, "#38bdf8", 8);
          } else if (ball.x >= ARENA_W - 14) {
            ball.x = ARENA_W - 14;
            ball.vx = -Math.abs(ball.vx);
            ball.bounces += 1;
            spawnBurst(ball.x, ball.y, "#38bdf8", 8);
          }

          // Top wall bounce once
          if (ball.y <= 14) {
            ball.y = 14;
            ball.vy = Math.abs(ball.vy);
            ball.bounces += 1;
            spawnBurst(ball.x, ball.y, "#f59e0b", 8);
          }

          // Collision detection with targets
          let hitIndex = -1;
          for (let i = 0; i < targetsRef.current.length; i++) {
            const tgt = targetsRef.current[i];
            const dx = ball.x - tgt.x;
            const dy = ball.y - tgt.y;
            if (dx * dx + dy * dy <= (tgt.radius + 13) * (tgt.radius + 13)) {
              hitIndex = i;
              break;
            }
          }

          if (hitIndex !== -1) {
            const hit = targetsRef.current[hitIndex];
            targetsRef.current.splice(hitIndex, 1);
            ball.active = false;

            if (hit.kind === "ally") {
              playWrongTone();
              heartsRef.current = Math.max(0, heartsRef.current - 1);
              streakRef.current = 0;
              setHearts(heartsRef.current);
              setStreak(0);
              spawnBurst(hit.x, hit.y, "#ef4444", 18);
              calloutsRef.current.push({
                x: hit.x,
                y: hit.y - 10,
                text: isAr ? "انتبه! بريء -1 ♥" : "ALLY! -1 ♥",
                color: "#fca5a5",
                life: 1,
              });
              if (heartsRef.current <= 0) {
                finishGame();
              }
            } else {
              playSuccessBell();
              streakRef.current += 1;
              if (streakRef.current > maxStreakRef.current) {
                maxStreakRef.current = streakRef.current;
                setMaxStreak(maxStreakRef.current);
              }
              setStreak(streakRef.current);
              hitsRef.current += 1;
              setHitsCount(hitsRef.current);

              const bankBonus = ball.bounces > 0 ? 2 : 1;
              if (ball.bounces > 0) {
                bankShotsRef.current += 1;
                setBankShots(bankShotsRef.current);
              }
              const basePts = hit.kind === "gold" ? 180 : 100;
              const streakBonus = Math.min(120, (streakRef.current - 1) * 20);
              const pts = (basePts + streakBonus) * bankBonus;
              scoreRef.current += pts;
              setScore(scoreRef.current);

              if (hit.kind === "gold") {
                timeLeftRef.current = Math.min(60, timeLeftRef.current + 3);
                setTimeLeft(timeLeftRef.current);
              }

              spawnBurst(hit.x, hit.y, hit.kind === "gold" ? "#fbbf24" : "#22c55e", 22);
              calloutsRef.current.push({
                x: hit.x,
                y: hit.y - 12,
                text:
                  ball.bounces > 0
                    ? `${isAr ? "ارتداد مزدوج!" : "BANK x2!"} +${pts}`
                    : hit.kind === "gold"
                    ? `+${pts} · +3s`
                    : `+${pts}`,
                color: hit.kind === "gold" ? "#fde047" : "#86efac",
                life: 1,
              });
            }
          } else if (ball.y > ARENA_H + 20 || ball.bounces > 4) {
            ball.active = false;
            streakRef.current = 0;
            setStreak(0);
          }
        }
      }

      // Draw Arena Background (Tokyo Night Alley / Rooftop Grid)
      const bgGrad = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      bgGrad.addColorStop(0, "#070b14");
      bgGrad.addColorStop(1, "#0e172a");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle tactical grid lines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.07)";
      ctx.lineWidth = 1;
      for (let gx = 40; gx < ARENA_W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ARENA_H);
        ctx.stroke();
      }
      for (let gy = 40; gy < ARENA_H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(ARENA_W, gy);
        ctx.stroke();
      }

      // Side wall ricochet rails
      ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
      ctx.fillRect(0, 0, 6, ARENA_H);
      ctx.fillRect(ARENA_W - 6, 0, 6, ARENA_H);
      ctx.fillStyle = "rgba(245, 158, 11, 0.16)";
      ctx.fillRect(0, 0, ARENA_W, 5);

      // Draw Aim Trajectory Line when ball isn't in flight
      if (phaseRef.current === "playing" && !ballRef.current.active) {
        const angle = aimAngleRef.current;
        let ax = SHOOTER_X;
        let ay = SHOOTER_Y - 8;
        let dvx = Math.cos(angle) * 14;
        let dvy = Math.sin(angle) * 14;

        ctx.save();
        ctx.strokeStyle = powerOscRef.current >= 0.85 ? "rgba(251, 191, 36, 0.72)" : "rgba(248, 113, 113, 0.68)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        for (let step = 0; step < 26; step++) {
          ax += dvx;
          ay += dvy;
          if (ax <= 14 || ax >= ARENA_W - 14) {
            dvx = -dvx;
            ax = Math.max(14, Math.min(ARENA_W - 14, ax));
          }
          if (ay <= 14) {
            dvy = -dvy;
            ay = 14;
          }
          ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw Targets
      for (const tgt of targetsRef.current) {
        ctx.save();
        ctx.translate(tgt.x, tgt.y);

        // Outer halo
        ctx.beginPath();
        ctx.arc(0, 0, tgt.radius + 5, 0, Math.PI * 2);
        ctx.fillStyle =
          tgt.kind === "gold"
            ? "rgba(251, 191, 36, 0.16)"
            : tgt.kind === "ally"
            ? "rgba(56, 189, 248, 0.15)"
            : "rgba(239, 68, 68, 0.18)";
        ctx.fill();

        // Main badge body
        ctx.beginPath();
        ctx.arc(0, 0, tgt.radius, 0, Math.PI * 2);
        ctx.fillStyle =
          tgt.kind === "gold" ? "#78350f" : tgt.kind === "ally" ? "#0c4a6e" : "#18181b";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle =
          tgt.kind === "gold" ? "#fbbf24" : tgt.kind === "ally" ? "#38bdf8" : "#ef4444";
        ctx.stroke();

        // Silhouette / Icon inside target
        ctx.fillStyle = "#f8fafc";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const glyph = tgt.kind === "gold" ? "★" : tgt.kind === "ally" ? "✚" : "!";
        ctx.fillText(glyph, 0, 1);

        // Name under target
        ctx.font = "bold 10px sans-serif";
        ctx.fillStyle =
          tgt.kind === "gold" ? "#fde047" : tgt.kind === "ally" ? "#bae6fd" : "#fecaca";
        ctx.fillText(isAr ? tgt.labelAr : tgt.labelEn, 0, tgt.radius + 12);

        ctx.restore();
      }

      // Draw Ball Trail & Inflated Soccer Ball
      const ball = ballRef.current;
      if (ball.active) {
        for (let i = 0; i < ball.trail.length; i++) {
          const pt = ball.trail[i];
          const alpha = ((i + 1) / ball.trail.length) * 0.45;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 6 + (i / ball.trail.length) * 5, 0, Math.PI * 2);
          ctx.fillStyle =
            ball.powerRatio >= 0.85
              ? `rgba(251, 191, 36, ${alpha})`
              : `rgba(239, 68, 68, ${alpha})`;
          ctx.fill();
        }
        drawSoccerBall(ctx, ball.x, ball.y, 13, ball.powerRatio >= 0.85);
      } else {
        // Ready ball at Conan's Power-Kick Shoes position
        drawSoccerBall(ctx, SHOOTER_X, SHOOTER_Y - 8, 14, powerOscRef.current >= 0.85);
      }

      // Draw Power-Kick Shoe Pad at bottom center
      ctx.save();
      ctx.fillStyle = "rgba(220, 38, 38, 0.25)";
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(SHOOTER_X - 44, SHOOTER_Y + 6, 88, 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(isAr ? "حذاء تعزيز القوة" : "POWER-KICK SHOES", SHOOTER_X, SHOOTER_Y + 17);
      ctx.restore();

      // Update & Draw Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.035;
        if (p.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Update & Draw Floating Callouts
      for (let i = calloutsRef.current.length - 1; i >= 0; i--) {
        const c = calloutsRef.current[i];
        c.y -= 0.75;
        c.life -= 0.024;
        if (c.life <= 0) {
          calloutsRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, c.life);
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAr, spawnTarget, finishGame]);

  const updateAimFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = ARENA_W / rect.width;
    const scaleY = ARENA_H / rect.height;
    const px = (clientX - rect.left) * scaleX;
    const py = (clientY - rect.top) * scaleY;
    const rawAngle = Math.atan2(py - (SHOOTER_Y - 8), px - SHOOTER_X);
    const clamped = Math.max(-Math.PI + 0.25, Math.min(-0.25, rawAngle));
    aimAngleRef.current = clamped;
    setAimAngle(clamped);
  };

  if (phase === "idle") {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#07090E] border border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-red-600/20 border border-red-500/40 text-red-300 flex items-center justify-center shrink-0">
              <Zap className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-white">
                {isAr
                  ? "حزام الكرة الخارقة وحذاء تعزيز القوة"
                  : "Agasa's Elastic Soccer Belt & Power-Kick Shoes"}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {isAr
                  ? "اضغط مع الاستمرار أو حرّك المؤشر للتصويب نحو المجرمين الهاربين، واشحن حذاء القوة لركل كرة أغاسا وإيقافهم قبل هروبهم. ارتداد الكرة من الجدران يضاعف النقاط!"
                  : "Aim across the rooftop alley, charge the Power-Kick dial, and launch Agasa's inflatable soccer ball to stop fleeing culprits. Wall ricochets grant x2 Bank Shot bonuses — avoid hitting allies!"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <div className="font-bold text-red-300">
                {isAr ? "المجرمون (+100)" : "Culprits (+100)"}
              </div>
              <p className="text-slate-400 mt-1">
                {isAr ? "أوقفهم بركلة مباشرة أو مرتدة من الجدار" : "Stop them directly or via wall bounce"}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <div className="font-bold text-amber-300">
                {isAr ? "الحقيبة السرية (+180)" : "Org Case (+180)"}
              </div>
              <p className="text-slate-400 mt-1">
                {isAr ? "تمنحك +3 ثوانٍ إضافية للمهمة" : "Grants +3 extra seconds on the clock"}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <div className="font-bold text-sky-300">
                {isAr ? "احذر الحلفاء (-1 ♥)" : "Protect Allies (-1 ♥)"}
              </div>
              <p className="text-slate-400 mt-1">
                {isAr ? "لا تصب ضباط الشرطة أو المدنيين" : "Never hit Takagi or bystanders"}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-sfx="deduction"
            onClick={startGame}
            className="w-full min-h-[46px] px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-red-600/25"
          >
            <Play className="w-4 h-4" />
            <span>{isAr ? "ابدأ اختبار حذاء القوة والكرة" : "Start Power-Kick Challenge"}</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === "finished") {
    return (
      <div className="rounded-2xl bg-[#07090E] border border-white/10 p-6 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center mx-auto">
          <Trophy className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">
            {hearts <= 0
              ? isAr
                ? "توقفت المهمة!"
                : "Mission Interrupted!"
              : isAr
              ? "اكتملت مطاردة الكرة بنجاح!"
              : "Soccer Belt Pursuit Complete!"}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {isAr
              ? "أداء رائع باستخدام حزام الكرات وحذاء تعزيز القوة."
              : "Great precision with Agasa's inflatable soccer belt."}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-amber-300 text-lg font-extrabold">{score}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "النقاط" : "Score"}</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-emerald-300 text-lg font-extrabold">{hitsCount}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "إصابات" : "Hits"}</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-sky-300 text-lg font-extrabold">{bankShots}</div>
            <div className="text-slate-400 mt-0.5">{isAr ? "ارتداد x2" : "Bank x2"}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={startGame}
          className="w-full min-h-[46px] px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isAr ? "العب مجدداً" : "Play Again"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#07090E] border border-white/10 px-3.5 py-2.5 text-xs font-mono tabular-nums">
        <div className="flex items-center gap-3">
          <span className="text-amber-300 font-extrabold">
            {isAr ? "النقاط:" : "SCORE:"} {score}
          </span>
          <span className="text-emerald-300 font-bold">
            {isAr ? "سلسلة:" : "STREAK:"} x{Math.max(1, streak)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1" aria-label={isAr ? "الطاقة" : "Hearts"}>
            {Array.from({ length: MAX_HEARTS }).map((_, idx) => (
              <Heart
                key={idx}
                className={`w-4 h-4 ${
                  idx < hearts ? "text-red-500 fill-red-500" : "text-slate-700"
                }`}
              />
            ))}
          </div>
          <span
            className={`px-2 py-0.5 rounded font-bold ${
              timeLeft <= 10 ? "bg-red-600/25 text-red-300" : "bg-white/5 text-slate-200"
            }`}
          >
            {timeLeft}s
          </span>
        </div>
      </div>

      {/* Interactive Arena Canvas */}
      <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#050811] select-none touch-none">
        <canvas
          ref={canvasRef}
          onPointerMove={(e) => updateAimFromPointer(e.clientX, e.clientY)}
          onPointerDown={(e) => {
            updateAimFromPointer(e.clientX, e.clientY);
            chargingRef.current = true;
          }}
          onPointerUp={() => kickBall()}
          className="block w-full h-auto cursor-crosshair"
        />
      </div>

      {/* Power Dial & Accessible Controls */}
      <div className="rounded-xl bg-[#07090E] border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-[180px] flex-1">
          <span className="text-[11px] font-bold text-slate-300 whitespace-nowrap">
            {isAr ? "شحن الحذاء" : "Kick Power"}
          </span>
          <input
            type="range"
            min={35}
            max={100}
            value={Math.round(powerDial * 100)}
            onChange={(e) => {
              const val = Number(e.target.value) / 100;
              powerOscRef.current = val;
              setPowerDial(val);
            }}
            aria-label={isAr ? "قوة الركلة" : "Kick Power"}
            className="flex-1 accent-red-500 cursor-pointer"
          />
          <span className="text-xs font-mono font-bold text-amber-300 w-10 text-end tabular-nums">
            {Math.round(powerDial * 100)}%
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {phoneMode && (
            <>
              <button
                type="button"
                onClick={() => {
                  aimAngleRef.current = Math.max(-Math.PI + 0.25, aimAngleRef.current - 0.14);
                  setAimAngle(aimAngleRef.current);
                }}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold cursor-pointer"
              >
                ◀
              </button>
              <button
                type="button"
                onClick={() => {
                  aimAngleRef.current = Math.min(-0.25, aimAngleRef.current + 0.14);
                  setAimAngle(aimAngleRef.current);
                }}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold cursor-pointer"
              >
                ▶
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => kickBall()}
            className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isAr ? "اركل الكرة!" : "Kick Ball!"}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400">
        <ShieldAlert className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span>
          {isAr
            ? `الزاوية الحالية: ${Math.round((-aimAngle * 180) / Math.PI)}° · اضغط على الساحة أو المسافة للركل`
            : `Angle: ${Math.round((-aimAngle * 180) / Math.PI)}° · Tap arena or Spacebar to shoot`}
        </span>
      </div>
    </div>
  );
}

function drawSoccerBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  charged: boolean
) {
  ctx.save();
  ctx.translate(x, y);

  if (charged) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(251, 191, 36, 0.25)";
    ctx.fill();
  }

  // White ball sphere
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#f8fafc";
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = charged ? "#f59e0b" : "#334155";
  ctx.stroke();

  // Classic pentagon patches
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

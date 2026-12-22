// Pure JavaScript Canvas 2D Engine for the Detective Conan Noir Background

const TAB_RGB_PALETTES = {
  all: {
    primary: [220, 38, 38],
    secondary: [185, 28, 28],
    ambient: [153, 27, 27],
    pulse: [239, 68, 68],
  },
  episodes: {
    primary: [239, 68, 68],
    secondary: [30, 58, 138],
    ambient: [127, 29, 29],
    pulse: [239, 68, 68],
  },
  movies: {
    primary: [220, 38, 38],
    secondary: [153, 27, 27],
    ambient: [127, 29, 29],
    pulse: [248, 113, 113],
  },
  specials: {
    primary: [220, 38, 38],
    secondary: [56, 189, 248],
    ambient: [30, 58, 138],
    pulse: [239, 68, 68],
  },
  characters: {
    primary: [220, 38, 38],
    secondary: [37, 99, 235],
    ambient: [153, 27, 27],
    pulse: [239, 68, 68],
  },
  news: {
    primary: [220, 38, 38],
    secondary: [245, 158, 11],
    ambient: [153, 27, 27],
    pulse: [239, 68, 68],
  },
  stats: {
    primary: [220, 38, 38],
    secondary: [16, 185, 129],
    ambient: [153, 27, 27],
    pulse: [239, 68, 68],
  },
};

const TOOL_SPECS = [
  { kind: "magnifier", xPct: 0.08, yPct: 0.14, size: 54, baseRot: -0.24, depth: 1.15, opacity: 0.24, phase: 0.0, speed: 0.52 },
  { kind: "bowtie", xPct: 0.87, yPct: 0.17, size: 56, baseRot: 0.21, depth: 1.0, opacity: 0.26, phase: 1.4, speed: 0.48 },
  { kind: "glasses", xPct: 0.90, yPct: 0.39, size: 60, baseRot: -0.15, depth: 1.25, opacity: 0.22, phase: 2.8, speed: 0.44 },
  { kind: "fingerprint", xPct: 0.06, yPct: 0.43, size: 52, baseRot: 0.14, depth: 0.85, opacity: 0.24, phase: 4.1, speed: 0.5 },
  { kind: "badge", xPct: 0.11, yPct: 0.68, size: 50, baseRot: -0.19, depth: 1.1, opacity: 0.23, phase: 2.1, speed: 0.46 },
  { kind: "key", xPct: 0.85, yPct: 0.65, size: 48, baseRot: 0.36, depth: 1.2, opacity: 0.24, phase: 5.0, speed: 0.47 },
  { kind: "dossier", xPct: 0.76, yPct: 0.84, size: 52, baseRot: -0.14, depth: 0.9, opacity: 0.21, phase: 3.3, speed: 0.42 },
  { kind: "watch", xPct: 0.20, yPct: 0.86, size: 48, baseRot: 0.18, depth: 1.05, opacity: 0.21, phase: 0.8, speed: 0.45 },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(curr, target, t) {
  curr[0] = lerp(curr[0], target[0], t);
  curr[1] = lerp(curr[1], target[1], t);
  curr[2] = lerp(curr[2], target[2], t);
}

function rgba(rgb, alpha) {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawToolGlyph(ctx, kind, size, accentRgb) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  ctx.translate(-32, -32);

  const ink = "rgba(226, 232, 240, 0.92)";
  const accent = rgba(accentRgb, 0.95);
  const accentSoft = rgba(accentRgb, 0.22);

  switch (kind) {
    case "magnifier": {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(27, 27, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(27, 27, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(21, 22);
      ctx.quadraticCurveTo(24, 18.5, 29, 19);
      ctx.stroke();

      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(39, 39);
      ctx.lineTo(53, 53);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(41, 41);
      ctx.lineTo(51, 51);
      ctx.stroke();
      break;
    }
    case "bowtie": {
      ctx.fillStyle = accentSoft;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(10, 21);
      ctx.lineTo(28, 32);
      ctx.lineTo(10, 43);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(54, 21);
      ctx.lineTo(36, 32);
      ctx.lineTo(54, 43);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      drawRoundedRect(ctx, 27.5, 26, 9, 12, 3);
      ctx.fillStyle = rgba(accentRgb, 0.35);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(16, 32);
      ctx.lineTo(22, 32);
      ctx.moveTo(42, 32);
      ctx.lineTo(48, 32);
      ctx.stroke();
      break;
    }
    case "glasses": {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, 7, 23, 21, 15, 4.5);
      ctx.stroke();
      drawRoundedRect(ctx, 36, 23, 21, 15, 4.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(28, 29);
      ctx.lineTo(36, 29);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(17.5, 30.5, 4.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(17.5, 24);
      ctx.lineTo(17.5, 37);
      ctx.moveTo(11, 30.5);
      ctx.lineTo(24, 30.5);
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(46.5, 30.5, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "fingerprint": {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      const rings = [19, 13.5, 8, 3.2];
      rings.forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(32, 32, r, Math.PI * (0.95 + idx * 0.08), Math.PI * (2.18 - idx * 0.06));
        ctx.stroke();
      });
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(32, 32, 2.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "badge": {
      ctx.fillStyle = rgba(accentRgb, 0.14);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(32, 10);
      ctx.lineTo(50, 17.5);
      ctx.lineTo(50, 32.3);
      ctx.quadraticCurveTo(50, 47, 32, 56);
      ctx.quadraticCurveTo(14, 47, 14, 32.3);
      ctx.lineTo(14, 17.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const outerA = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const innerA = outerA + Math.PI / 5;
        const ox = 32 + Math.cos(outerA) * 10;
        const oy = 31 + Math.sin(outerA) * 10;
        const ix = 32 + Math.cos(innerA) * 4.4;
        const iy = 31 + Math.sin(innerA) * 4.4;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case "key": {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(21, 32, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(21, 32, 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(31, 32);
      ctx.lineTo(54, 32);
      ctx.moveTo(45, 32);
      ctx.lineTo(45, 39);
      ctx.moveTo(52, 32);
      ctx.lineTo(52, 37);
      ctx.stroke();
      break;
    }
    case "dossier": {
      ctx.fillStyle = rgba(accentRgb, 0.12);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(12, 18);
      ctx.lineTo(26, 18);
      ctx.lineTo(30, 23);
      ctx.lineTo(52, 23);
      ctx.lineTo(52, 49);
      ctx.lineTo(12, 49);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(20, 33);
      ctx.lineTo(38, 33);
      ctx.moveTo(20, 40);
      ctx.lineTo(32, 40);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(44, 37, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "watch":
    default: {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, 24, 8, 16, 9, 2);
      ctx.stroke();
      drawRoundedRect(ctx, 24, 47, 16, 9, 2);
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(32, 32, 15, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath();
      ctx.arc(32, 32, 10.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(32, 25);
      ctx.lineTo(32, 32);
      ctx.lineTo(37, 35);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export function createDetectiveBackgroundEngine(canvas, initialOptions = {}) {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) {
    return {
      updateOptions() {},
      destroy() {},
    };
  }

  let options = {
    activeTab: initialOptions.activeTab || "all",
    phoneMode: Boolean(initialOptions.phoneMode),
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;

  const initialPalette = TAB_RGB_PALETTES[options.activeTab] || TAB_RGB_PALETTES.all;
  const activeColors = {
    primary: [...initialPalette.primary],
    secondary: [...initialPalette.secondary],
    ambient: [...initialPalette.ambient],
    pulse: [...initialPalette.pulse],
  };

  let width = window.innerWidth || 1440;
  let height = window.innerHeight || 900;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.25);

  let targetX = width * 0.5;
  let targetY = height * 0.34;
  let currentX = targetX;
  let currentY = targetY;
  let scrollTarget = window.scrollY || 0;
  let scrollCurrent = scrollTarget;

  // Forensic clue constellation nodes
  const nodes = [];
  const ripples = [];
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let destroyed = false;

  function seedNodes() {
    nodes.length = 0;
    const compact = options.phoneMode || isCoarsePointer || width < 768;
    const count = compact ? 15 : 28;
    for (let i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (compact ? 10 : 16),
        vy: (Math.random() - 0.5) * (compact ? 10 : 16),
        r: 1.1 + Math.random() * 1.4,
        alpha: 0.14 + Math.random() * 0.24,
        isRed: i % 3 !== 0,
      });
    }
  }

  function resize() {
    width = window.innerWidth || 1440;
    height = window.innerHeight || 900;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (nodes.length === 0) {
      seedNodes();
    }
  }

  function drawFrame(dt) {
    elapsed += dt;

    const targetPalette = TAB_RGB_PALETTES[options.activeTab] || TAB_RGB_PALETTES.all;
    const colorEase = Math.min(1, dt * 4.5);
    lerpRgb(activeColors.primary, targetPalette.primary, colorEase);
    lerpRgb(activeColors.secondary, targetPalette.secondary, colorEase);
    lerpRgb(activeColors.ambient, targetPalette.ambient, colorEase);
    lerpRgb(activeColors.pulse, targetPalette.pulse, colorEase);

    const compact = options.phoneMode || isCoarsePointer || width < 768;

    // Gentle ambient drift on mobile/coarse pointer, responsive pointer follow on desktop
    if (compact) {
      targetX = width * (0.5 + Math.sin(elapsed * 0.28) * 0.24);
      targetY = height * (0.34 + Math.cos(elapsed * 0.21) * 0.16);
    }

    const ease = Math.min(1, dt * 7.2);
    currentX += (targetX - currentX) * ease;
    currentY += (targetY - currentY) * ease;
    scrollCurrent += (scrollTarget - scrollCurrent) * ease;

    const normX = currentX / Math.max(width, 1) - 0.5;
    const normY = currentY / Math.max(height, 1) - 0.5;
    const scrollShift = Math.min(scrollCurrent * 0.08, 160);

    ctx.clearRect(0, 0, width, height);

    // 1. Top ambient wash synced to active tab
    const topWash = ctx.createRadialGradient(
      width * 0.5,
      -height * 0.08,
      0,
      width * 0.5,
      -height * 0.08,
      Math.max(width * 0.85, height * 0.65)
    );
    topWash.addColorStop(0, rgba(activeColors.ambient, 0.24));
    topWash.addColorStop(0.7, rgba(activeColors.ambient, 0.04));
    topWash.addColorStop(1, "rgba(7, 9, 14, 0)");
    ctx.fillStyle = topWash;
    ctx.fillRect(0, 0, width, height);

    // 2. Bottom crimson aurora glow
    const auroraX = width * 0.5 + Math.sin(elapsed * 0.35) * (width * 0.04);
    const auroraGrad = ctx.createRadialGradient(
      auroraX,
      height + 40,
      0,
      auroraX,
      height + 40,
      Math.max(width * 0.65, 380)
    );
    auroraGrad.addColorStop(0, rgba(activeColors.primary, 0.20));
    auroraGrad.addColorStop(0.65, rgba(activeColors.primary, 0.05));
    auroraGrad.addColorStop(1, "rgba(7, 9, 14, 0)");
    ctx.fillStyle = auroraGrad;
    ctx.fillRect(0, Math.max(0, height - 420), width, 420);

    // 3. Forensic coordinate dot grid with subtle parallax
    const gridGap = compact ? 56 : 50;
    const gridOffX = ((-normX * 20) % gridGap + gridGap) % gridGap;
    const gridOffY = (((-normY * 20 - scrollShift * 0.2) % gridGap) + gridGap) % gridGap;
    ctx.fillStyle = rgba(activeColors.pulse, compact ? 0.045 : 0.055);
    for (let gx = gridOffX; gx < width; gx += gridGap) {
      for (let gy = gridOffY; gy < height; gy += gridGap) {
        ctx.fillRect(gx, gy, 1.3, 1.3);
      }
    }

    // 4. Detective wristwatch radar ring + sweep beam (centered & scaled gracefully)
    const radarRadius = compact ? Math.min(width * 0.44, 210) : Math.min(width * 0.34, 420);
    const radarCx = width * 0.5 - normX * 14;
    const radarCy = height * 0.5 - normY * 12 - scrollShift * 0.1;
    const radarAngle = elapsed * 0.18;

    ctx.save();
    ctx.translate(radarCx, radarCy);

    // Outer thin ring
    ctx.strokeStyle = rgba(activeColors.primary, compact ? 0.07 : 0.085);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radarRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner dashed ring
    ctx.strokeStyle = rgba(activeColors.pulse, compact ? 0.05 : 0.065);
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, radarRadius * 0.64, -radarAngle * 0.6, Math.PI * 2 - radarAngle * 0.6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating sweep wedge
    ctx.rotate(radarAngle);
    const sweepGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, radarRadius);
    sweepGrad.addColorStop(0, rgba(activeColors.primary, 0.01));
    sweepGrad.addColorStop(0.85, rgba(activeColors.primary, compact ? 0.045 : 0.065));
    sweepGrad.addColorStop(1, rgba(activeColors.primary, 0.09));
    ctx.fillStyle = sweepGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radarRadius, 0, Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    // Radar sweep needle
    ctx.strokeStyle = rgba(activeColors.pulse, compact ? 0.12 : 0.16);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(radarRadius, 0);
    ctx.stroke();

    ctx.restore();

    // 5. Primary spotlight + counter-parallax secondary aura
    const primarySpotRadius = compact ? 240 : 380;
    const primarySpot = ctx.createRadialGradient(
      currentX,
      currentY,
      0,
      currentX,
      currentY,
      primarySpotRadius
    );
    primarySpot.addColorStop(0, rgba(activeColors.primary, compact ? 0.13 : 0.18));
    primarySpot.addColorStop(0.66, "rgba(7, 9, 14, 0)");
    ctx.fillStyle = primarySpot;
    ctx.beginPath();
    ctx.arc(currentX, currentY, primarySpotRadius, 0, Math.PI * 2);
    ctx.fill();

    if (!compact) {
      const secX = width * 0.5 - normX * 220;
      const secY = height * 0.52 - normY * 180 - scrollShift * 0.45;
      const secSpot = ctx.createRadialGradient(secX, secY, 0, secX, secY, 320);
      secSpot.addColorStop(0, rgba(activeColors.secondary, 0.14));
      secSpot.addColorStop(0.68, "rgba(7, 9, 14, 0)");
      ctx.fillStyle = secSpot;
      ctx.beginPath();
      ctx.arc(secX, secY, 320, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Clue constellation nodes & evidence threads
    const maxLinkDist = compact ? 115 : 150;
    const maxLinkSq = maxLinkDist * maxLinkDist;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!reducedMotion) {
        n.x += n.vx * dt;
        n.y += n.vy * dt;
        if (n.x < -10) n.x = width + 10;
        else if (n.x > width + 10) n.x = -10;
        if (n.y < -10) n.y = height + 10;
        else if (n.y > height + 10) n.y = -10;
      }

      // Faint pointer connection on desktop
      if (!compact) {
        const pdx = n.x - currentX;
        const pdy = n.y - currentY;
        const pDistSq = pdx * pdx + pdy * pdy;
        if (pDistSq < 190 * 190) {
          const pAlpha = (1 - Math.sqrt(pDistSq) / 190) * 0.16;
          ctx.strokeStyle = rgba(activeColors.pulse, pAlpha);
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(currentX, currentY);
          ctx.stroke();
        }
      }

      // Node-to-node red evidence threads
      for (let j = i + 1; j < nodes.length; j++) {
        const m = nodes[j];
        const dx = n.x - m.x;
        const dy = n.y - m.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < maxLinkSq) {
          const linkAlpha = (1 - Math.sqrt(distSq) / maxLinkDist) * (compact ? 0.08 : 0.11);
          ctx.strokeStyle = rgba(activeColors.primary, linkAlpha);
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
        }
      }

      ctx.fillStyle = n.isRed
        ? rgba(activeColors.pulse, n.alpha)
        : `rgba(226, 232, 240, ${n.alpha * 0.75})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Floating Detective Investigation Tools (rendered in Canvas 2D JS)
    const toolsToDraw = compact ? TOOL_SPECS.slice(0, 4) : TOOL_SPECS;
    for (let i = 0; i < toolsToDraw.length; i++) {
      const tool = toolsToDraw[i];
      const driftX = reducedMotion ? 0 : Math.sin(elapsed * tool.speed + tool.phase) * (compact ? 12 : 22);
      const driftY = reducedMotion ? 0 : Math.cos(elapsed * (tool.speed * 0.85) + tool.phase) * (compact ? 14 : 26);
      const parallaxX = compact ? 0 : -normX * 48 * tool.depth;
      const parallaxY = compact ? -scrollShift * 0.14 : -normY * 42 * tool.depth - scrollShift * 0.25 * tool.depth;

      const tx = tool.xPct * width + driftX + parallaxX;
      const ty = tool.yPct * height + driftY + parallaxY;
      const swayRot = reducedMotion ? 0 : Math.sin(elapsed * 0.65 + tool.phase) * 0.12;
      const toolSize = compact ? tool.size * 0.74 : tool.size;

      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(tool.baseRot + swayRot);
      ctx.globalAlpha = compact ? tool.opacity * 0.58 : tool.opacity;
      drawToolGlyph(ctx, tool.kind, toolSize, activeColors.pulse);
      ctx.restore();
    }

    // 8. Interactive click/tap crimson radar ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.progress += dt / 0.85;
      if (rp.progress >= 1) {
        ripples.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - rp.progress, 3);
      const radius = 20 + easeOut * (compact ? 125 : 175);
      const alpha = (1 - rp.progress) * 0.42;

      const grad = ctx.createRadialGradient(rp.x, rp.y, 0, rp.x, rp.y, radius);
      grad.addColorStop(0, rgba(activeColors.pulse, alpha * 0.45));
      grad.addColorStop(0.72, rgba(activeColors.pulse, alpha * 0.14));
      grad.addColorStop(1, "rgba(7, 9, 14, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(activeColors.pulse, alpha);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, radius * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(activeColors.pulse, alpha * 0.65);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, radius * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function loop(now) {
    if (destroyed) return;
    const elapsedMs = now - lastTime;
    if (elapsedMs >= 30) {
      const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));
      lastTime = now;

      if (!document.hidden) {
        drawFrame(dt);
      }
    }

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(loop);
    }
  }

  function handlePointerMove(e) {
    if (options.phoneMode || isCoarsePointer) return;
    targetX = e.clientX;
    targetY = e.clientY;
  }

  function handlePointerDown(e) {
    if (reducedMotion) return;
    ripples.push({ x: e.clientX, y: e.clientY, progress: 0 });
    if (ripples.length > 4) {
      ripples.shift();
    }
  }

  function handleScroll() {
    scrollTarget = window.scrollY || 0;
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      lastTime = performance.now();
    }
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerdown", handlePointerDown, { passive: true });
  window.addEventListener("scroll", handleScroll, { passive: true });
  document.addEventListener("visibilitychange", handleVisibilityChange);

  if (reducedMotion) {
    drawFrame(0.016);
  } else {
    lastTime = performance.now();
    rafId = window.requestAnimationFrame(loop);
  }

  return {
    updateOptions(nextOptions = {}) {
      const prevPhone = options.phoneMode;
      options = {
        ...options,
        ...nextOptions,
      };
      if (prevPhone !== options.phoneMode) {
        seedNodes();
      }
      if (reducedMotion) {
        drawFrame(0.016);
      }
    },
    destroy() {
      destroyed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    },
  };
}

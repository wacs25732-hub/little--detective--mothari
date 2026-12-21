import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Language } from "../../lib/i18n";
import { playBowtieLock, playButtonClick, playTranquilizerDart } from "../../lib/conanSfx";
import { AudioLines, Crosshair, Layers, RotateCcw, Watch, Wrench } from "lucide-react";

export type GadgetFocus3D = "both" | "watch" | "bowtie";

interface AgasaGadgets3DViewportProps {
  language: Language;
  initialFocus?: GadgetFocus3D;
  compact?: boolean;
  onSelectGame?: (gameId: "watch" | "bowtie") => void;
}

const _camTarget = new THREE.Vector3();
const _camPosTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2") as WebGL2RenderingContext | null) ||
      (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createWatchDialTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 240);
    grad.addColorStop(0, "#10213d");
    grad.addColorStop(0.75, "#070f1e");
    grad.addColorStop(1, "#030712");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Outer silver minute ring
    ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    // 60 tick marks
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const r1 = major ? 190 : 204;
      const r2 = 218;
      ctx.strokeStyle = major ? "#f8fafc" : "rgba(148, 163, 184, 0.55)";
      ctx.lineWidth = major ? 5 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      ctx.stroke();
    }

    // Subtle targeting reticle arcs on dial
    ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 22px monospace";
    ctx.textAlign = "center";
    ctx.fillText("AGASA LAB", cx, cy - 52);

    ctx.fillStyle = "#f87171";
    ctx.font = "bold 17px monospace";
    ctx.fillText("STUN-GUN 01", cx, cy + 78);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso || 1);
  return tex;
}

function createCircuitTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#064e3b";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 3;
    for (let i = 24; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(16, i);
      ctx.lineTo(size - 16, i);
      ctx.stroke();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(48 + (i % 96), i, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso || 1);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(0,0,0,0.75)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.32)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(c);
}

export default function AgasaGadgets3DViewport({
  language,
  initialFocus = "both",
  compact = false,
  onSelectGame,
}: AgasaGadgets3DViewportProps) {
  const isAr = language === "ar";
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [focus, setFocus] = useState<GadgetFocus3D>(initialFocus);
  const [watchOpen, setWatchOpen] = useState(true);
  const [explode, setExplode] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);
  const [bowtieActive, setBowtieActive] = useState(false);
  const [webglError, setWebglError] = useState(false);

  // Sync props/state into Three.js animation loop without re-mounting WebGL
  const stateRef = useRef({
    focus: initialFocus,
    watchOpen: true,
    explode: 0,
    autoSpin: true,
    bowtieActive: false,
    laserPulse: 0,
    cameraNeedsLerp: false,
    resetNonce: 0,
  });

  useEffect(() => {
    stateRef.current.focus = focus;
    stateRef.current.cameraNeedsLerp = true;
  }, [focus]);

  useEffect(() => {
    stateRef.current.watchOpen = watchOpen;
  }, [watchOpen]);

  useEffect(() => {
    stateRef.current.explode = explode;
  }, [explode]);

  useEffect(() => {
    stateRef.current.autoSpin = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    stateRef.current.bowtieActive = bowtieActive;
  }, [bowtieActive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(280, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a14);
    scene.fog = new THREE.FogExp2(0x060a14, 0.045);

    // Procedural Studio Environment Reflection
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.set(0, 2.9, 7.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.6;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.target.set(0, 0.7, 0);

    controls.addEventListener("start", () => {
      stateRef.current.cameraNeedsLerp = false;
    });

    // Balanced 3-Point Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.1);
    keyLight.position.set(4.5, 6.5, 4.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-4.5, 3.2, -4.5);
    scene.add(rimLight);

    const redAccentLight = new THREE.PointLight(0xef4444, 0.9, 10);
    redAccentLight.position.set(0, 2.4, 2.5);
    scene.add(redAccentLight);

    // Disposable tracking
    const disposables: Array<{ dispose: () => void }> = [envTarget];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const dialTex = track(createWatchDialTexture(maxAniso));
    const pcbTex = track(createCircuitTexture(maxAniso));
    const shadowTex = track(createContactShadowTexture());

    // Studio Workbench Floor + Pedestals
    const studioFloor = new THREE.Mesh(
      track(new THREE.CircleGeometry(14, 64)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x090f1d,
          roughness: 0.72,
          metalness: 0.25,
        })
      )
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.receiveShadow = true;
    scene.add(studioFloor);

    const makePedestal = (x: number, accentHex: number) => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, 0);

      const base = new THREE.Mesh(
        track(new THREE.CylinderGeometry(1.42, 1.58, 0.22, 48)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0x111827,
            metalness: 0.65,
            roughness: 0.28,
          })
        )
      );
      base.position.y = 0.11;
      base.receiveShadow = true;
      base.castShadow = true;
      grp.add(base);

      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.43, 0.025, 16, 64)),
        track(
          new THREE.MeshStandardMaterial({
            color: accentHex,
            emissive: accentHex,
            emissiveIntensity: 0.65,
            roughness: 0.25,
            metalness: 0.8,
          })
        )
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22;
      grp.add(ring);

      const shadowPlane = new THREE.Mesh(
        track(new THREE.PlaneGeometry(3.2, 3.2)),
        track(
          new THREE.MeshBasicMaterial({
            map: shadowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.5,
          })
        )
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.005;
      grp.add(shadowPlane);

      scene.add(grp);
      return grp;
    };

    makePedestal(-1.85, 0x38bdf8);
    makePedestal(1.85, 0xef4444);

    // =========================================================================
    // 1. COMPOSITE 3D STUN-GUN WRISTWATCH (ساعة التخدير المخدرة) - 10 Parts
    // =========================================================================
    const watchRoot = new THREE.Group();
    watchRoot.position.set(-1.85, 0.24, 0);
    scene.add(watchRoot);

    const watchStage = new THREE.Group();
    watchStage.position.y = 0.88;
    watchStage.rotation.x = 0.36;
    watchRoot.add(watchStage);

    const brushedSteel = track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.92,
        roughness: 0.22,
      })
    );
    const darkTitanium = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.78,
        roughness: 0.34,
      })
    );
    const goldBrass = track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.92,
        roughness: 0.18,
      })
    );

    // Curved segmented metal wristband
    const strapGroup = new THREE.Group();
    for (let i = -4; i <= 4; i++) {
      if (Math.abs(i) <= 1) continue;
      const seg = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.62, 0.12, 0.3)),
        i % 2 === 0 ? brushedSteel : darkTitanium
      );
      const t = i * 0.32;
      seg.position.set(0, -Math.abs(t) * 0.42 - 0.12, t * 0.95);
      seg.rotation.x = -t * 0.65;
      seg.castShadow = true;
      strapGroup.add(seg);
    }
    watchStage.add(strapGroup);

    // Caseback (separates downward on Exploded View)
    const watchCaseback = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.64, 0.6, 0.1, 48)),
      darkTitanium
    );
    watchCaseback.position.y = -0.11;
    watchCaseback.castShadow = true;
    watchStage.add(watchCaseback);

    // Internal Tranquilizer Spring & Dart Chamber (revealed during Exploded View!)
    const watchCoilGroup = new THREE.Group();
    const springMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 })
    );
    for (let r = 0; r < 3; r++) {
      const coil = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.24 - r * 0.04, 0.02, 10, 32)),
        springMat
      );
      coil.rotation.x = Math.PI / 2;
      coil.position.y = r * 0.04;
      watchCoilGroup.add(coil);
    }
    const dartTip = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.03, 0.24, 16)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.45,
          metalness: 0.9,
          roughness: 0.15,
        })
      )
    );
    dartTip.rotation.x = Math.PI / 2;
    dartTip.position.set(0, 0.04, 0.24);
    watchCoilGroup.add(dartTip);
    watchStage.add(watchCoilGroup);

    // Main Watch Chassis Body & Bezel Ring
    const watchBody = new THREE.Group();
    const mainChassis = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.68, 0.66, 0.18, 48)),
      brushedSteel
    );
    mainChassis.castShadow = true;
    watchBody.add(mainChassis);

    const outerBezel = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.66, 0.06, 20, 48)),
      darkTitanium
    );
    outerBezel.rotation.x = Math.PI / 2;
    outerBezel.position.y = 0.09;
    outerBezel.castShadow = true;
    watchBody.add(outerBezel);

    // Winding Crown & Tranquilizer Side Trigger Button
    const crown = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 20)),
      goldBrass
    );
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.73, 0.02, 0);
    watchBody.add(crown);

    const triggerBtn = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.08, 0.18)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0x991b1b,
          emissiveIntensity: 0.4,
          metalness: 0.4,
          roughness: 0.35,
        })
      )
    );
    triggerBtn.position.set(0.7, 0.02, 0.26);
    watchBody.add(triggerBtn);
    watchStage.add(watchBody);

    // Watch Dial + Real-Time Hands
    const watchDialGroup = new THREE.Group();
    watchDialGroup.position.y = 0.1;
    const dialPlate = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.58, 0.58, 0.02, 48)),
      track(
        new THREE.MeshStandardMaterial({
          map: dialTex,
          roughness: 0.35,
          metalness: 0.25,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      )
    );
    watchDialGroup.add(dialPlate);

    const handMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.85, roughness: 0.15 })
    );
    const secondMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.55,
      })
    );

    const hourPivot = new THREE.Group();
    hourPivot.position.y = 0.025;
    const hourHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.015, 0.26)), handMat);
    hourHand.position.z = -0.11;
    hourPivot.add(hourHand);
    watchDialGroup.add(hourPivot);

    const minPivot = new THREE.Group();
    minPivot.position.y = 0.035;
    const minHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.015, 0.4)), handMat);
    minHand.position.z = -0.18;
    minPivot.add(minHand);
    watchDialGroup.add(minPivot);

    const secPivot = new THREE.Group();
    secPivot.position.y = 0.045;
    const secHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.012, 0.46)), secondMat);
    secHand.position.z = -0.2;
    secPivot.add(secHand);
    watchDialGroup.add(secPivot);
    watchStage.add(watchDialGroup);

    // Hinged Flip-Up Crystal Cover + Glowing Laser Sight Beam
    const coverHinge = new THREE.Group();
    coverHinge.position.set(0, 0.14, -0.66);

    const coverRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.62, 0.04, 16, 48)),
      brushedSteel
    );
    coverRim.rotation.x = Math.PI / 2;
    coverRim.position.z = 0.66;
    coverHinge.add(coverRim);

    const crystalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        metalness: 0.05,
        roughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.36 : 1,
        ior: 1.52,
        thickness: 0.25,
        clearcoat: 1,
        depthWrite: false,
      })
    );
    const crystalGlass = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.58, 0.58, 0.025, 48)),
      crystalMat
    );
    crystalGlass.position.z = 0.66;
    crystalGlass.renderOrder = 4;
    coverHinge.add(crystalGlass);

    // Laser Reticle Dot & Beam emerging under the flipped cover
    const laserSightRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.11, 0.014, 12, 32)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xef4444,
          emissiveIntensity: 1.8,
        })
      )
    );
    laserSightRing.rotation.x = Math.PI / 2;
    laserSightRing.position.set(0, 0.03, 0.66);
    coverHinge.add(laserSightRing);

    const laserBeamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    const laserBeam = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.012, 0.035, 2.2, 12)),
      laserBeamMat
    );
    laserBeam.rotation.x = Math.PI / 2;
    laserBeam.position.set(0, 0.08, 1.3);
    watchStage.add(laserBeam);
    watchStage.add(coverHinge);

    // =========================================================================
    // 2. COMPOSITE 3D VOICE-CHANGING BOWTIE (ربطة العنق المغيّرة للأصوات) - 8 Parts
    // =========================================================================
    const bowtieRoot = new THREE.Group();
    bowtieRoot.position.set(1.85, 0.24, 0);
    scene.add(bowtieRoot);

    const bowtieStage = new THREE.Group();
    bowtieStage.position.y = 0.92;
    bowtieRoot.add(bowtieStage);

    // Display Collar Stand
    const standNeck = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.08, 0.14, 0.72, 24)),
      darkTitanium
    );
    standNeck.position.y = -0.5;
    standNeck.castShadow = true;
    bowtieStage.add(standNeck);

    // Satin Crimson Bowtie Material
    const crimsonSatin = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        roughness: 0.44,
        metalness: 0.06,
        sheen: 0.9,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color(0xff9a9a),
        clearcoat: 0.15,
      })
    );
    const darkCrimsonFold = track(
      new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        roughness: 0.55,
        metalness: 0.08,
      })
    );

    // Sculpted Left & Right Extruded Wings
    const makeWingShape = (dir: 1 | -1) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.14);
      s.quadraticCurveTo(dir * 0.55, 0.56, dir * 0.92, 0.46);
      s.quadraticCurveTo(dir * 1.02, 0, dir * 0.92, -0.46);
      s.quadraticCurveTo(dir * 0.55, -0.56, 0, -0.14);
      s.closePath();
      return s;
    };

    const wingExtrudeOpts: THREE.ExtrudeGeometryOptions = {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 4,
      curveSegments: 24,
    };

    const leftWingGeo = track(new THREE.ExtrudeGeometry(makeWingShape(-1), wingExtrudeOpts));
    leftWingGeo.center();
    const leftWingMesh = new THREE.Mesh(leftWingGeo, crimsonSatin);
    leftWingMesh.position.set(-0.56, 0, 0.04);
    leftWingMesh.rotation.y = 0.16;
    leftWingMesh.castShadow = true;
    bowtieStage.add(leftWingMesh);

    const rightWingGeo = track(new THREE.ExtrudeGeometry(makeWingShape(1), wingExtrudeOpts));
    rightWingGeo.center();
    const rightWingMesh = new THREE.Mesh(rightWingGeo, crimsonSatin);
    rightWingMesh.position.set(0.56, 0, 0.04);
    rightWingMesh.rotation.y = -0.16;
    rightWingMesh.castShadow = true;
    bowtieStage.add(rightWingMesh);

    // Inner Pleat Creases for Secondary Silhouette
    const leftPleat = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.05, 0.2)), darkCrimsonFold);
    leftPleat.position.set(-0.46, 0, 0.08);
    leftPleat.rotation.y = 0.16;
    bowtieStage.add(leftPleat);

    const rightPleat = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.05, 0.2)), darkCrimsonFold);
    rightPleat.position.set(0.46, 0, 0.08);
    rightPleat.rotation.y = -0.16;
    bowtieStage.add(rightPleat);

    // Center Sculpted Knot
    const centerKnot = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.32, 0.36, 0.26)),
      crimsonSatin
    );
    centerKnot.position.set(0, 0, 0.07);
    centerKnot.castShadow = true;
    bowtieStage.add(centerKnot);

    // Internal Voice-Modulator PCB Core (revealed when Exploded!)
    const bowtiePcb = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.65, 0.34, 0.05)),
      track(
        new THREE.MeshStandardMaterial({
          map: pcbTex,
          roughness: 0.35,
          metalness: 0.45,
        })
      )
    );
    bowtiePcb.position.set(0, 0, -0.08);
    bowtieStage.add(bowtiePcb);

    // Rear Frequency Dial Wheel + Glowing Voice LED + Speaker Grille
    const rearModulator = new THREE.Group();
    rearModulator.position.set(0, 0, -0.14);

    const speakerHousing = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.26, 0.08, 32)),
      darkTitanium
    );
    speakerHousing.rotation.x = Math.PI / 2;
    rearModulator.add(speakerHousing);

    const frequencyWheel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 24)),
      goldBrass
    );
    frequencyWheel.rotation.x = Math.PI / 2;
    frequencyWheel.position.set(0, -0.04, -0.05);
    rearModulator.add(frequencyWheel);

    const voiceLedMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      })
    );
    const voiceLed = new THREE.Mesh(track(new THREE.SphereGeometry(0.036, 16, 16)), voiceLedMat);
    voiceLed.position.set(0, 0.13, -0.05);
    rearModulator.add(voiceLed);

    bowtieStage.add(rearModulator);

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for crisp responsive viewport
    const handleResize = () => {
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    // WebGL Context Lost / Restored
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    // Render Loop with software WebGL pacing & exponential damping
    let rafId = 0;
    let alive = true;
    let coverAngle = 1.28;
    let currentExplode = 0;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        rafId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (!alive) return;
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          rafId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          rafId = window.setTimeout(cb, 80);
        }
      };
      rafId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (!alive) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const st = stateRef.current;

      // Smooth Watch Hinged Cover animation
      const targetCoverAngle = st.watchOpen ? 1.26 : 0;
      coverAngle = THREE.MathUtils.damp(coverAngle, targetCoverAngle, 7, delta);
      coverHinge.rotation.x = -coverAngle;

      // Smooth Exploded View separation
      currentExplode = THREE.MathUtils.damp(currentExplode, st.explode, 6, delta);
      watchCaseback.position.y = -0.11 - currentExplode * 0.48;
      watchCoilGroup.position.y = -0.02 - currentExplode * 0.16;
      watchDialGroup.position.y = 0.1 + currentExplode * 0.24;
      coverHinge.position.y = 0.14 + currentExplode * 0.56;

      leftWingMesh.position.x = -0.56 - currentExplode * 0.44;
      rightWingMesh.position.x = 0.56 + currentExplode * 0.44;
      leftPleat.position.x = -0.46 - currentExplode * 0.44;
      rightPleat.position.x = 0.46 + currentExplode * 0.44;
      centerKnot.position.z = 0.07 + currentExplode * 0.48;
      bowtiePcb.position.z = -0.08 - currentExplode * 0.14;
      rearModulator.position.z = -0.14 - currentExplode * 0.55;

      // Real-time Clock Hands
      const now = new Date();
      const secs = now.getSeconds() + now.getMilliseconds() / 1000;
      const mins = now.getMinutes() + secs / 60;
      const hrs = (now.getHours() % 12) + mins / 60;
      secPivot.rotation.y = -(secs / 60) * Math.PI * 2;
      minPivot.rotation.y = -(mins / 60) * Math.PI * 2;
      hourPivot.rotation.y = -(hrs / 12) * Math.PI * 2;

      // Laser Pulse decay when firing tranquilizer dart
      if (st.laserPulse > 0.01) {
        st.laserPulse = THREE.MathUtils.damp(st.laserPulse, 0, 5.5, delta);
        laserBeamMat.opacity = Math.min(0.85, st.laserPulse);
      } else {
        laserBeamMat.opacity = 0;
      }

      // Bowtie frequency wheel & voice LED pulse
      if (st.bowtieActive) {
        frequencyWheel.rotation.z += delta * 4.5;
        voiceLedMat.emissiveIntensity = 1.4 + Math.sin(elapsed * 14) * 0.8;
      } else {
        voiceLedMat.emissiveIntensity = 0.35;
      }

      // Gentle Showcase Auto-Rotation
      if (st.autoSpin) {
        watchRoot.rotation.y += delta * 0.45;
        bowtieRoot.rotation.y -= delta * 0.42;
      }

      // Smooth Camera Focus Transitions
      if (st.cameraNeedsLerp) {
        if (st.focus === "watch") {
          _camTarget.set(-1.85, 0.92, 0);
          _camPosTarget.set(-1.85, 2.35, 3.85);
        } else if (st.focus === "bowtie") {
          _camTarget.set(1.85, 0.95, 0);
          _camPosTarget.set(1.85, 1.9, 3.85);
        } else {
          _camTarget.set(0, 0.8, 0);
          _camPosTarget.set(0, 2.9, 7.6);
        }
        controls.target.lerp(_camTarget, 1 - Math.exp(-6 * delta));
        camera.position.lerp(_camPosTarget, 1 - Math.exp(-6 * delta));
        if (
          controls.target.distanceTo(_camTarget) < 0.02 &&
          camera.position.distanceTo(_camPosTarget) < 0.03
        ) {
          st.cameraNeedsLerp = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      rafId = window.setTimeout(tick, 16);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  const handleFireWatch = () => {
    setWatchOpen(true);
    stateRef.current.watchOpen = true;
    stateRef.current.laserPulse = 1.0;
    playTranquilizerDart();
  };

  const handleTestBowtie = () => {
    const next = !bowtieActive;
    setBowtieActive(next);
    if (next) {
      playBowtieLock();
      window.setTimeout(() => setBowtieActive(false), 2600);
    } else {
      playButtonClick();
    }
  };

  const handleResetView = () => {
    playButtonClick();
    setExplode(0);
    setFocus(initialFocus);
    stateRef.current.cameraNeedsLerp = true;
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-sky-400/30 bg-[#050811]">
      {/* Top Minimal Floating Title Strip */}
      <div className="absolute top-3 start-3 z-10 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#070b14]/90 border border-white/15">
        <Wrench className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className="text-[11px] sm:text-xs font-bold text-white">
          {isAr
            ? "استعراض ثلاثي الأبعاد: الساعة المخدرة وربطة العنق"
            : "Interactive 3D Lab: Stun-Gun Watch & Voice Bowtie"}
        </span>
      </div>

      {/* Top-End Quick Reset */}
      <div className="absolute top-3 end-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          className={`px-2.5 min-h-[32px] rounded-lg text-[11px] font-bold border cursor-pointer ${
            autoSpin
              ? "bg-sky-600/85 border-sky-300/60 text-white"
              : "bg-[#070b14]/90 border-white/15 text-slate-300"
          }`}
        >
          {isAr ? "دوران" : "Spin"}
        </button>
        <button
          type="button"
          onClick={handleResetView}
          aria-label={isAr ? "إعادة ضبط الكاميرا" : "Reset 3D camera"}
          className="w-8 h-8 rounded-lg bg-[#070b14]/90 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Isolated 3D WebGL Mount */}
      {webglError ? (
        <div
          className={`flex flex-col items-center justify-center text-center p-6 gap-2 bg-[#070b14] ${
            compact ? "h-[260px]" : "h-[330px] sm:h-[380px]"
          }`}
        >
          <Watch className="w-10 h-10 text-sky-400" />
          <p className="text-xs text-slate-300">
            {isAr
              ? "تعذر تفعيل العرض ثلاثي الأبعاد WebGL على هذا المتصفح."
              : "WebGL 3D view is unavailable on this browser."}
          </p>
        </div>
      ) : (
        <div
          ref={mountRef}
          className={`w-full cursor-grab active:cursor-grabbing ${
            compact ? "h-[260px]" : "h-[330px] sm:h-[390px]"
          }`}
        />
      )}

      {/* Compact Bottom Control Dock (Zero Center Occlusion, No backdrop-blur over WebGL) */}
      <div className="bg-[#070b14]/95 border-t border-white/12 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Focus Selector */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10">
            {(
              [
                { id: "both", ar: "الأداتان 3D", en: "Both 3D" },
                { id: "watch", ar: "الساعة", en: "Watch" },
                { id: "bowtie", ar: "ربطة العنق", en: "Bowtie" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  playButtonClick();
                  setFocus(opt.id);
                }}
                className={`px-3 min-h-[34px] rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  focus === opt.id
                    ? "bg-sky-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {isAr ? opt.ar : opt.en}
              </button>
            ))}
          </div>

          {/* Exploded View Slider */}
          <div className="flex items-center gap-2 min-w-[170px] flex-1 max-w-[260px]">
            <Layers className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="text-[11px] font-bold text-slate-300 whitespace-nowrap">
              {isAr ? "تفكيك" : "Explode"}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(explode * 100)}
              onChange={(e) => setExplode(Number(e.target.value) / 100)}
              aria-label={isAr ? "تفكيك الأداة ثلاثية الأبعاد" : "Exploded view slider"}
              className="flex-1 accent-amber-400 cursor-pointer"
            />
          </div>
        </div>

        {/* Interactive Gadget Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playButtonClick();
                setWatchOpen((v) => !v);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/12 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Watch className="w-3.5 h-3.5 text-sky-400" />
              <span>
                {watchOpen
                  ? isAr
                    ? "إغلاق زجاج الساعة"
                    : "Close Watch Glass"
                  : isAr
                  ? "فتح زجاج الساعة"
                  : "Flip Open Watch"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleFireWatch}
              className="min-h-[36px] px-3 rounded-xl bg-red-600/90 hover:bg-red-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{isAr ? "إطلاق ليزر التخدير" : "Fire Laser Dart"}</span>
            </button>

            <button
              type="button"
              onClick={handleTestBowtie}
              className="min-h-[36px] px-3 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <AudioLines className="w-3.5 h-3.5" />
              <span>{isAr ? "تشغيل نغمة ربطة العنق" : "Activate Bowtie Wave"}</span>
            </button>
          </div>

          {onSelectGame && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectGame("watch")}
                className="min-h-[36px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? "لعبة الساعة" : "Play Watch"}
              </button>
              <button
                type="button"
                onClick={() => onSelectGame("bowtie")}
                className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                {isAr ? "لعبة الربطة" : "Play Bowtie"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

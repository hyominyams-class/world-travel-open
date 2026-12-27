import { useEffect, useRef, useState } from "react";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { CubeTexture } from "@babylonjs/core/Materials/Textures/cubeTexture";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { MeshoptCompression } from "@babylonjs/core/Meshes/Compression/meshoptCompression";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Culling/ray";
import "@babylonjs/loaders/glTF";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Footprints,
  RotateCcw,
  Orbit,
  Sun,
  Cloud,
  Maximize,
  MapPin,
} from "lucide-react";
import { useLocale } from "../i18n";
import {
  moveWithSliding,
  type Rectangle,
  type Bounds,
} from "./cityhallGeometry";

type SceneMeta = {
  schemaVersion: number;
  id: string;
  name: string;
  glb: string;
  walkBounds: Bounds;
  floorY: number;
  spawn: number[];
  viewTarget: number[];
  orbit: { target: number[]; alpha: number; beta: number; radius: number };
  colliders: Rectangle[];
  collisionPolygons: { id: string; ring: number[][] }[];
  grass?: { detailRadiusM: number };
  viewpoints: {
    id: string;
    label: string;
    position: number[];
    target: number[];
  }[];
};
type Controls = {
  setMode: (mode: "orbit" | "walk") => void;
  setLight: (cloudy: boolean) => void;
  reset: () => void;
  goTo: (id: string) => void;
};

export default function CityhallScene() {
  const { t } = useLocale();
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls | null>(null);
  const pad = useRef(new Set<string>());
  const [mode, setMode] = useState<"orbit" | "walk">("orbit");
  const [cloudy, setCloudy] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [retry, setRetry] = useState(0);
  const [message, setMessage] = useState("서울광장을 불러오는 중");
  const [location, setLocation] = useState("전체 풍경");
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let disposed = false;
    let engine: Engine | undefined;
    let scene: Scene | undefined;
    let observer: ResizeObserver | undefined;
    const keys = new Set<string>();
    let currentMode: "orbit" | "walk" = "orbit";
    let lookPointer: number | null = null;
    let lastPointer = { x: 0, y: 0 };
    let walk: UniversalCamera;
    let orbit: ArcRotateCamera;
    let meta: SceneMeta;
    let yaw = 0;
    let pitch = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      if (currentMode !== "walk" || document.hidden) return;
      if (e.key === "Escape") {
        controls.current?.setMode("orbit");
        setMode("orbit");
        return;
      }
      if (
        e.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
      )
        return;
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
        ].includes(e.key.toLowerCase())
      ) {
        keys.add(e.key.toLowerCase());
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const clear = () => {
      keys.clear();
      pad.current.clear();
      lookPointer = null;
    };
    const down = (e: PointerEvent) => {
      if (currentMode !== "walk" || lookPointer !== null) return;
      lookPointer = e.pointerId;
      lastPointer = { x: e.clientX, y: e.clientY };
      element.setPointerCapture(e.pointerId);
      element.focus({ preventScroll: true });
    };
    const move = (e: PointerEvent) => {
      if (currentMode !== "walk" || lookPointer !== e.pointerId) return;
      yaw += (e.clientX - lastPointer.x) * 0.004;
      pitch = Math.max(
        -0.8,
        Math.min(1.25, pitch - (e.clientY - lastPointer.y) * 0.003),
      );
      lastPointer = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === lookPointer) lookPointer = null;
    };
    const lost = () => {
      if (disposed) return;
      clear();
      setStatus("error");
      setMessage("3D 화면이 멈췄어요. 다시 열어 주세요.");
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("lostpointercapture", up);
    element.addEventListener("webglcontextlost", lost);
    const run = async () => {
      try {
        const response = await fetch("/assets/cityhall/cityhall.json");
        if (!response.ok) throw Error("metadata");
        meta = await response.json();
        if (
          meta.schemaVersion !== 1 ||
          meta.id !== "cityhall-plaza" ||
          !Array.isArray(meta.colliders) ||
          !Array.isArray(meta.collisionPolygons)
        )
          throw Error("schema");
        if (disposed) return;
        engine = new Engine(element, true, {
          stencil: true,
          preserveDrawingBuffer: false,
        });
        engine.setHardwareScalingLevel(
          1 / Math.min(window.devicePixelRatio, 1.25),
        );
        scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        scene.clearColor = new Color4(0.72, 0.82, 0.9, 1);
        scene.fogMode = Scene.FOGMODE_EXP2;
        scene.fogDensity = 0.0009;
        scene.fogColor = new Color3(0.77, 0.83, 0.85);
        scene.imageProcessingConfiguration.toneMappingEnabled = true;
        scene.imageProcessingConfiguration.exposure = 1.1;
        const env = new CubeTexture("/assets/cityhall/environment/sky", scene, [
          "_px.jpg",
          "_py.jpg",
          "_pz.jpg",
          "_nx.jpg",
          "_ny.jpg",
          "_nz.jpg",
        ]);
        scene.environmentTexture = env;
        scene.environmentIntensity = 0.82;
        const hemi = new HemisphericLight(
          "sky-fill",
          new Vector3(0, 1, 0),
          scene,
        );
        hemi.intensity = 0.68;
        hemi.groundColor = new Color3(0.37, 0.4, 0.33);
        const sun = new DirectionalLight(
          "afternoon-sun",
          new Vector3(-0.45, -1, -0.36),
          scene,
        );
        sun.position = new Vector3(160, 280, 155);
        sun.intensity = 2.65;
        sun.shadowMinZ = 20;
        sun.shadowMaxZ = 670;
        sun.autoCalcShadowZBounds = false;
        const shadows = new ShadowGenerator(2048, sun);
        shadows.usePercentageCloserFiltering = true;
        shadows.bias = 0.0001;
        shadows.normalBias = 0.15;
        orbit = new ArcRotateCamera(
          "overview",
          meta.orbit.alpha,
          meta.orbit.beta,
          meta.orbit.radius,
          Vector3.FromArray(meta.orbit.target),
          scene,
        );
        orbit.lowerRadiusLimit = 80;
        orbit.upperRadiusLimit = 280;
        orbit.lowerBetaLimit = 0.25;
        orbit.upperBetaLimit = 1.47;
        orbit.panningSensibility = 0;
        orbit.wheelPrecision = 7;
        orbit.minZ = 0.4;
        orbit.maxZ = 1600;
        orbit.attachControl(element, true);
        walk = new UniversalCamera(
          "walking",
          Vector3.FromArray(meta.spawn),
          scene,
        );
        walk.minZ = 0.3;
        walk.maxZ = 700;
        walk.fov = 1.13;
        const aimAt = (target: number[]) => {
          const d = Vector3.FromArray(target).subtract(walk.position);
          yaw = Math.atan2(d.x, -d.z);
          pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
        };
        aimAt(meta.viewTarget);
        scene.activeCamera = orbit;
        const setWalkMode = (next: "orbit" | "walk") => {
          if (!scene) return;
          clear();
          currentMode = next;
          if (next === "walk") {
            orbit.detachControl();
            scene.activeCamera = walk;
            element.focus({ preventScroll: true });
            setLocation("광장 산책");
          } else {
            scene.activeCamera = orbit;
            orbit.attachControl(element, true);
            setLocation("전체 풍경");
          }
        };
        controls.current = {
          setMode: setWalkMode,
          setLight: (isCloudy) => {
            if (!scene) return;
            sun.intensity = isCloudy ? 0.5 : 2.65;
            hemi.intensity = isCloudy ? 0.95 : 0.68;
            scene.environmentIntensity = isCloudy ? 0.62 : 0.82;
            scene.clearColor = isCloudy
              ? new Color4(0.7, 0.74, 0.77, 1)
              : new Color4(0.72, 0.82, 0.9, 1);
            scene.fogColor = isCloudy
              ? new Color3(0.7, 0.74, 0.77)
              : new Color3(0.77, 0.83, 0.85);
            scene.fogDensity = isCloudy ? 0.0016 : 0.0009;
          },
          reset: () => {
            orbit.setTarget(Vector3.FromArray(meta.orbit.target));
            orbit.alpha = meta.orbit.alpha;
            orbit.beta = meta.orbit.beta;
            orbit.radius = meta.orbit.radius;
            walk.position.copyFromFloats(
              ...(meta.spawn as [number, number, number]),
            );
            aimAt(meta.viewTarget);
            setWalkMode("orbit");
          },
          goTo: (id) => {
            const view = meta.viewpoints.find((v) => v.id === id);
            if (!view) return;
            walk.position.copyFrom(Vector3.FromArray(view.position));
            aimAt(view.target);
            setWalkMode("walk");
            setLocation(view.label);
          },
        };
        setMessage("청사와 가로수를 준비하는 중");
        MeshoptCompression.Configuration.decoder.url =
          "/assets/decoders/meshopt_decoder.js";
        const container = await LoadAssetContainerAsync(meta.glb, scene);
        if (disposed) {
          container.dispose();
          return;
        }
        container.addAllToScene();
        for (const material of container.materials) {
          if (material instanceof PBRMaterial && material.name.startsWith("Grass_Higgsfield_Turf") && material.albedoTexture) {
            material.albedoTexture.anisotropicFilteringLevel = Math.min(16, engine.getCaps().maxAnisotropy || 4);
          }
        }
        container.meshes.forEach((mesh) => {
          mesh.receiveShadows = true;
          mesh.isPickable = false;
          if (!/10_|Road|Crosswalk|LawnBlades|GRASS_|_root/.test(mesh.name))
            shadows.addShadowCaster(mesh);
        });
        // Exposed only in development for reproducible local diagnostics; not a product teleport API.
        if (import.meta.env.DEV)
          (window as unknown as { cityhallDebug: unknown }).cityhallDebug = {
            scene,
            engine,
            walk,
            orbit,
            meta,
          };
        const rings = meta.collisionPolygons.map((p) => p.ring);
        observer = new ResizeObserver(() => engine?.resize());
        observer.observe(element);
        let previous = performance.now();
        engine.runRenderLoop(() => {
          const now = performance.now();
          const dt = Math.min(0.08, (now - previous) / 1000);
          previous = now;
          if (document.hidden || !scene || !engine) return;
          if (currentMode === "walk") {
            const key = (...names: string[]) =>
              names.some((n) => keys.has(n) || pad.current.has(n)) ? 1 : 0;
            let forward = key("w", "arrowup") - key("s", "arrowdown");
            let sideways = key("d", "arrowright") - key("a", "arrowleft");
            const n = Math.hypot(forward, sideways);
            if (n > 1) {
              forward /= n;
              sideways /= n;
            }
            const distance = 1.8 * dt;
            const dx =
              (Math.sin(yaw) * forward + Math.cos(yaw) * sideways) * distance;
            const dz =
              (-Math.cos(yaw) * forward + Math.sin(yaw) * sideways) * distance;
            const p = moveWithSliding(
              walk.position,
              { x: dx, z: dz },
              meta.walkBounds,
              meta.colliders,
              rings,
            );
            walk.position.x = p.x;
            walk.position.z = p.z;
            const onSteps = p.x > -15 && p.x < 7 && p.z > 14 && p.z < 21;
            walk.position.y =
              meta.floorY +
              1.65 +
              (onSteps ? Math.max(0, (21 - p.z) / 7) * 0.75 : 0);
            walk.setTarget(
              walk.position.add(
                new Vector3(
                  Math.sin(yaw) * Math.cos(pitch),
                  Math.sin(pitch),
                  -Math.cos(yaw) * Math.cos(pitch),
                ),
              ),
            );
          }
          scene.render();
        });
        setStatus("ready");
        setMode("orbit");
        setCloudy(false);
      } catch (error) {
        if (!disposed) {
          setStatus("error");
          setMessage("도시를 열지 못했어요. 다시 시도해 주세요.");
          console.error("Cityhall scene load failed", error);
        }
      }
    };
    setStatus("loading");
    setMessage("서울광장을 불러오는 중");
    void run();
    return () => {
      disposed = true;
      clear();
      controls.current = null;
      observer?.disconnect();
      scene?.dispose();
      engine?.dispose();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.removeEventListener("lostpointercapture", up);
      element.removeEventListener("webglcontextlost", lost);
      if (import.meta.env.DEV)
        delete (window as unknown as { cityhallDebug?: unknown }).cityhallDebug;
    };
  }, [retry]);
  const chooseMode = (next: "walk" | "orbit") => {
    controls.current?.setMode(next);
    setMode(next);
  };
  const padButton = (key: string, label: string, Icon: typeof ArrowUp) => (
    <button
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        pad.current.add(key);
      }}
      onPointerUp={() => pad.current.delete(key)}
      onPointerCancel={() => pad.current.delete(key)}
      onLostPointerCapture={() => pad.current.delete(key)}
    >
      <Icon size={22} />
    </button>
  );
  return (
    <div className="city-world" ref={wrapper}>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="서울광장 3D. 둘러보기에서는 드래그로 회전, 걷기에서는 WASD 이동과 드래그로 시야를 움직입니다."
      />
      {status !== "ready" && (
        <div className="city-load">
          <div className="city-load-icon">
            <MapPin size={27} />
          </div>
          <strong>{message}</strong>
          {status === "error" ? (
            <button
              className="primary-button"
              onClick={() => setRetry((v) => v + 1)}
            >
              다시 열기
            </button>
          ) : (
            <span>서울광장 · 서울도서관 · 서울시청</span>
          )}
        </div>
      )}
      {status === "ready" && (
        <>
          <div className="city-view-label">
            <span className="status-dot" />
            <span>{location}</span>
            <small>서울광장 · 시청</small>
          </div>
          <div className="city-toolbar">
            <div className="city-modes">
              <button
                className={mode === "orbit" ? "active" : ""}
                aria-label={t('studio.city.orbit')}
                onClick={() => chooseMode("orbit")}
              >
                <Orbit size={16} />
                <span>{t('studio.city.orbit')}</span>
              </button>
              <button
                className={mode === "walk" ? "active" : ""}
                aria-label={t('studio.city.walk')}
                onClick={() => chooseMode("walk")}
              >
                <Footprints size={16} />
                <span>{t('studio.city.walk')}</span>
              </button>
            </div>
            <button
              className="city-icon"
              aria-label={cloudy ? "오후 햇빛으로" : "흐린 빛으로"}
              onClick={() => {
                const next = !cloudy;
                setCloudy(next);
                controls.current?.setLight(next);
              }}
            >
              {cloudy ? <Cloud size={18} /> : <Sun size={18} />}
            </button>
            <button
              className="city-icon"
              aria-label="처음 시점으로"
              onClick={() => {
                controls.current?.reset();
                setMode("orbit");
              }}
            >
              <RotateCcw size={17} />
            </button>
            <button
              className="city-icon"
              aria-label="전체 화면"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void wrapper.current?.requestFullscreen();
              }}
            >
              <Maximize size={17} />
            </button>
          </div>
          <div className="city-viewpoints">
            {[
              ["plaza", "광장 앞"],
              ["library", "구청사 앞"],
              ["hall", "신청사 옆"],
              ["lawn", "잔디 가까이"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  controls.current?.goTo(id);
                  setMode("walk");
                }}
              >
                <MapPin size={12} />
                {label}
              </button>
            ))}
          </div>
          <div className="city-instructions">
            {mode === "orbit"
              ? "드래그로 회전 · 스크롤로 확대"
              : "W A S D 이동 · 드래그로 시야 · Esc 둘러보기"}
          </div>
          {mode === "walk" && (
            <div className="city-pad" aria-label="이동 버튼">
              {padButton("w", "앞으로", ArrowUp)}
              <div>
                {padButton("a", "왼쪽으로", ArrowLeft)}
                {padButton("s", "뒤로", ArrowDown)}
                {padButton("d", "오른쪽으로", ArrowRight)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

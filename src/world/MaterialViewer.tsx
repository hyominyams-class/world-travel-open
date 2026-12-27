import { useEffect, useRef, useState } from "react";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import "@babylonjs/loaders/glTF";

export default function MaterialViewer({ smooth }: { smooth: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const materialRef = useRef<PBRMaterial | null>(null);
  const modeRef = useRef(smooth);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    modeRef.current = smooth;
    if (materialRef.current)
      materialRef.current.roughness = smooth ? 0.25 : 0.85;
  }, [smooth]);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let engine: Engine | undefined;
    try {
      engine = new Engine(canvas, true, {
        preserveDrawingBuffer: false,
        stencil: true,
      });
      engine.setHardwareScalingLevel(
        Math.max(1, window.devicePixelRatio / 1.5),
      );
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      scene.clearColor = new Color4(0.83, 0.87, 0.84, 1);
      scene.imageProcessingConfiguration.toneMappingEnabled = true;
      scene.imageProcessingConfiguration.exposure = 1.1;
      const camera = new ArcRotateCamera(
        "inspection",
        0.92,
        0.86,
        9.5,
        new Vector3(0, 0.3, 0),
        scene,
      );
      camera.lowerRadiusLimit = 3;
      camera.upperRadiusLimit = 17;
      camera.lowerBetaLimit = 0.12;
      camera.upperBetaLimit = Math.PI / 2.05;
      camera.wheelPrecision = 40;
      camera.panningSensibility = 100;
      camera.attachControl(canvas, true);
      const fill = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
      fill.intensity = 0.85;
      fill.groundColor = new Color3(0.39, 0.42, 0.39);
      const sun = new DirectionalLight("sun", new Vector3(3, -7, -3), scene);
      sun.intensity = 2.1;
      sun.position = new Vector3(-3, 7, 3);
      sun.shadowMinZ = 0.1;
      sun.shadowMaxZ = 22;
      const shadows = new ShadowGenerator(1024, sun);
      shadows.usePercentageCloserFiltering = true;
      shadows.bias = 0.0005;
      shadows.normalBias = 0.025;
      const activeEngine = engine;
      void LoadAssetContainerAsync("/assets/studies/material-study.glb", scene)
        .then((container) => {
          if (disposed) {
            container.dispose();
            return;
          }
          container.addAllToScene();
          container.meshes.forEach((mesh) => {
            mesh.receiveShadows = true;
            if (!/plinth|granite_2x2_repeat|__root__/.test(mesh.name))
              shadows.addShadowCaster(mesh);
          });
          const m = scene.getMaterialByName("granite_candidate");
          if (m instanceof PBRMaterial) {
            materialRef.current = m;
            m.roughness = modeRef.current ? 0.25 : 0.85;
          }
          setStatus("ready");
        })
        .catch(() => {
          if (!disposed) setStatus("error");
        });
      activeEngine.runRenderLoop(() => {
        if (!document.hidden) scene.render();
      });
      const resize = new ResizeObserver(() => activeEngine.resize());
      resize.observe(canvas);
      return () => {
        disposed = true;
        resize.disconnect();
        materialRef.current = null;
        scene.dispose();
        activeEngine.dispose();
      };
    } catch {
      engine?.dispose();
      setStatus("error");
    }
  }, []);
  return (
    <div className="material-viewport">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Blender 재질 검수 모델. 드래그로 회전하고 휠 또는 두 손가락으로 확대하세요."
      />
      {status === "loading" && (
        <div className="viewport-message">재질 모델 불러오는 중…</div>
      )}
      {status === "error" && (
        <div className="viewport-message">
          3D 모델을 열지 못했어요. 아래 Blender 렌더를 확인하세요.
        </div>
      )}
      <span className="viewport-hint">드래그로 회전 · 스크롤로 확대</span>
    </div>
  );
}

import { EngineInstrumentation } from '@babylonjs/core/Instrumentation/engineInstrumentation';
import '@babylonjs/core/Engines/Extensions/engine.query';
import '@babylonjs/core/Engines/AbstractEngine/abstractEngine.timeQuery';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {summarizeUrlTextureMemory} from './textureFootprint';

/** Opt-in developer measurement; wall intervals include all competing host work. */
export async function sampleArchitecture(scene: Scene, durationMs = 30_000, captureGpu = true) {
  const localQa=typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname)&&new URLSearchParams(location.search).has('qa');
  if (!import.meta.env.DEV&&!localQa) throw new Error('Local QA measurement only');
  if (!Number.isFinite(durationMs) || durationMs < 1_000 || durationMs > 180_000) throw new Error('Invalid sample duration');
  const engine = scene.getEngine();
  const instrument = new SceneInstrumentation(scene);
  instrument.captureFrameTime = true;
  instrument.captureActiveMeshesEvaluationTime=true;instrument.captureRenderTargetsRenderTime=true;instrument.captureAnimationsTime=true;
  const gpu=new EngineInstrumentation(engine);const gpuSupported=captureGpu&&!!engine.getCaps().timerQuery;
  if(gpuSupported){engine.captureGPUFrameTime(false);gpu.captureGPUFrameTime=true;}
  let lastGpuCount=gpu.gpuFrameTimeCounter.count;const gpuSamples:number[]=[];
  const samples: { intervalMs: number; sceneCpuMs: number; drawCalls: number; activeMeshCpuMs:number; shadowCpuMs:number;animationCpuMs:number }[] = [];
  let previous: number | undefined;
  const start = performance.now();
  const observer = scene.onAfterRenderObservable.add(() => {
    const now = performance.now();
    if (previous !== undefined) samples.push({intervalMs: now - previous,
      sceneCpuMs: instrument.frameTimeCounter.current, drawCalls: instrument.drawCallsCounter.current,
      activeMeshCpuMs:instrument.activeMeshesEvaluationTimeCounter.current,shadowCpuMs:instrument.renderTargetsRenderTimeCounter.current,animationCpuMs:instrument.animationsTimeCounter.current});
    if(gpuSupported&&gpu.gpuFrameTimeCounter.count!==lastGpuCount){lastGpuCount=gpu.gpuFrameTimeCounter.count;gpuSamples.push(gpu.gpuFrameTimeCounter.current/1_000_000);}
    previous = now;
  });
  try {
    await new Promise<void>(resolve => setTimeout(resolve, durationMs));
    const percentile = (values: number[], fraction: number) => {
      values.sort((a,b) => a-b);
      return values.length ? values[Math.max(0,Math.ceil(values.length*fraction)-1)] : null;
    };
    const active = scene.getActiveMeshes();
    const meshes = active.data.slice(0,active.length).map(m => ({name:m.name,
      // A GLB can carry several index ranges for the same vertices. Count the
      // selected submeshes here so inactive original/LOD ranges do not dominate.
      triangles:(m.subMeshes??[]).reduce((sum,sub)=>sum+sub.indexCount,0)/3,
      allocatedTriangles:m.getTotalIndices()/3,material:m.material?.name,instances:m instanceof Mesh ? m.thinInstanceCount : 0}));
    return {durationMs:performance.now()-start, samples,
      p50Ms:percentile(samples.map(s=>s.intervalMs),.5), p95Ms:percentile(samples.map(s=>s.intervalMs),.95),
      sceneCpuP50Ms:percentile(samples.map(s=>s.sceneCpuMs),.5),activeMeshCpuP50Ms:percentile(samples.map(s=>s.activeMeshCpuMs),.5),renderTargetCpuP50Ms:percentile(samples.map(s=>s.shadowCpuMs),.5),
      stallsOver100Ms:samples.filter(s=>s.intervalMs>100).length,
      drawCallsP50:percentile(samples.map(s=>s.drawCalls),.5),
      activeMeshes:active.length, largestActiveMeshes:meshes.sort((a,b)=>b.triangles-a.triangles).slice(0,20),
      gpu:engine instanceof Engine ? engine.getGlInfo() : null, renderSize:[engine.getRenderWidth(),engine.getRenderHeight()],
      gpuFrameTimeMs:gpuSamples.length?{p50:percentile([...gpuSamples],.5),p95:percentile([...gpuSamples],.95),sampleCount:gpuSamples.length}:null,
      gpuTimerSupported:gpuSupported,gpuCaptureRequested:captureGpu,submittedTrianglesAcrossPasses:scene.getActiveIndices()/3,textureResidentBytes:null,
      urlTexturePayload:summarizeUrlTextureMemory(engine.getLoadedTexturesCache()),
      note:'Static camera smoke sample. Not the required warmed 3-minute walking benchmark. '
        +'Babylon draw-call counter includes passes executed by the scene. CPU time is scene instrumentation, not GPU time. '
        +'Per-mesh counts are selected index ranges divided by three, before submesh culling and instancing. Allocated indices and thin instances are reported separately.'};
  } finally {
    scene.onAfterRenderObservable.remove(observer);
    instrument.dispose();gpu.dispose();
  }
}

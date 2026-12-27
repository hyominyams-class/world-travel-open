import {Stage} from '@babylonjs/core/sceneComponent';

/** 3-13 (`stageArrays`): a Babylon 9.25 scene keeps its per-frame hook lists (24 stages: ready
 * checks, sub-mesh evaluation, before/after each mesh draw, each rendering group, each render
 * target, pointer events) in objects made by `Stage.Create()` = `Object.create(Stage.prototype)`.
 * They look like arrays but are not, so each `for…of` over one runs the generic iterator protocol:
 * a new iterator and a new result object per step. Scene, Mesh.render, RenderingManager and
 * RenderTargetTexture walk them per mesh, per sub-mesh and per draw, which made the largest single
 * share of garbage in a library walk (about 3 of 26 MB in 9 s). Here a stage is a plain array
 * with the same two methods; `for…of` over a plain array compiles to an indexed loop. Order,
 * registration and clearing are Babylon's own code. Install before creating the scene. */

let installed=false;

export function enableStageArrays():void{
 if(installed)return;installed=true;
 const {registerStep,clear}=Stage.prototype;
 Stage.Create=function<T extends Function>():Stage<T>{
  const stage:unknown[]=[];
  Object.defineProperties(stage,{registerStep:{value:registerStep,writable:true,configurable:true},clear:{value:clear,writable:true,configurable:true}});
  return stage as unknown as Stage<T>;
 };
}

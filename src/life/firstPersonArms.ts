import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

type Side = 'Left' | 'Right';

/** Draw the arm with the same material, world depth and skeleton as the avatar. */
export function firstPersonArm(source: AbstractMesh, side: Side, region:'arm'|'forearm'|'hand'='arm'): Mesh | undefined {
  if (!(source instanceof Mesh) || !source.skeleton) return;
  const joints = source.getVerticesData(VertexBuffer.MatricesIndicesKind);
  const weights = source.getVerticesData(VertexBuffer.MatricesWeightsKind);
  const indices = source.getIndices();
  if (!joints || !weights || !indices) return;

  const armBones = new Set(source.skeleton.bones.filter(bone =>
    region==='arm'&&bone.name.includes(`${side}Arm`) || region!=='hand'&&bone.name.includes(`${side}ForeArm`) || bone.name.includes(`${side}Hand`),
  ).map(bone => bone.getIndex()));
  const inArm = Array.from({ length: source.getTotalVertices() }, (_, vertex) => {
    let armWeight = 0;
    for (let influence = 0; influence < 4; influence++) {
      const index = vertex * 4 + influence;
      if (armBones.has(joints[index])) armWeight += weights[index];
    }
    return armWeight >= .5;
  });

  const vertices: number[] = [];
  const remap = new Map<number, number>();
  const armIndices: number[] = [];
  for (let index = 0; index < indices.length; index += 3) {
    const triangle = [indices[index], indices[index + 1], indices[index + 2]];
    if (!triangle.every(vertex => inArm[vertex])) continue;
    for (const vertex of triangle) {
      if (!remap.has(vertex)) {
        remap.set(vertex, vertices.length);
        vertices.push(vertex);
      }
      armIndices.push(remap.get(vertex)!);
    }
  }
  if (!armIndices.length) return;

  const arm = source.clone(`First person ${side.toLowerCase()} arm`, source.parent as TransformNode | null, true, false);
  arm.makeGeometryUnique();
  const data = new VertexData();
  for (const kind of source.getVerticesDataKinds()) {
    const values = source.getVerticesData(kind);
    const size = source.getVertexBuffer(kind)?.getSize();
    if (!values || !size) continue;
    const subset = new Float32Array(vertices.length * size);
    for (let i = 0; i < vertices.length; i++) {
      for (let j = 0; j < size; j++) subset[i * size + j] = values[vertices[i] * size + j];
    }
    data.set(subset, kind);
  }
  data.indices = armIndices;
  data.applyToMesh(arm);
  arm.isVisible = false;
  arm.isPickable = false;
  return arm;
}

import type {AbstractMesh} from '@babylonjs/core/Meshes/abstractMesh';
import {IndexRangeLod,type IndexRangeLodSpec} from './IndexRangeLod';

export type ObservatoryForestLodSpec=IndexRangeLodSpec;
export class ObservatoryForestLod extends IndexRangeLod {
 constructor(meshes:AbstractMesh[],spec:ObservatoryForestLodSpec){super(meshes,spec,8,'observatory forest');}
}

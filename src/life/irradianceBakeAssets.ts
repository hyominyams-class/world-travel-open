import builtInBakes from './gangnamBakes.generated.json';

export type IrradianceBakeVariant={width:number;height:number;webp:string;ktx2:string};
export type AuthoredIrradianceBakeVariant=IrradianceBakeVariant&{sourceSha256:string;webpSha256:string;ktx2Sha256:string};
const bySource:Readonly<Record<string,IrradianceBakeVariant|undefined>>=builtInBakes;

export function irradianceBakeVariant(source:string|undefined,authored?:AuthoredIrradianceBakeVariant):IrradianceBakeVariant|undefined{
 return source?(authored??bySource[source]):undefined;
}

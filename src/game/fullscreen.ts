type FullscreenDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> | void };
type FullscreenRoot = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
export const isGameFullscreen = (doc:Document=document) => !!(doc.fullscreenElement||(doc as FullscreenDocument).webkitFullscreenElement);
export const supportsGameFullscreen = (doc:Document=document) => doc.fullscreenEnabled!==false&&!!(doc.documentElement.requestFullscreen||(doc.documentElement as FullscreenRoot).webkitRequestFullscreen);
const pending = new WeakMap<Document, Promise<boolean>>();

async function lockLandscape(doc: Document) {
 if (!doc.defaultView?.matchMedia('(any-pointer: coarse)').matches) return;
 const orientation = doc.defaultView.screen.orientation as ScreenOrientation & { lock?: (value: 'landscape') => Promise<void> };
 try { await orientation?.lock?.('landscape'); } catch { /* Rotation guide handles unsupported/denied locks. */ }
}
/** Request synchronously while a launch/first-interaction gesture is still active. */
export function enterGameFullscreen(doc:Document=document):Promise<boolean> {
 const compatible=doc as FullscreenDocument,root=doc.documentElement as FullscreenRoot;
 if(doc.fullscreenElement||compatible.webkitFullscreenElement){void lockLandscape(doc);return Promise.resolve(true);}
 const current=pending.get(doc);if(current)return current;
 const request=root.requestFullscreen?()=>root.requestFullscreen({navigationUI:'hide'}):root.webkitRequestFullscreen?()=>root.webkitRequestFullscreen!():undefined;
 if(!request||doc.fullscreenEnabled===false)return Promise.resolve(false);
 try{
  const result=Promise.resolve(request()).then(()=>{void lockLandscape(doc);return true;},()=>false).finally(()=>pending.delete(doc));
  pending.set(doc,result);return result;
 }catch{return Promise.resolve(false);}
}
export function exitGameFullscreen(doc:Document=document):Promise<boolean> {
 const compatible=doc as FullscreenDocument;
 if(!doc.fullscreenElement&&!compatible.webkitFullscreenElement)return Promise.resolve(true);
 try{return Promise.resolve(doc.exitFullscreen?doc.exitFullscreen():compatible.webkitExitFullscreen?.()).then(()=>true,()=>false);}catch{return Promise.resolve(false);}
}

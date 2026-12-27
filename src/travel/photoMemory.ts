import {loadPhoto,savePhoto,deletePhotos} from '../life/photoStore';
const pending=new Map<string,Blob>();
const reservations=new Set<string>();
export const MAX_PENDING_PHOTOS=40;
export const canCapturePhoto=()=>pending.size+reservations.size<MAX_PENDING_PHOTOS;
export async function persistPhoto(id:string,blob:Blob):Promise<'saved'|'session'>{
 if(!id||!blob.size)throw Error('empty photo');
 if(!pending.has(id)&&!canCapturePhoto())throw Error('photo capacity');
 reservations.add(id);
 try{await savePhoto(id,blob);pending.delete(id);return 'saved';}catch{pending.set(id,blob);return 'session';}finally{reservations.delete(id);}
}
export async function readPhoto(id:string):Promise<Blob|undefined>{return pending.get(id)??await loadPhoto(id).catch(()=>undefined);}
export async function retryPhoto(id:string):Promise<boolean>{const blob=pending.get(id);return !!blob&&await persistPhoto(id,blob)==='saved';}
export async function discardPhoto(id:string):Promise<void>{pending.delete(id);await deletePhotos([id]).catch(()=>{});}

import {it,expect,vi} from 'vitest';
import {enterGameFullscreen,exitGameFullscreen} from '../src/game/fullscreen';
it('requests the persistent root synchronously in the launch click',async()=>{
 const requestFullscreen=vi.fn(()=>Promise.resolve()),doc={fullscreenEnabled:true,fullscreenElement:null,documentElement:{requestFullscreen}} as unknown as Document;
 const pending=enterGameFullscreen(doc);expect(requestFullscreen).toHaveBeenCalledWith({navigationUI:'hide'});expect(await pending).toBe(true);
});
it('allows launch to continue when fullscreen is unsupported or rejected',async()=>{
 for(const requestFullscreen of [undefined,()=>Promise.reject(Error('denied')),()=>{throw Error('denied');}])expect(await enterGameFullscreen({fullscreenEnabled:true,fullscreenElement:null,documentElement:{requestFullscreen}} as unknown as Document)).toBe(false);
});
it('does not request twice and can return to windowed mode',async()=>{
 const requestFullscreen=vi.fn(),exitFullscreen=vi.fn(()=>Promise.resolve()),doc={fullscreenElement:{},documentElement:{requestFullscreen},exitFullscreen} as unknown as Document;
 expect(await enterGameFullscreen(doc)).toBe(true);expect(requestFullscreen).not.toHaveBeenCalled();expect(await exitGameFullscreen(doc)).toBe(true);expect(exitFullscreen).toHaveBeenCalledOnce();
});
it('coalesces entry and launch requests while the browser is switching',async()=>{
 let finish!:()=>void;const requestFullscreen=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve;}));
 const doc={fullscreenElement:null,documentElement:{requestFullscreen}} as unknown as Document;
 const first=enterGameFullscreen(doc),second=enterGameFullscreen(doc);expect(first).toBe(second);expect(requestFullscreen).toHaveBeenCalledOnce();finish();expect(await first).toBe(true);
});
it('locks touch devices to landscape after fullscreen and tolerates denial',async()=>{
 const lock=vi.fn(()=>Promise.reject(Error('unsupported')));
 const doc={fullscreenElement:null,documentElement:{requestFullscreen:()=>Promise.resolve()},defaultView:{matchMedia:()=>({matches:true}),screen:{orientation:{lock}}}} as unknown as Document;
 expect(await enterGameFullscreen(doc)).toBe(true);expect(lock).toHaveBeenCalledWith('landscape');
});
it('supports prefixed Safari fullscreen',async()=>{
 const webkitRequestFullscreen=vi.fn(),webkitExitFullscreen=vi.fn();
 const doc={documentElement:{webkitRequestFullscreen},webkitFullscreenElement:null,webkitExitFullscreen} as unknown as Document;
 expect(await enterGameFullscreen(doc)).toBe(true);expect(webkitRequestFullscreen).toHaveBeenCalledOnce();
 Object.assign(doc,{webkitFullscreenElement:{}});expect(await exitGameFullscreen(doc)).toBe(true);expect(webkitExitFullscreen).toHaveBeenCalledOnce();
});

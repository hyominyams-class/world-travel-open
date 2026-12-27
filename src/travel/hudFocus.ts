/** Return focus after React has restored the active game surface. */
export function restoreHudFocus(previous: Element | null) {
 if(previous instanceof HTMLElement&&previous.isConnected&&previous!==document.body){
  previous.focus({preventScroll:true});if(document.activeElement===previous)return;
 }
 const fallback=document.querySelector<HTMLElement>('.mobile-hud-menu')??document.querySelector<HTMLElement>('.travel-floating-settings')
  ??document.querySelector<HTMLElement>('.travel-photo')??document.querySelector<HTMLElement>('.travel-more')
  ??document.querySelector<HTMLElement>('.travel-game canvas');
 fallback?.focus({preventScroll:true});
}

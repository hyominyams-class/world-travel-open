/** A press and release can both arrive between 30 Hz frames. Retain just
 * the unsampled edge, never a queue of extra steps after a stall. */
export class MovementKeys extends Set<string>{
  private readonly presses=new Map<string,number>();
  override add(key:string){
    if(!this.has(key))this.presses.set(key,performance.now());
    return super.add(key);
  }
  active(key:string,now:number){
    if(this.has(key))return true;
    const down=this.presses.get(key);
    return down!==undefined&&now-down<=100;
  }
  sampled(){this.presses.clear();}
  override clear(){
    this.sampled();
    super.clear();
  }
}

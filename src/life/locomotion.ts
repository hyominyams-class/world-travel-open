/** Shift holds and the screen toggle both request running. Clearing input resets both. */
export class RunInput {
  private held = false;
  private toggled = false;
  get running(): boolean { return this.held || this.toggled; }
  shift(held: boolean): void { this.held = held; }
  toggle(): void { this.toggled = !this.toggled; }
  clear(): void { this.held = false; this.toggled = false; }
}
export function movementSpeed(place: string, running: boolean): number {
  return (place === 'myeongdong' ? 2.65 : 3.4) * (running ? 1.5 : 1);
}

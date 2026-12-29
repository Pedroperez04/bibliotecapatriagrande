export class SpringValue {
  value: number;
  target: number;
  velocity: number;
  stiffness: number;
  damping: number;

  constructor(initial: number, stiffness = 170, damping = 24) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  setTarget(next: number) {
    this.target = next;
  }

  snap(next: number) {
    this.value = next;
    this.target = next;
    this.velocity = 0;
  }

  impulse(deltaVelocity: number) {
    this.velocity += deltaVelocity;
  }

  step(dt: number): number {
    const clamped = Math.min(dt, 0.05);
    const force = (this.target - this.value) * this.stiffness;
    const damp = this.velocity * this.damping;
    const accel = force - damp;
    this.velocity += accel * clamped;
    this.value += this.velocity * clamped;
    if (Math.abs(this.target - this.value) < 0.0001 && Math.abs(this.velocity) < 0.0001) {
      this.value = this.target;
      this.velocity = 0;
    }
    return this.value;
  }

  isSettled(): boolean {
    return Math.abs(this.target - this.value) < 0.0005 && Math.abs(this.velocity) < 0.0005;
  }
}

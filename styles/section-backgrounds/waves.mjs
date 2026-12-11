// Real-time pulse scheduler, independent of camera/animation speed.
export class WaveTrain {
  constructor(period = 5) { this.period = period; this.reset(); }
  reset() { this.elapsed = 0; this.next = 0; this.pulses = []; }
  setPeriod(period) { this.period = period; this.next = this.elapsed + period; }
  advance(seconds, speed, from, to, width) {
    const before = this.elapsed;
    this.elapsed += seconds;
    for (const p of this.pulses) { p.age += seconds; p.radius += speed * seconds; }
    while (this.next <= this.elapsed) {
      const fraction = seconds > 0 ? Math.max(0, Math.min(1, (this.next - before) / seconds)) : 1;
      const age = this.elapsed - this.next;
      this.pulses.push({
        born: this.next, x: from.x + (to.x - from.x) * fraction,
        z: from.z + (to.z - from.z) * fraction, age, radius: age * speed,
      });
      this.next += this.period;
    }
    this.pulses = this.pulses.filter(p => p.radius <= Math.hypot(48 + Math.abs(p.x), to.z + 100 - p.z) + width * 4).slice(-32);
  }
  writeUniforms(target) {
    target.fill(0);
    this.pulses.forEach((p, i) => target.set([p.x, p.z, p.radius, p.age], i * 4));
    return this.pulses.length;
  }
}

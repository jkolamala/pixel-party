/* Original downhill simulation. World units are metres, time is seconds. */
class SnowRun {
  constructor(random = Math.random) { this.random = random; this.reset(); }
  reset() {
    this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.failure = null; this.speed = 18; this.gifts = 0; this.alive = true; this.reason = '';
    this.grounded = true; this.support = null; this.jumpBuffer = 0; this.safeLane = 2;
    this.objects = []; this.gaps = []; this.nextRow = 46; this.row = 0;
    this.generate();
  }
  jump() { if (!this.alive) return; this.jumpBuffer = .12; if (this.grounded) this.takeoff(); }
  takeoff() { this.vy = 8.8; this.grounded = false; this.support = null; this.jumpBuffer = 0; }
  ballTop(obj, x = this.x, z = this.z, centerZ = obj.z) {
    const d = (x-obj.x)**2 + (z-centerZ)**2;
    return d < obj.radius**2 ? obj.height/2 + Math.sqrt(obj.radius**2-d) * (obj.height/2)/obj.radius : null;
  }
  generate() {
    while (this.nextRow < this.z + 190) {
      const z = this.nextRow, r = this.random;
      if (this.row >= 3 && (this.row - 3) % 6 === 0) {
        const speed = 18 + 20 * (1 - Math.exp(-z / 1400));
        // Size the gap for the speed at its entrance, not the speed when generated.
        // 0.56–0.62 seconds leaves room inside the 0.84-second jump arc.
        const length = speed * (.56 + r()*.06);
        this.gaps.push({ start: z, end: z + length });
        this.objects.push({ type: 'gift', x: 0, z: z + 2.5, height: 1.1, radius: .38 });
        this.nextRow += length + 24;
      } else {
        // The open route moves at most one lane per row, so it remains reachable.
        const safe = Math.max(0, Math.min(5, this.safeLane + (r() < .5 ? -1 : 1)));
        this.safeLane = safe;
        const count = this.row < 2 ? 2 : 4;
        const slots = [0,1,2,3,4,5].filter(n => n !== safe);
        for (let i = 0; i < count; i++) {
          const lane = slots.splice(Math.floor(r() * slots.length), 1)[0];
          const pick = r(), type = i === 0 && this.row % 2 === 0 ? 'snowball' : pick < .32 ? 'tree' : pick < .49 ? 'rock' : pick < .66 ? 'log' : pick < .82 ? 'snowman' : 'snowball';
          const sizes = { tree: [.85, 4.8], rock: [.9, .85], log: [1.2, .55], snowman: [.75, 1.9], snowball: [1.3, 1.6] };
          const rolling = type === 'snowball' && i === 0 && this.row % 4 === 2;
          this.objects.push({ type, x: (lane - 2.5) * 3, z,
            radius: rolling ? .85 : sizes[type][0], height: rolling ? 1.7 : sizes[type][1],
            rolling, roll: 0, rollSpeed: rolling ? 6 + r()*4 : 0 });
        }
        // Close the outer shoulders so hugging an edge cannot bypass every row.
        for (const side of [-1, 1]) this.objects.push({type:'tree', x:side*9.6, z, radius:.9, height:4.8});
        this.objects.push({ type: 'gift', x: (safe - 2.5) * 3, z: z + 3, radius: .38, height: .4 });
        this.nextRow += 18 + r() * 5;
      }
      this.row++;
    }
  }
  fail(reason, type = 'impact', gap = null) { if(!this.alive)return; this.alive = false; this.reason = reason; this.failure = {type,gap}; }
  step(dt, steering) {
    if (!this.alive) return;
    const previousZ = this.z, previousX = this.x, previousY = this.y;
    this.jumpBuffer = Math.max(0, this.jumpBuffer-dt);
    // Gradually approach 38 m/s; no abrupt difficulty steps.
    this.speed = 18 + 20 * (1 - Math.exp(-this.z / 1400));
    this.vx += (steering * 10 - this.vx) * (1 - Math.exp(-dt * (this.y > 0 ? 5 : 11)));
    this.x += this.vx * dt; this.z += this.speed * dt;
    for (const obj of this.objects) {
      obj.previousZ = obj.z;
      if (!obj.rolling || obj.z > this.z + 95) continue;
      obj.z -= obj.rollSpeed * dt;
      obj.roll += obj.rollSpeed * dt / obj.radius;
      // Snowballs disappear into gaps rather than rolling across empty air.
      if (this.gaps.some(g => obj.z + obj.radius > g.start && obj.z - obj.radius < g.end)) {
        obj.collected = true;
        if (this.support === obj) { this.support = null; this.grounded = false; }
      }
    }
    if (this.support) {
      const top = this.ballTop(this.support);
      if (top !== null) { this.y = top; this.vy = 0; }
      else { this.support = null; this.grounded = false; }
    }
    if (!this.grounded) {
      this.vy -= 21 * dt; this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; this.grounded = true; }
    }
    if (Math.abs(this.x) > 9.5) this.fail('You left the slope');
    for (const obj of this.objects) {
      if (obj.collected || (obj.previousZ ?? obj.z) + obj.radius < previousZ - .55 || obj.z - obj.radius > this.z + .55) continue;
      if (Math.abs(obj.x - this.x) > obj.radius + .45) continue;
      if (obj.type === 'gift') {
        if (Math.abs(this.y + .35 - obj.height) < 1.1) { obj.collected = true; this.gifts++; }
      } else if (obj.type === 'snowball') {
        const top = this.ballTop(obj);
        const oldTop = this.ballTop(obj, previousX, previousZ, obj.previousZ);
        if (top !== null && this.support !== obj && this.y < top) {
          if (this.vy <= 0 && previousY >= (oldTop ?? top) - .08) {
            this.y = top; this.vy = 0; this.support = obj; this.grounded = true;
          } else this.fail('You hit a snowball');
        }
      } else if (this.y < obj.height) this.fail('You hit a ' + obj.type);
    }
    const gap = this.gaps.find(g => this.z + .5 > g.start && this.z - .5 < g.end);
    if (gap && this.y < .2) this.fail('Jump over the ravine', 'ravine', gap);
    if (this.alive && this.grounded && this.jumpBuffer > 0) this.takeoff();
    this.objects = this.objects.filter(o => !o.collected && o.z > this.z - 12);
    this.gaps = this.gaps.filter(g => g.end > this.z - 15);
    this.generate();
  }
}

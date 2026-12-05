/* Original downhill simulation. World units are metres, time is seconds. */
class SnowRun {
  constructor(random = Math.random) { this.random = random; this.reset(); }
  reset() {
    this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.failure = null; this.speed = 18; this.gifts = 0; this.alive = true; this.reason = '';
    this.grounded = true; this.support = null; this.jumpBuffer = 0; this.safeLane = 2;
    this.objects = []; this.fragments = []; this.gaps = []; this.nextRow = 46; this.row = 0;
    this.generate();
  }
  jump() { if (!this.alive) return; this.jumpBuffer = .12; if (this.grounded) this.takeoff(); }
  takeoff() { this.vy = 8.8; this.grounded = false; this.support = null; this.jumpBuffer = 0; }
  ballTop(obj, x = this.x, z = this.z, centerZ = obj.z) {
    const d = (x-obj.x)**2 + (z-centerZ)**2;
    return d < obj.radius**2 ? obj.height/2 + Math.sqrt(obj.radius**2-d) * (obj.height/2)/obj.radius : null;
  }
  gapEdge(g,x,far=false) {
    // Linear interpolation matches the one-metre terrain mesh exactly.
    const wave=n=>Math.sin(n*.67+g.start)*.65+Math.sin(n*1.73+g.start*.31)*.22;
    const a=Math.floor(x),t=x-a;
    return (far?g.end:g.start)+wave(a)*(1-t)+wave(a+1)*t;
  }
  inGap(g,x,z,pad=0) { return Math.abs(x)<10 && z+pad>this.gapEdge(g,x) && z-pad<this.gapEdge(g,x,true); }
  generate() {
    while (this.nextRow < this.z + 190) {
      const z = this.nextRow, r = this.random;
      const difficulty = 1 - Math.exp(-z/1000);
      if (this.row >= 3 && (this.row - 3) % 6 === 0) {
        const speed = 18 + 20 * (1 - Math.exp(-z / 1400));
        // Size the gap for the speed at its entrance, not the speed when generated.
        // 0.56–0.62 seconds leaves room inside the 0.84-second jump arc.
        const length = speed * (.56 + r()*.06);
        this.gaps.push({ start: z, end: z + length });
        if (r() < .55) this.objects.push({ type: 'gift', x: (r()-.5)*14, z: z + length*(.3+r()*.35), height: 1.35, radius: .38 });
        this.nextRow += length + 24;
      } else {
        // The open route moves at most one lane per row, so it remains reachable.
        const safe = Math.max(0, Math.min(5, this.safeLane + (r() < .5 ? -1 : 1)));
        this.safeLane = safe;
        const count = this.row < 2 ? 3 : 4 + (r()<difficulty*.8 ? 1 : 0);
        let rollingCount = 0;
        const slots = [0,1,2,3,4,5].filter(n => n !== safe);
        for (let i = 0; i < count; i++) {
          const lane = slots.splice(Math.floor(r() * slots.length), 1)[0];
          const pick = r();
          const snowChance = .2 + difficulty*.32;
          const types = ['tree','rock','log','snowman','stump','barricade','ice'];
          const type = (i === 0 && this.row % 2 === 0) || pick < snowChance
            ? 'snowball' : types[Math.floor(r()*types.length)];
          const sizes = { tree:[.85,4.8], rock:[.9,.85], log:[1.2,.55], snowman:[.75,1.9],
            snowball:[1.3,1.6], stump:[.65,.8], barricade:[1.15,1.05], ice:[.8,2.7] };
          const rolling = type === 'snowball' && rollingCount < 2 &&
            ((i === 0 && this.row % 4 === 2) || r()<.22+difficulty*.6);
          if(rolling)rollingCount++;
          this.objects.push({ type, x: (lane - 2.5) * 3, z,
            radius: rolling ? .85 : sizes[type][0], height: rolling ? 1.7 : sizes[type][1],
            rolling, roll: 0, rollSpeed: rolling ? 6 + r()*4 : 0 });
        }
        // Close the outer shoulders so hugging an edge cannot bypass every row.
        for (const side of [-1, 1]) this.objects.push({type:'tree', x:side*9.6, z, radius:.9, height:4.8});
        const approachSpeed = 18+20*(1-Math.exp(-z/1400));
        const spacing = Math.max(17,approachSpeed*.6) + r()*3, chance = r();
        const gifts = chance < .28 ? 0 : chance < .78 ? 1 : 2;
        const giftX = (r()-.5)*14.5, giftZ = z+5+r()*(spacing-13);
        for(let j=0;j<gifts;j++) this.objects.push({type:'gift', x:giftX+j*(r()-.5),
          z:giftZ+j*3, radius:.38, height:r()<.22?1.2:.4});
        this.nextRow += spacing;
      }
      this.row++;
    }
  }
  smash(obj, ball) {
    obj.collected = true;
    if (this.support === obj) { this.support = null; this.grounded = false; }
    const colors = {tree:['#756657','#53796f','#edf4f6'],log:['#9a6f4e','#c49b72'],
      stump:['#9c7056','#e2b98a'],barricade:['#c86850','#e5c99a'],ice:['#9cbabb','#d8e4d5'],rock:['#91a8b5','#687d8c'],snowman:['#edf4f6','#ba655b'],snowball:['#edf4f6','#cbdde7'],gift:['#d26053','#f8d78e']};
    const palette = colors[obj.type] || colors.snowball;
    for(let i=0;i<12;i++) {
      const r=this.random;
      this.fragments.push({x:obj.x+(r()-.5)*obj.radius,y:.15+r()*Math.min(obj.height,2.5),z:obj.z,
        vx:(r()-.5)*9,vy:2+r()*5,vz:-ball.rollSpeed*(.35+r()*.45),
        size:.08+r()*.22,angle:r()*6,spin:(r()-.5)*12,life:1.25+r()*.4,
        color:palette[i%palette.length]});
    }
  }
  advanceFragments(dt) {
    for(const p of this.fragments) {
      p.life-=dt;p.vy-=18*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.angle+=p.spin*dt;
      const floor=this.gaps.some(g=>this.inGap(g,p.x,p.z))?-5:0;
      if(p.y<floor+p.size) {p.y=floor+p.size;p.vy=Math.abs(p.vy)*.2;p.vx*=.9;p.vz*=.9;}
    }
    this.fragments=this.fragments.filter(p=>p.life>0&&p.z>this.z-15).slice(-240);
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
      if (this.gaps.some(g => this.inGap(g,obj.x,obj.z,obj.radius))) {
        obj.collected = true;
        if (this.support === obj) { this.support = null; this.grounded = false; }
      }
    }
    // Resolve swept snowball impacts before the sled's collision checks.
    for(const ball of this.objects) {
      if(!ball.rolling || ball.collected || ball.z===ball.previousZ)continue;
      for(const obj of this.objects) {
        if(obj===ball || obj.collected)continue;
        const radius=ball.radius+obj.radius,dx=ball.x-obj.x;
        const nearestZ=Math.max(ball.z,Math.min(ball.previousZ,obj.z));
        if(dx*dx+(obj.z-nearestZ)**2>radius*radius)continue;
        if(obj.type==='gift' && obj.height-.3>ball.height)continue;
        this.smash(obj,ball);
      }
    }
    this.advanceFragments(dt);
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
    const gap = this.gaps.find(g => this.inGap(g,this.x,this.z,.5));
    if (gap && this.y < .2) this.fail('Jump over the ravine', 'ravine', gap);
    if (this.alive && this.grounded && this.jumpBuffer > 0) this.takeoff();
    this.objects = this.objects.filter(o => !o.collected && o.z > this.z - 12);
    this.gaps = this.gaps.filter(g => g.end > this.z - 15);
    this.generate();
  }
}

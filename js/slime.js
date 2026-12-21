// All lengths are in units of the resting width. The front, core and back
// share a material grid but move independently, including in depth.
class Slime {
  static dt = 1 / 150;

  constructor() {
    this.width = 36;
    this.height = 29;
    this.layer = this.width * this.height;
    this.spacing = 1 / (this.width - 1);
    const n = this.layer * 3;
    this.u = new Float32Array(n * 3);  // displacement from rest, xyz
    this.v = new Float32Array(n * 3);
    this.memory = new Float32Array(n * 3);
    this.force = new Float32Array(n * 3);
    this.damping = new Float32Array(this.layer);
    this.grips = new Map();
    this.time = 0;
    this.active = false;
    this.buildBonds();
    this.charms = this.buildCharms();
  }

  buildBonds() {
    const {width, layer} = this;
    const a = [], b = [], k = [], axis = [];
    function bond(i, j, strength, direction) {
      a.push(3 * i);
      b.push(3 * j);
      k.push(strength);
      axis.push(direction);
    }
    for (let z = 0; z < 3; z++) {
      for (let i = 0; i < layer; i++) {
        const node = z * layer + i;
        const inPlane = z === 0 ? 735 : 940;
        if (i % width) bond(node - 1, node, inPlane, 0);
        if (i >= width) bond(node - width, node, inPlane, 1);
        if (z) bond(node - layer, node, 66, 2);
      }
    }
    this.bonds = { a: new Uint16Array(a), b: new Uint16Array(b),
      k: new Float32Array(k), axis: new Uint8Array(axis) };
  }

  // Material-space capsules around each rigid inclusion. Ease the influence
  // out over a grid cell at the join, so gel can flow past the metal.
  buildCharms() {
    const capsule = (x, y, r, x2 = x, y2 = y) => {
      const points = [];
      const vx = x2 - x, vy = y2 - y;
      let mass = 0, cx = 0, cy = 0;
      for (let i = 0; i < this.layer; i++) {
        const px = i % this.width * this.spacing, py = Math.floor(i / this.width) * this.spacing;
        const t = Math.max(0, Math.min(1, ((px-x)*vx + (py-y)*vy) / (vx*vx + vy*vy || 1)));
        const d = Math.hypot(px - x - t*vx, py - y - t*vy);
        const w = Math.min(1, (r + .029 - d) / .036);
        if (w <= 0) continue;
        points.push({i: 3 * i, x: px, y: py, w});
        cx += w * px;
        cy += w * py;
        mass += w;
      }
      for (const p of points) {
        p.x -= cx / mass;
        p.y -= cy / mass;
      }
      return {mass, points};
    };
    return [
      capsule(.17, .17, .075, .399, .32),  // safety pin
      capsule(.761, .486, .134),           // star
      capsule(.186, .566, .073),           // button
      capsule(.301, .466, .032), capsule(.596, .207, .034), capsule(.63, .649, .034)
    ];
  }

  // Least-squares rigid pose for each charm. The weighted centre and angle
  // follow the gel; only the local change of shape is constrained.
  matchCharms(dt) {
    const {u, v} = this;
    for (const {mass, points} of this.charms) {
      let mx = 0, my = 0, dot = 0, cross = 0;
      for (const { i, x, y, w } of points) {
        const dx = u[i], dy = u[i+1];
        mx += w * dx;
        my += w * dy;
        dot += w * (x * (x + dx) + y * (y + dy));
        cross += w * (x * dy - y * dx);
      }
      const angle = Math.atan2(cross, dot);
      const c = Math.cos(angle) - 1, s = Math.sin(angle);
      for (const { i, x, y, w } of points) {
        const dx = .42 * w * (mx / mass + c*x - s*y - u[i]);
        const dy = .42 * w * (my / mass + s*x + c*y - u[i+1]);
        u[i] += dx;
        u[i+1] += dy;
        v[i] += dx / dt;
        v[i+1] += dy / dt;
      }
    }
  }

  // Find the material currently under the finger, even halfway through recoil.
  pick(x, y) {
    let best = Infinity, node = 0;
    for (let i = 0; i < this.layer; i++) {
      if (this.mask && !this.mask[i]) continue;
      const dx = x - ((i % this.width) * this.spacing - .5 + this.u[3 * i]);
      const dy = y - (Math.floor(i / this.width) * this.spacing - .4 + this.u[3 * i + 1]);
      const dist = dx * dx + dy * dy;
      if (dist < best) { node = i; best = dist; }
    }
    return { node, distance: Math.sqrt(best) };
  }

  press(id, x, y) {
    const {node} = this.pick(x, y);
    const x0 = this.u[3 * node], y0 = this.u[3 * node + 1];
    const points = [];
    for (let i = 0; i < this.layer; i++) {
      const dx = (i % this.width - node % this.width) * this.spacing;
      const dy = (Math.floor(i / this.width) - Math.floor(node / this.width)) * this.spacing;
      const r2 = dx * dx + dy * dy;
      const weight = Math.exp(-r2 / .0047);
      const rim = Math.exp(-r2 / .04);
      if (rim < .002) continue;
      points.push({ n: 3 * i, dx, dy, weight, rim });
    }
    this.grips.set(id, { points, x, y, x0, y0, pullX: 0, pullY: 0, age: 0 });
    this.active = true;
  }

  drag(id, x, y) {
    const grip = this.grips.get(id);
    if (!grip || grip.released) return;
    const dx = x - grip.x, dy = y - grip.y;
    // Near 1:1 at normal distances. Resistance increases on a long pull.
    const limit = (1 + (Math.hypot(dx, dy) / .64) ** 4) ** -.25;
    const x1 = grip.x0 + dx * limit, y1 = grip.y0 + dy * limit;
    const bound = Math.max(1, Math.hypot(x1, y1) / .64);
    grip.pullX = x1 / bound - grip.x0;
    grip.pullY = y1 / bound - grip.y0;
  }

  release(id, cancel = false) {
    const grip = this.grips.get(id);
    if (!grip) return;
    // Even the shortest click deposits a pressure impulse.
    if (cancel || grip.age > .082 || Math.hypot(grip.pullX, grip.pullY) > .025) {
      this.grips.delete(id);
    } else grip.released = true;
  }

  applyGrip(g, dt) {
    const {force, u, damping} = this;
    g.age += dt;
    const length = Math.hypot(g.pullX, g.pullY);
    const lift = Math.min(1, length * 6);
    const squeeze = 1 - .8 * lift;
    const reach = 1 - Math.exp(-g.age * 42);
    for (const p of g.points) {
      const { n, weight, rim, dx, dy } = p;
      // Local contact pushes into the surface and lifts out as it is pulled.
      const k = 4100 * weight * reach;
      damping[n / 3] += 105 * weight;
      force[n] += k * (g.x0 + g.pullX - u[n]);
      force[n+1] += k * (g.y0 + g.pullY - u[n+1]);
      force[n+2] += k * ((.15 * lift - .094) * weight - u[n+2]);
      // Material escapes the pinch at either end and rises around the rim.
      force[n] -= 275 * dx * rim * squeeze;
      force[n+1] += 120 * dy * rim * squeeze + 1.25 * lift * rim;
      force[n+2] += 5.8 * rim * (1 - weight) * squeeze;
    }
  }

  // A triangle squeezed in-plane needs somewhere to put its volume. Project
  // area changes into the two free axes. Allow more stretch than compression,
  // with a much firmer limit just before the surface could turn inside out.
  projectArea(dt) {
    const {width, layer, u, v, spacing} = this;
    const row = width * 3, h2 = spacing * spacing;
    for (let pass = 0; pass < 6; pass++) {
      let crowded = false;
      for (let i = 0; i < layer - width; i++) {
        if ((i + 1) % width === 0) continue;
        for (let side = 0; side <= 1; side++) {
          const sign = side ? -1 : 1;
          const a = i * 3 + side * (row + 3), b = a + sign * 3, c = a + sign * row;
          const bx = u[b] - u[a] + sign * spacing, by = u[b+1] - u[a+1];
          const cx = u[c] - u[a], cy = u[c+1] - u[a+1] + sign * spacing;
          const area = bx * cy - by * cx;
          const nearLimit = area < .38 * h2;
          if (!nearLimit && pass > 0) continue;
          if (nearLimit) crowded = true;
          const ax = by - cy, ay = cx - bx;
          const stiffness = nearLimit ? .94 : .105;
          const rest = nearLimit ? .4 * h2 : h2;
          const amount = stiffness * (rest - area) /
            (ax*ax + ay*ay + bx*bx + by*by + cx*cx + cy*cy + 1e-9);
          const impulse = amount / dt;
          u[a] += amount * ax; u[a+1] += amount * ay;
          u[b] += amount * cy; u[b+1] -= amount * cx;
          u[c] -= amount * by; u[c+1] += amount * bx;
          v[a] += impulse * ax; v[a+1] += impulse * ay;
          v[b] += impulse * cy; v[b+1] -= impulse * cx;
          v[c] -= impulse * by; v[c+1] += impulse * bx;
        }
      }
      if (!crowded) break;
    }
  }

  step(dt) {
    const { u, v, force, memory, layer, spacing, bonds } = this;
    // A standard linear solid: elastic recovery in parallel with a slowly
    // relaxing spring. A sustained pull leaves more strain than a quick tug.
    for (let n = 0; n < u.length; n++) {
      const anchor = n < 3 * layer ? 28 : n < 6 * layer ? 60 : 130;
      memory[n] += (u[n] - memory[n]) * dt / .32;
      force[n] = -anchor * (u[n] - .58 * memory[n]) - 12 * v[n];
    }
    const { a, b, k, axis } = bonds;
    for (let l = 0; l < a.length; l++) {
      const i = a[l], j = b[l], normal = axis[l];
      const viscosity = normal === 2 ? 3 : 6.5;
      for (let d = 0; d < 3; d++) {
        const s = i + d, t = j + d;
        const delta = u[t] - u[s];
        let stress = k[l] * (delta - .66 * (memory[t] - memory[s])) + viscosity * (v[t] - v[s]);
        // Resist collapsed cells and thinning past the elastic limit.
        if (d === normal && normal !== 2) {
          if (delta < -.38 * spacing) stress += 6400 * (delta + .38 * spacing);
          if (delta > 1.1 * spacing) stress += 1200 * (delta - 1.1 * spacing);
        }
        force[s] += stress;
        force[t] -= stress;
      }
    }
    this.damping.fill(0);
    for (const [id, grip] of this.grips) {
      if (grip.released && grip.age >= .082) this.grips.delete(id);
      else this.applyGrip(grip, dt);
    }
    let peak = 0;
    for (let i = 0; i < u.length; i++) {
      v[i] += force[i] * dt;
      // Integrate contact friction implicitly so overlapping fingers stay stable.
      if (i < 3 * layer) v[i] /= 1 + dt * this.damping[Math.floor(i / 3)];
      u[i] += v[i] * dt;
      peak = Math.max(peak, Math.abs(u[i]), Math.abs(memory[i]), .1 * Math.abs(v[i]));
    }
    this.matchCharms(dt);
    this.projectArea(dt);
    if (!this.grips.size && peak < .00015) {
      u.fill(0);
      v.fill(0);
      memory.fill(0);
      this.active = false;
    }
  }

  advance(seconds) {
    const dt = Slime.dt;
    this.time += Math.min(seconds, .067);
    while (this.time >= dt) {
      if (this.active) this.step(dt);
      this.time -= dt;
    }
  }
}

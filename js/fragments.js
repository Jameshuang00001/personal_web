// A tabletop in CSS pixels and seconds. All photos have the same mass.
// The four separating axes let the corners touch even while a card spins.
function separatePhotos(a, b) {
  if (a.grip && b.grip) return;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > (a.radius + b.radius) ** 2) return;
  let depth = Infinity, nx, ny;
  for (const card of [a, b]) {
    for (const edge of [0, 1]) {
      const x = edge ? -card.sin : card.cos;
      const y = edge ? card.cos : card.sin;
      const projection = dx * x + dy * y;
      const overlap = a.extent(x,y) + b.extent(x,y) - Math.abs(projection);
      if (overlap <= 0) return;
      if (overlap < depth) {
        const sign = projection < 0 ? -1 : 1;
        depth = overlap;
        nx = sign * x;
        ny = sign * y;
      }
    }
  }
  const ma = a.grip ? 0 : 1, mb = b.grip ? 0 : 1;
  const correction = depth / (ma + mb);
  a.x -= ma * nx * correction;
  a.y -= ma * ny * correction;
  b.x += mb * nx * correction;
  b.y += mb * ny * correction;

  // Approximate the contact point at the middle of the shared edge.
  // An off-centre impulse transfers both translation and spin.
  const tangent = dy * nx - dx * ny;
  const ra = a.extent(-ny,nx), rb = b.extent(-ny,nx);
  const armA = (Math.max(-ra, tangent - rb) + Math.min(ra, tangent + rb)) * .5;
  const armB = armA - tangent;
  const closing = (a.vx-b.vx)*nx + (a.vy-b.vy)*ny - armA*a.spin + armB*b.spin;
  if (closing <= 0) return;
  const inverseMass = ma * (1 + armA*armA*a.invI) + mb * (1 + armB*armB*b.invI);
  const impulse = (closing > 65 ? 1.52 : 1) * closing / inverseMass;
  a.vx -= ma * impulse * nx;
  a.vy -= ma * impulse * ny;
  b.vx += mb * impulse * nx;
  b.vy += mb * impulse * ny;
  a.spin += ma * impulse * armA * a.invI;
  b.spin -= mb * impulse * armB * b.invI;
}

class PaperPhoto {
  constructor(x, y, width, height, tilt) {
    this.x = x;
    this.y = y;
    this.tilt = this.angle = tilt;
    this.grip = null;
    this.stop();
    this.size(width, height);
  }

  size(width, height) {
    this.hw = width / 2;
    this.hh = height / 2;
    this.radius = Math.hypot(this.hw, this.hh);
    this.invI = 3 / (this.radius * this.radius);
    this.cos = Math.cos(this.angle);
    this.sin = Math.sin(this.angle);
  }

  extent(x, y) {
    return Math.abs(this.cos*x + this.sin*y)*this.hw +
      Math.abs(this.cos*y - this.sin*x)*this.hh;
  }

  stop() { this.vx = this.vy = this.spin = 0; }

  // The point under the hand stays attached when the paper tilts.
  grab(x, y) {
    this.stop();
    const dx = x - this.x, dy = y - this.y;
    this.grip = {
      x, y, localX: dx*this.cos + dy*this.sin, localY: dy*this.cos - dx*this.sin,
      turn: 0, moving: false
    };
  }

  follow() {
    const { x, y, localX, localY } = this.grip;
    this.x = x - localX*this.cos + localY*this.sin;
    this.y = y - localX*this.sin - localY*this.cos;
  }

  pull(x, y, vx, vy) {
    const g = this.grip;
    g.x = x;
    g.y = y;
    g.moving = true;
    this.vx = vx;
    this.vy = vy;
    const torque = (g.localX * vy - g.localY * vx) / this.radius;
    g.turn = Math.tanh((torque + .22 * vx) / 850);
    this.follow();
  }

  release(vx, vy, reduced) {
    if (this.grip.moving && !reduced) {
      this.pull(this.grip.x, this.grip.y, vx, vy);
      this.spin = .3 * this.spin + 4.5 * this.grip.turn;
    } else this.stop();
    this.grip = null;
  }

  advance(dt, reduced) {
    if (reduced) {
      this.stop();
      this.angle = this.tilt;
    } else if (this.grip) {
      if (!this.grip.moving) return;
      const target = this.tilt + this.grip.turn * .27;
      this.spin += ((target-this.angle)*320 - this.spin*25)*dt;
      const decay = Math.exp(-12*dt);
      this.grip.turn *= decay;
      this.vx *= decay;
      this.vy *= decay;
    } else {
      // Sliding friction brings the photo to rest in a finite time. Faster
      // throws travel further, but air drag limits the length of the glide.
      const speed = Math.hypot(this.vx, this.vy);
      const friction = Math.max(0, 1 - dt * (2.05 + this.radius * 1.35 / (speed || 1)));
      this.vx *= friction;
      this.vy *= friction;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.spin += ((this.tilt-this.angle)*24 - this.spin*7.5)*dt;
    }
    this.spin = Math.max(-6, Math.min(6, this.spin));
    this.angle += this.spin * dt;
    if (!this.grip && Math.abs(this.angle-this.tilt) < .001 && Math.abs(this.spin) < .01) {
      this.angle = this.tilt;
      this.spin = 0;
    }
    this.cos = Math.cos(this.angle);
    this.sin = Math.sin(this.angle);
    if (this.grip) this.follow();
  }

  contain(width, height) {
    const rx = this.extent(1,0) + 5, ry = this.extent(0,1) + 5;
    const x = Math.max(rx, Math.min(width-rx, this.x));
    const y = Math.max(ry, Math.min(height-ry, this.y));
    if (!this.grip) {
      if ((this.x-x) * this.vx > 0) {
        this.spin += Math.sign(this.x-x) * this.vy / this.radius * .17;
        this.vx *= -.58;
      }
      if ((this.y-y) * this.vy > 0) {
        this.spin -= Math.sign(this.y-y) * this.vx / this.radius * .17;
        this.vy *= -.58;
      }
    }
    this.x = x;
    this.y = y;
  }
}

// Use only the end of a gesture. Moving quickly and then holding still
// should place a photo precisely, without launching it on release.
function throwVelocity(trail, now, limit) {
  const end = trail[trail.length-1];
  const idle = Math.max(0, now - end.time);
  if (idle >= 95 || trail.length < 2) return [0,0];
  const start = trail[0];
  const dx = end.x-start.x, dy = end.y-start.y;
  const distance = Math.hypot(dx,dy);
  const speed = Math.max(0, distance * 1000 / Math.max(12, end.time-start.time) - 48);
  const fade = Math.min(1, (95-idle)/65);
  const scale = Math.min(speed, limit) * fade / (distance || 1);
  return [dx*scale, dy*scale];
}

function fragmentTable(container) {
  const photos = new Map();
  const pointers = new Map();
  const dragged = new WeakSet();
  let bounds = container.getBoundingClientRect();
  let frame = 0, last = 0;

  function paint(photo, link) {
    const x = photo.x - photo.homeX, y = photo.y - photo.homeY;
    link.style.translate = `calc(-50% + ${x}px) calc(-50% + ${y}px)`;
    link.style.rotate = photo.angle + 'rad';
    link.classList.toggle('gliding', !photo.grip && Math.hypot(photo.vx,photo.vy) > 15);
  }

  function tick(now) {
    frame = 0;
    const dt = Math.max(0, Math.min(.05, (now-last) / 1000));
    last = now;
    const list = Array.from(photos.values());
    // Short steps prevent fast cards tunnelling through one another.
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let step = 0; step < steps; step++) {
      for (const p of list) {
        p.advance(dt / steps, reduceMotion.matches);
        p.contain(bounds.width, bounds.height);
      }
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) separatePhotos(list[i], list[j]);
        }
        for (const p of list) p.contain(bounds.width, bounds.height);
      }
    }
    photos.forEach(paint);
    if (list.some(p => p.grip?.moving || (!p.grip &&
      (p.vx || p.vy || p.spin || p.angle !== p.tilt)))) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function layout(link) {
    const {offsetWidth: width, offsetHeight: height, offsetLeft: x, offsetTop: y} = link;
    const tilt = parseFloat(getComputedStyle(link).getPropertyValue('--tilt')) * Math.PI / 180;
    const photo = new PaperPhoto(x, y, width, height, tilt);
    photo.homeX = x;
    photo.homeY = y;
    return photo;
  }

  function add(link) {
    if (link.parentElement !== container) return;
    link.draggable = false;
    photos.set(link, layout(link));
    wake();
  }

  function clear() {
    for (const id of pointers.keys()) finish(id, true);
    cancelAnimationFrame(frame);
    frame = 0;
    for (const link of photos.keys()) {
      link.style.removeProperty('translate');
      link.style.removeProperty('rotate');
      link.classList.remove('gliding');
    }
    photos.clear();
  }

  // Preserve relative placement on rotation. CSS still chooses the original
  // slots for photos which haven't been moved, including the mobile layout.
  new ResizeObserver(() => {
    const old = bounds;
    bounds = container.getBoundingClientRect();
    if (old.width === bounds.width && old.height === bounds.height) return;
    for (const id of pointers.keys()) finish(id, true);
    for (const [link, prev] of photos) {
      const next = layout(link);
      if (prev.moved) {
        next.x = prev.x / old.width * bounds.width;
        next.y = prev.y / old.height * bounds.height;
        next.moved = true;
      }
      photos.set(link, next);
    }
    wake();
  }).observe(container);

  container.addEventListener('dragstart', event => event.preventDefault());
  container.addEventListener('pointerdown', event => {
    const link = event.target.closest('.fragment');
    const photo = photos.get(link);
    if (!photo || photo.grip) return;
    dragged.delete(link);
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    link.setPointerCapture(event.pointerId);
    photo.grab(x,y);
    pointers.set(event.pointerId, {
      link, photo, x, y, threshold: event.pointerType === 'touch' ? 9 : 5,
      trail: [{x, y, time: event.timeStamp}]
    });
  });

  const limit = () => Math.max(bounds.width, bounds.height) * 2.35;

  function move(event) {
    const gesture = pointers.get(event.pointerId);
    if (!gesture) return;
    const {photo, link, trail, threshold} = gesture;
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    const latest = trail[trail.length-1];
    if (x === latest.x && y === latest.y) return;
    trail.push({ x, y, time: event.timeStamp });
    while (trail.length > 2 && trail[0].time < event.timeStamp - 85) trail.shift();
    if (!photo.grip.moving && Math.hypot(x-gesture.x,y-gesture.y) < threshold) return;
    photo.moved = true;
    link.classList.add('lifting');
    photo.pull(x, y, ...throwVelocity(trail, event.timeStamp, limit()));
    wake();
  }

  function finish(id, cancelled, time) {
    const gesture = pointers.get(id);
    if (!gesture) return;
    const {photo, link, trail} = gesture;
    if (photo.grip.moving || cancelled) dragged.add(link);
    const velocity = cancelled ? [0,0] : throwVelocity(trail, time, limit());
    photo.release(...velocity, cancelled || reduceMotion.matches);
    pointers.delete(id);
    link.classList.remove('lifting');
    if (link.hasPointerCapture(id)) link.releasePointerCapture(id);
    wake();
  }

  container.addEventListener('pointermove', move);
  container.addEventListener('pointerup', event => {
    move(event);
    finish(event.pointerId, false, event.timeStamp);
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    container.addEventListener(type, event => finish(event.pointerId, true));
  }
  window.addEventListener('blur', () => {
    for (const id of pointers.keys()) finish(id, true);
  });

  // Ignore the compatibility click generated after a drag. A fresh press,
  // keyboard activation or modifier-click still follows the original link.
  container.addEventListener('click', event => {
    const link = event.target.closest('.fragment');
    if (event.detail && dragged.delete(link)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  return {add, clear, get busy() { return pointers.size > 0; }};
}

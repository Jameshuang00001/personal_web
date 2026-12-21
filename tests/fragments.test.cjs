const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../js/fragments.js'), 'utf8');
const {PaperPhoto, separatePhotos, throwVelocity} = vm.runInThisContext(
  code + '\n({PaperPhoto, separatePhotos, throwVelocity})'
);

test('a flick uses the release direction, a pause cancels it and extreme speeds are capped', () => {
  const motion = [{x: 80, y: 10, time: 0}, {x: 20, y: 90, time: 50}];
  const [vx,vy] = throwVelocity(motion, 50, 1000);
  assert.equal(vx, -600);
  assert.equal(vy, 800);
  assert.deepEqual(throwVelocity(motion, 155, 1000), [0, 0]);
});

test('grabbing a corner keeps that point under the hand, even during rotation', () => {
  const p = new PaperPhoto(240, 160, 130, 150, -.13);
  p.grab(200, 130);
  p.pull(480, 260, 800, -420);
  for (let i = 0; i < 15; i++) p.advance(1/120, false);
  const {localX, localY} = p.grip;
  assert(Math.abs(p.x + p.cos*localX - p.sin*localY - 480) < .01);
  assert(Math.abs(p.y + p.sin*localX + p.cos*localY - 260) < .01);
  p.release(800, -420, false);
  p.advance(1/120, false);
  assert(p.vx > 0 && p.vy < 0);
  p.grab(p.x,p.y);
  assert.equal(p.vx, 0);
  assert.equal(p.spin, 0);
});

test('an angled impact transfers momentum and spin and separates the two photos', () => {
  const a = new PaperPhoto(145, 120, 100, 110, 0);
  const b = new PaperPhoto(226, 155, 100, 110, 0);
  a.vx = 600;
  separatePhotos(a,b);
  assert(b.vx > a.vx);
  assert(Math.abs(b.spin) > 0);
  assert(Math.abs(a.vx + b.vx - 600) < .01);
  assert(b.x - a.x >= 100);
});

test('rotated corners stay inside the stage, rebound and eventually stop', () => {
  const p = new PaperPhoto(240, 120, 110, 125, .2);
  p.vx = 1800;
  p.vy = -400;
  p.spin = 3;
  let rebound = false;
  for (let i = 0; i < 480; i++) {
    p.advance(1/120,false);
    p.contain(540,300);
    rebound ||= p.vx < 0;
    assert(p.x >= p.extent(1,0) && p.x + p.extent(1,0) <= 540);
    assert(p.y >= p.extent(0,1) && p.y + p.extent(0,1) <= 300);
  }
  assert(rebound);
  assert.equal(Math.hypot(p.vx,p.vy,p.spin), 0);
});

test('reduced motion allows direct positioning without a throw', () => {
  const p = new PaperPhoto(90,110,100,110,0);
  p.grab(90,110);
  p.pull(200,180,1000,800);
  p.release(1000,800,true);
  p.advance(1/60,true);
  assert.deepEqual([p.x,p.y,p.vx,p.vy],[200,180,0,0]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the same classic script as the browser, without a DOM or GL context.
const code = fs.readFileSync(path.join(__dirname, '../js/slime.js'), 'utf8');
const Slime = vm.runInThisContext(code + '\nSlime');

function runFor(body, seconds, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) body.advance(1 / fps);
}

function pull(seconds, fps = 60) {
  const s = new Slime();
  s.press(1, .32, 0);
  s.drag(1, .73, -.07);
  runFor(s, seconds, fps);
  s.release(1);
  return s;
}

test('an instant tap still creates a local dent and clears the contact', () => {
  const s = new Slime();
  s.press(1, 0, 0);
  s.release(1);
  runFor(s, .12);
  const center = s.pick(0, 0).node;
  assert(s.u[center * 3 + 2] < -.025);
  assert.equal(s.grips.size, 0);
});

test('a sustained pull lasts longer than a tug, with a slow tail that settles', () => {
  const short = pull(.2), long = pull(1.2);
  runFor(short, .5);
  runFor(long, .5);
  const peak = s => Math.max(...s.u);
  assert(peak(long) > .08 && peak(long) < .32);
  assert(peak(long) > 1.25 * peak(short));
  runFor(long, 1.5);
  assert(peak(long) < .07);
  runFor(long, 8);
  assert.equal(long.active, false);
  assert.equal(peak(long), 0);
});

test('fixed steps give equivalent results at 30, 60 and 120 fps', () => {
  const values = [30, 60, 120].map(fps => {
    const s = pull(1, fps);
    runFor(s, .5, fps);
    return Math.max(...s.u);
  });
  assert(Math.max(...values) - Math.min(...values) < .003);
});

test('overlapping contacts, direction changes and cancellation remain stable', () => {
  const s = new Slime();
  s.press(1, 0, 0);
  s.press(2, 0, 0);
  for (let i = 0; i < 100; i++) {
    s.drag(1, Math.sin(i * .16), .38 * Math.cos(i * .21));
    s.drag(2, -Math.sin(i * .16), .38 * Math.cos(i * .21));
    s.advance(1 / 60);
    assert(s.u.every(x => Number.isFinite(x) && Math.abs(x) < 1));
  }
  s.release(1, true);
  s.release(2, true);
  runFor(s, 10);
  assert.equal(s.active, false);
});

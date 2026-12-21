(() => {
  const button = document.getElementById('squeeze');
  const image = document.getElementById('gel-image');
  const canvas = document.getElementById('gel-surface');
  const stars = document.querySelector('.stars');
  const progress = document.getElementById('progress');
  const pieces = document.querySelector('.fragments');
  const table = fragmentTable(pieces);
  const reset = document.getElementById('reset');
  const sound = document.getElementById('sound');
  const groupSize = 6;
  let count = 0;
  let gel, audio;

  function loadGel() {
    try {
      gel = createGel(button, canvas, image);
    } catch (error) {
      console.warn('Using the static gel artwork.', error);
    }
  }
  if (image.complete && image.naturalWidth) loadGel();
  else image.addEventListener('load', loadGel, { once: true });

  // Sound stays off until explicitly enabled. No audio files or autoplay.
  function pop() {
    if (!audio || sound.getAttribute('aria-pressed') !== 'true') return;
    const t = audio.currentTime;
    const note = audio.createOscillator(), level = audio.createGain();
    const pitch = 250 + 26 * (count % groupSize);
    note.frequency.setValueAtTime(pitch, t);
    note.frequency.exponentialRampToValueAtTime(pitch * 2.6, t + .075);
    level.gain.setValueAtTime(.001, t);
    level.gain.exponentialRampToValueAtTime(.12, t + .012);
    level.gain.exponentialRampToValueAtTime(.001, t + .15);
    note.connect(level).connect(audio.destination);
    note.start(t);
    note.stop(t + .16);
  }
  sound.hidden = !window.AudioContext;
  sound.addEventListener('click', () => {
    const on = sound.getAttribute('aria-pressed') !== 'true';
    sound.setAttribute('aria-pressed', String(on));
    sound.lastElementChild.textContent = on ? 'Sound on' : 'Sound off';
    if (on) {
      audio ??= new AudioContext();
      audio.resume();
      pop();
    }
  });

  function update() {
    reset.hidden = !count;
    document.body.classList.toggle('discovered', count > 0);
    const start = Math.floor(Math.max(0, count - 1) / groupSize) * groupSize;
    const size = Math.min(groupSize, projects.length - start);
    if (stars.childElementCount !== size) {
      stars.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 1.7 15.1 8.4 22.4 9.2 17 14.3 18.4 21.6 12 18 5.6 21.6 7 14.3 1.6 9.2 8.9 8.4Z"/></svg>`.repeat(size);
    }
    [...stars.children].forEach((star, i) => star.classList.toggle('found', start + i < count));
    progress.textContent = twoDigits(count) + ' / ' + twoDigits(projects.length);
    progress.setAttribute('aria-label', count + ' of ' + projects.length + ' projects revealed');
    button.setAttribute('aria-label', count === projects.length && projects.length <= groupSize
      ? 'All projects revealed. Squeeze again to shuffle the fragments.'
      : 'Squeeze the slime to reveal a project');
  }

  function fly(piece, frames, timing) {
    // A flying scrap can pass under the fingertip during rapid squeezes.
    // Only enable its link once it has landed.
    piece.inert = true;
    const flight = piece.animate(frames, timing);
    flight.onfinish = flight.oncancel = () => {
      piece.inert = false;
      table.add(piece);
    };
  }

  function drop(piece) {
    if (reduceMotion.matches) return table.add(piece);
    const from = button.getBoundingClientRect(), to = piece.getBoundingClientRect();
    const x = (from.left + from.right - to.left - to.right) / 2;
    const y = (from.top + from.bottom - to.top - to.bottom) / 2;
    const side = x < 0 ? 1 : -1;
    const h = Math.min(innerHeight * .1, 90);
    // Translate in screen axes, keeping rotation local to the scrap.
    const pose = (u, v, spin, scale, offset) => ({
      translate: `calc(-50% + ${u}px) calc(-50% + ${v}px)`,
      transform: `rotate(${spin * side}deg) scale(${scale})`, offset
    });
    fly(piece, [
      pose(x * .84, y * .92, -42, .1, 0),
      pose(x * .54, y * .78 - h, 12, .74, .28),
      pose(x * .17, y * .37 - h * .7, 20, 1.03, .56),
      pose(0, 4, -3, .98, .8),
      pose(0, -5, 1.5, 1.01, .9),
      pose(0, 0, 0, 1, 1)
    ], { duration: 660, easing: 'cubic-bezier(.25,.52,.5,1)' });
  }

  function shuffle() {
    if (table.busy || !pieces.childElementCount || pieces.querySelector('[inert]')) return;
    const before = [...pieces.children].map(el => [el, el.getBoundingClientRect()]);
    table.clear();
    pieces.append(pieces.firstElementChild);
    if (reduceMotion.matches) return [...pieces.children].forEach(table.add);
    for (const [el, prev] of before) {
      const rect = el.getBoundingClientRect();
      const delta = `calc(-50% + ${prev.x - rect.x}px) calc(-50% + ${prev.y - rect.y}px)`;
      fly(el, [{translate: delta}, {translate: '-50% -50%'}], {duration: 470, easing: 'ease-out'});
    }
  }

  function reveal() {
    pop();
    if (count === projects.length) {
      if (projects.length <= groupSize) return shuffle();
      restore(0);
    }
    if (count % groupSize === 0) {
      table.clear();
      pieces.replaceChildren();
    }
    const piece = projectLink(count, 'fragment');
    pieces.append(piece);
    count++;
    history.replaceState({...history.state, revealed: count}, '');
    update();
    drop(piece);
  }

  function restore(total) {
    table.clear();
    count = Math.min(total, projects.length);
    pieces.replaceChildren();
    const start = Math.floor(Math.max(0, count - 1) / groupSize) * groupSize;
    for (let i = start; i < count; i++) {
      const piece = projectLink(i, 'fragment');
      pieces.append(piece);
      table.add(piece);
    }
    update();
  }
  reset.addEventListener('click', () => {
    history.replaceState({...history.state, revealed: 0}, '');
    restore(0);
    button.focus({ preventScroll: true });
  });
  restore(history.state?.revealed || 0);

  // Undo the seven-degree stage tilt before mapping the pointer onto the mesh.
  function position(event) {
    const box = button.getBoundingClientRect();
    const x = (event.clientX - box.left - box.width / 2) / button.offsetWidth;
    const y = (event.clientY - box.top - box.height / 2) / button.offsetWidth;
    const angle = 7 * Math.PI / 180;
    return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
  }
  const stage = document.querySelector('.stage');
  const contacts = new Map();
  let keyRelease;
  const live = () => button.classList.contains('live');
  function updateHand() {
    document.body.classList.toggle('pressed', contacts.size > 0 || !!keyRelease);
  }
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || contacts.size >= 2 || event.target.closest('a')) return;
    const [x,y] = position(event);
    // Include pulled lobes outside the resting button, but not empty corners.
    if (live() ? !gel.hits(x,y) : !button.contains(event.target)) return;
    const id = event.pointerId;
    button.setPointerCapture(id);
    contacts.set(id, { x: event.clientX, y: event.clientY, moved: false });
    if (contacts.size > 1) contacts.forEach(contact => { contact.moved = true; });
    if (live()) gel.press(id, x, y);
    updateHand();
  });
  stage.addEventListener('pointermove', event => {
    const contact = contacts.get(event.pointerId);
    if (!contact) {
      if (table.busy) return;
      if (live() && !contacts.size && event.pointerType === 'mouse') {
        const [x,y] = position(event);
        if (Math.abs(x) < .53 && Math.abs(y) < .43) gel.hover(x,y);
        else gel.hover(0,0);
      }
      return;
    }
    const threshold = event.pointerType === 'touch' ? 11 : 7;
    if (Math.hypot(event.clientX - contact.x, event.clientY - contact.y) > threshold) contact.moved = true;
    if (live()) gel.drag(event.pointerId, ...position(event));
  });
  stage.addEventListener('pointerleave', () => gel?.hover(0,0));
  function endContact(id, cancelled) {
    const contact = contacts.get(id);
    if (!contact) return;
    contacts.delete(id);
    gel?.release(id, cancelled);
    updateHand();
    if (!cancelled && !contact.moved) reveal();
  }
  button.addEventListener('pointerup', event => endContact(event.pointerId, false));
  button.addEventListener('pointercancel', event => endContact(event.pointerId, true));
  button.addEventListener('lostpointercapture', event => endContact(event.pointerId, true));
  window.addEventListener('blur', () => {
    for (const id of contacts.keys()) endContact(id, true);
  });
  button.addEventListener('click', event => {
    if (event.detail !== 0 || contacts.size) return; // keyboard and assistive technologies
    clearTimeout(keyRelease);
    if (live()) gel.press('key', 0, 0);
    keyRelease = setTimeout(() => {
      gel?.release('key');
      keyRelease = null;
      updateHand();
    }, 115);
    updateHand();
    reveal();
  });
})();

// Doorways are in the native coordinate spaces of the two paintings.
// Each box is [left, crest, right, floor]. Its full area can be tapped.
(() => {
  const paintings = {
    wide: {
      width: 1672, height: 941,
      doors: [
        [535, 355, 729, 536], [734, 327, 947, 536], [952, 355, 1150, 536],
        [487, 545, 721, 733], [725, 540, 954, 733], [960, 545, 1193, 733]
      ],
      lights: [[532,221],[1092,222],[837,49],[729,177],[468,290],[1130,629],
               [607,492],[825,419],[414,862],[498,808],[774,884],[1148,837],
               [1369,865],[1279,792],[254,815],[851,571],[1074,436],[962,797]]
    },
    tall: {
      width: 910, height: 1727,
      doors: [
        [188,545,452,799],[462,545,723,799],[184,807,451,1045],
        [464,807,727,1045],[180,1055,449,1331],[464,1055,730,1331]
      ],
      lights: [[185,325],[454,203],[654,321],[328,683],[664,653],[302,1146],
               [360,934],[570,1200],[634,963],[576,1540],[240,1523],[365,1488],
               [442,1631],[655,1474],[142,1457]]
    }
  };
  const world = document.querySelector('.world');
  const list = document.querySelector('.rooms');
  const lightLayer = document.querySelector('.lights');
  const hint = document.querySelector('.invitation span');
  const portrait = matchMedia(document.querySelector('picture source').media);
  const count = Math.min(paintings.wide.doors.length, projects.length);
  const storageKey = 'jaimee.castle.visited.v1';
  const seen = new Set();
  let hovered, focused;

  function loadProgress() {
    try {
      for (const id of JSON.parse(sessionStorage.getItem(storageKey) || '[]')) seen.add(id);
    } catch { /* Continue in memory in private or file-only browsing. */ }
  }

  function showHint() {
    const active = hovered || focused;
    let label = 'Choose a room';
    if (active) label = active.dataset.project;
    else if (seenCount()) label = seenCount() === count ? 'All rooms visited' : seenCount() + ' of ' + count + ' visited';
    hint.textContent = label;
    hint.classList.toggle('compact', label.length > 15);
  }

  function seenCount() {
    return projects.slice(0,count).filter(project => seen.has(project.id)).length;
  }

  function updateProgress() {
    [...list.children].forEach((door,i) => {
      const visited = seen.has(projects[i].id);
      door.classList.toggle('visited', visited);
      door.setAttribute('aria-label', 'Room ' + (i + 1) + ', ' + projects[i].title + (visited ? ', visited' : ''));
    });
    showHint();
  }

  function enter(id) {
    const i = projects.findIndex(project => project.id === id);
    if (i < 0 || i >= count) return;
    hovered = focused = null;
    const rooms = list.children;
    world.style.transformOrigin = rooms[i].dataset.origin;
    seen.add(id);
    try { sessionStorage.setItem(storageKey, JSON.stringify([...seen])); } catch {}
    updateProgress();
  }

  for (const [i, project] of projects.slice(0,count).entries()) {
    const door = document.createElement('a');
    door.href = '#' + project.id;
    door.className = 'room';
    door.dataset.project = project.title;
    door.setAttribute('aria-haspopup', 'dialog');
    const badge = createLabel('span', String(i+1), 'seal');
    badge.setAttribute('aria-hidden', 'true');
    door.append(badge);
    door.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      hovered = door;
      showHint();
    });
    door.addEventListener('pointerleave', () => { hovered = null; showHint(); });
    door.addEventListener('focus', () => {
      if (door.matches(':focus-visible')) focused = door;
      showHint();
    });
    door.addEventListener('blur', () => { focused = null; showHint(); });
    list.append(door);
  }

  function layout() {
    const {doors, width, height, lights} = portrait.matches ? paintings.tall : paintings.wide;
    const x = pixels => (100*pixels/width) + '%';
    const y = pixels => (100*pixels/height) + '%';
    [...list.children].forEach((link, i) => {
      const [l,t,r,b] = doors[i];
      Object.assign(link.style, {left:x(l), top:y(t), width:x(r-l), height:y(b-t)});
      link.dataset.origin = x((r+l)/2) + ' ' + y((t+b)/2);
    });
    lightLayer.replaceChildren(...lights.map(([u,v],i) => {
      const light = document.createElement('i');
      Object.assign(light.style, {
        left:x(u), top:y(v), animationDelay: -i * 1.73 + 's',
        animationDuration: 3.7 + (i % 5) * .43 + 's'
      });
      return light;
    }));
  }

  layout();
  portrait.addEventListener('change', layout);
  loadProgress();
  updateProgress();
  enter(location.hash.slice(1));
  document.addEventListener('project:open', event => enter(event.detail));
  window.addEventListener('pageshow', () => { loadProgress(); updateProgress(); });
})();

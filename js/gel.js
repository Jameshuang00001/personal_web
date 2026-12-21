// A shallow 3D gel surface with the photographic texture as baked detail.
// Positions use the unrotated object's width as one unit, with y pointing down.
function createGel(button, canvas, image) {
  if (location.protocol === 'file:' || reduceMotion.matches) return;
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false });
  if (!gl) return;

  const vertex = `#version 300 es
    in vec3 point;
    uniform vec2 hit;
    uniform vec2 pull;
    uniform vec2 tilt;
    uniform float pressure;
    uniform float time;
    out vec2 uv;
    out vec3 surface;
    void main() {
      vec3 p = point;
      uv = p.xy / vec2(1., .8) + .5;
      vec2 d = p.xy - hit;
      float weight = exp(-13. * dot(d,d));
      float dent = exp(-39. * dot(d,d));
      // A small dent at the contact point displaces gel into a raised rim.
      p.z += pressure * (.065 * weight - .17 * dent);
      p.xy += pressure * d * (.21 * dent - .35 * weight);
      p.xy *= vec2(1. - .135 * pressure, 1. + .081 * pressure);
      p.xy += pull * (.24 + .84 * weight);
      p.z += .009 * sin(time * 1.45 + 8. * p.x) * cos(time + 7. * p.y);
      p.xy *= 1. + .009 * vec2(sin(1.68 * time + p.y*7.), cos(1.8 * time + p.x*5.));
      // Rotate around both axes through the soft body's centre.
      vec2 angle = tilt + .029 * vec2(sin(time * .73), cos(time * .9));
      vec2 c = cos(angle), s = sin(angle);
      p.z -= .10;
      p.xz = mat2(c.x, -s.x, s.x, c.x) * p.xz;
      p.yz = mat2(c.y, -s.y, s.y, c.y) * p.yz;
      p.z += .10;
      surface = p;
      p.y += .012 * sin(time * 1.83);
      gl_Position = vec4(p.xy * vec2(2./1.38, -2./1.18), -p.z, 1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D detail;
    uniform float pressure;
    in vec2 uv;
    in vec3 surface;
    out vec4 color;
    void main() {
      vec4 texel = texture(detail, uv);
      vec3 normal = normalize(cross(dFdy(surface), dFdx(surface)));
      vec3 r = reflect(vec3(0.,0.,-1.), normal);
      // Softbox reflections travel across the curved surface as it yields.
      float soft = max(0., dot(r, normalize(vec3(-.6,-.72,.6))));
      float edge = max(0., dot(r, normalize(vec3(.6,.32,.73))));
      float light = (.055 + .13 * abs(pressure)) * pow(soft, 8.)
                  + .30 * pow(soft, 90.) + .13 * pow(edge, 115.);
      vec3 rgb = mix(texel.rgb, vec3(1.,.98,.99), light);
      color = vec4(rgb * texel.a, texel.a);
    }`;

  const program = gl.createProgram();
  function compile(src, kind) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  compile(vertex, gl.VERTEX_SHADER);
  compile(fragment, gl.FRAGMENT_SHADER);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  // Ellipsoids fitted to the lobes, joined with a smooth maximum.
  const lobes = [
    [0, 0, .47, .36, .21], [-.27, -.16, .201, .182, .183],
    [.054, -.238, .169, .15, .15], [.3, -.13, .185, .186, .184],
    [.29, .11, .205, .19, .192], [.138, .237, .195, .139, .142],
    [-.29, .135, .211, .17, .19], [-.328, .255, .091, .092, .10],
    [-.054, .32, .058, .07, .074], [.344, .248, .064, .075, .08]
  ];
  const vertices = [], triangles = [];
  const columns = 144, rows = 116;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const x = i / columns - .5, y = (j / rows - .5) * .8;
      let z2 = 0;
      for (const [cx, cy, rx, ry, rz] of lobes) {
        const h = rz ** 2 * (1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2);
        const blend = Math.max(0, .008 - Math.abs(z2 - h));
        z2 = Math.max(h, z2) + blend * blend / .032;
      }
      vertices.push(x, y, Math.sqrt(z2));
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i, b = a + columns + 1;
        triangles.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const point = gl.getAttribLocation(program, 'point');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  gl.vertexAttribPointer(point, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(point);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  const locationOf = name => gl.getUniformLocation(program, name);
  const hit = locationOf('hit'), drag = locationOf('pull'), tilt = locationOf('tilt');
  const pressure = locationOf('pressure'), time = locationOf('time');

  let px = 0, py = 0, tx = 0, ty = 0, dx = 0, dy = 0;
  const spring = () => ({ value: 0, speed: 0 });
  const squeeze = spring(), pullX = spring(), pullY = spring();
  let held = false, releaseAt = 0, frame = 0, last = 0;
  function step(state, target, dt) {
    state.speed += (640 * (target - state.value) - 31 * state.speed) * dt;
    state.value += state.speed * dt;
    return state.value;
  }
  function render(now) {
    const dt = Math.min(.024, (now - last) / 1000);
    last = now;
    const target = held || now < releaseAt ? 1 : 0;
    tx += (px - tx) * dt * 8;
    ty += (py - ty) * dt * 8;
    gl.uniform2f(tilt, tx * .3, ty * .3);
    gl.uniform2f(drag, step(pullX, dx, dt), step(pullY, dy, dt));
    gl.uniform1f(pressure, step(squeeze, target, dt));
    gl.uniform1f(time, now * .001);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    frame = requestAnimationFrame(render);
  }
  function toggle() {
    cancelAnimationFrame(frame);
    const enabled = !reduceMotion.matches && !gl.isContextLost();
    if (enabled && !document.hidden && !document.querySelector('dialog[open]')) render(performance.now());
    button.classList.toggle('live', enabled);
  }
  function resize() {
    const width = Math.round(Math.min(1840, canvas.clientWidth * Math.min(2, Math.max(1.6, devicePixelRatio))));
    canvas.width = width;
    canvas.height = Math.round(width * 1.18 / 1.38);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  new MutationObserver(toggle).observe(document.querySelector('dialog'), { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', toggle);
  reduceMotion.addEventListener('change', toggle);
  canvas.addEventListener('webglcontextlost', toggle);
  toggle();
  return {
    hover(x, y) { px = x; py = y; },
    press(x, y) {
      gl.uniform2f(hit, x, y);
      held = true;
      releaseAt = performance.now() + 125;
    },
    drag(x, y) { dx = x; dy = y; },
    release() { held = false; dx = dy = 0; }
  };
}

// A shallow 3D gel surface with the photographic texture as baked detail.
// Positions use the unrotated object's width as one unit, with y pointing down.
function createGel(button, canvas, image) {
  if (location.protocol === 'file:' && !image.src.startsWith('data:')) return;
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: true });
  if (!gl) return;

  const body = new Slime();
  const vertex = `#version 300 es
    in vec3 point;
    uniform sampler2D motion;
    uniform vec2 tilt;
    uniform float time;
    out vec2 uv;
    out vec3 surface;
    out float strain;

    // Cubic B-spline reconstruction using four bilinear lattice samples.
    vec3 offsetAt(vec2 xy) {
      vec2 size = vec2(textureSize(motion,0));
      vec2 grid = xy * (size - 1.);
      vec2 f = fract(grid), g = 1. - f;
      vec2 base = floor(grid) + .5;
      vec2 w0 = g*g*g / 6.;
      vec2 w1 = (4. - 6.*f*f + 3.*f*f*f) / 6.;
      vec2 w3 = f*f*f / 6.;
      vec2 w2 = 1. - w0 - w1 - w3;
      vec2 lo = (base - w0 / (w0 + w1)) / size;
      vec2 hi = (base + 1. + w3 / (w2 + w3)) / size;
      vec2 w = w2 + w3;
      vec3 a = mix(texture(motion, lo).xyz, texture(motion, vec2(hi.x,lo.y)).xyz,w.x);
      vec3 b = mix(texture(motion, vec2(lo.x,hi.y)).xyz, texture(motion, hi).xyz,w.x);
      return mix(a,b,w.y);
    }

    void main() {
      vec3 p = point;
      uv = p.xy / vec2(1., .8) + .5;
      vec3 d = offsetAt(uv);
      vec2 dx = vec2(1.,0.) + (offsetAt(uv + vec2(.01,0.)).xy - d.xy) / .01;
      vec2 dy = vec2(0.,1.) + (offsetAt(uv + vec2(0.,.0125)).xy - d.xy) / .01;
      // A pulled region gets thinner, while the compressed shoulder swells.
      float area = clamp(dx.x * dy.y - dx.y * dy.x, .38, 4.);
      p.z *= mix(1.,inversesqrt(area),.46);
      p += d;
      strain = clamp(length(d) * 3. + abs(area - 1.) * .65,0.,1.);
      p.z += .007 * sin(time * 1.45 + 8. * p.x) * cos(time + 7. * p.y);
      p.xy *= 1. + .006 * vec2(sin(1.68 * time + p.y*7.), cos(1.8 * time + p.x*5.));
      vec2 angle = tilt + .022 * vec2(sin(time * .73), cos(time * .9));
      vec2 c = cos(angle), s = sin(angle);
      p.z -= .10;
      p.xz = mat2(c.x, -s.x, s.x, c.x) * p.xz;
      p.yz = mat2(c.y, -s.y, s.y, c.y) * p.yz;
      p.z += .10;
      surface = p;
      p.y += .009 * sin(time * 1.83);
      gl_Position = vec4(p.xy * vec2(2./2.4, -2./2.24), -p.z, 1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D detail;
    in vec2 uv;
    in vec3 surface;
    in float strain;
    out vec4 color;
    void main() {
      vec4 texel = texture(detail, uv);
      if (texel.a < .005) discard;
      vec3 normal = normalize(cross(dFdy(surface), dFdx(surface)));
      vec3 r = reflect(vec3(0.,0.,-1.), normal);
      float soft = max(0., dot(r, normalize(vec3(-.6,-.72,.6))));
      float edge = max(0., dot(r, normalize(vec3(.6,.32,.73))));
      float light = (.05 + .18 * strain) * pow(soft, 8.)
                  + .32 * pow(soft, 90.) + .14 * pow(edge, 115.);
      float shade = 1. - strain * (.14 * (1. - normal.z) + .055 * normal.y);
      vec3 rgb = mix(texel.rgb * shade, vec3(1.,.98,.99), light);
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
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB16F, body.width, body.height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'motion'), 1);
  const tilt = gl.getUniformLocation(program, 'tilt');
  const time = gl.getUniformLocation(program, 'time');
  const shadow = document.querySelector('.shadow');
  const glints = Array.from(button.querySelectorAll('.glint'));
  const markers = [[.18,.19],[.82,.58]].map(([x,y]) =>
    3 * (Math.round(y*(body.height-1))*body.width + Math.round(x*(body.width-1))));

  // Exclude the transparent perimeter when picking the current surface.
  const lookup = document.createElement('canvas');
  lookup.width = body.width;
  lookup.height = body.height;
  const context = lookup.getContext('2d');
  context.drawImage(image, 0, 0, body.width, body.height);
  const pixels = context.getImageData(0, 0, body.width, body.height).data;
  body.mask = new Uint8Array(body.layer);
  for (let i = 0; i < body.layer; i++) body.mask[i] = pixels[i*4 + 3] > 72;

  function upload() {
    const {u, layer} = body;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, body.width, body.height, gl.RGB, gl.FLOAT, u);
    let x = 0, y = 0, stretch = 0, extent = 0;
    for (let i = 0; i < layer; i++) {
      extent = Math.max(extent, Math.abs(u[3*i]), Math.abs(u[3*i+1]));
      x += u[3*i];
      y += u[3*i+1];
      stretch += u[3*i] * ((i % body.width) * body.spacing - .5);
    }
    document.body.classList.toggle('stretched', extent > .07);
    shadow.style.translate = (x/layer*112) + '% ' + (y/layer*245) + '%';
    shadow.style.scale = String(1 + stretch/layer*3.4);
    glints.forEach((glint,i) => {
      const j = markers[i];
      glint.style.translate = (u[j]*1250) + '% ' + (u[j+1]*1250) + '%';
    });
  }

  let px = 0, py = 0, tx = 0, ty = 0, frame = 0, last = 0;
  function render(now) {
    const dt = Math.min(.067, Math.max(0, (now - last) / 1000));
    last = now;
    if (body.active) {
      body.advance(dt);
      upload();
    }
    tx += (px - tx) * dt * 8;
    ty += (py - ty) * dt * 8;
    gl.uniform2f(tilt, tx * .17, ty * .17);
    gl.uniform1f(time, now * .001);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    frame = requestAnimationFrame(render);
  }
  function toggle() {
    cancelAnimationFrame(frame);
    const enabled = !reduceMotion.matches && !gl.isContextLost();
    if (!enabled) document.body.classList.remove('stretched');
    if (enabled && !document.hidden && !document.querySelector('dialog[open]')) render(performance.now());
    button.classList.toggle('live', enabled);
  }
  function resize() {
    const width = Math.round(Math.min(2310, canvas.clientWidth * Math.min(2, Math.max(1.25, devicePixelRatio))));
    if (width === canvas.width) return;
    canvas.width = width;
    canvas.height = Math.round(width * 2.24 / 2.4);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  gl.enable(gl.DEPTH_TEST);
  resize();
  upload();
  new ResizeObserver(resize).observe(canvas);
  new MutationObserver(toggle).observe(document.querySelector('dialog'), { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', toggle);
  reduceMotion.addEventListener('change', toggle);
  canvas.addEventListener('webglcontextlost', toggle);
  toggle();
  return {
    hover(x, y) { px = x; py = y; },
    hits(x, y) { return body.pick(x, y).distance < .052; },
    press(id, x, y) { px = py = 0; body.press(id, x, y); },
    drag(id, x, y) { body.drag(id, x, y); },
    release(id, cancel) { body.release(id, cancel); }
  };
}

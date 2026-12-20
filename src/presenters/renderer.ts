function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Impossible de créer le shader WebGL.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
    const reason = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Échec de compilation du shader WebGL : ${reason}`);
  }
  return shader;
}

function setupVideoQuad(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) throw new Error('Impossible de créer le programme WebGL.');
  const vertex = compileShader(
    gl,
    gl.VERTEX_SHADER,
    `
    attribute vec2 position;
    varying mediump vec2 uv;
    void main() {
      uv = vec2(position.x, -position.y) * 0.5 + 0.5;
      gl_Position = vec4(position, 0.0, 1.0);
    }`,
  );
  const fragment = compileShader(
    gl,
    gl.FRAGMENT_SHADER,
    `
    precision highp float;
    varying mediump vec2 uv;
    uniform sampler2D frame;
    uniform float grain;
    // The demo stores a smooth density field. Reconstruct the dots at
    // display resolution so the video codec never has to encode noise.
    float speckle(vec2 p) {
      vec3 h = fract(vec3(p.xyx) * vec3(0.1031,0.1030,0.0973));
      h += dot(h,h.yzx + 33.33);
      return fract((h.x + h.y)*h.z);
    }
    void main() {
      vec4 color = texture2D(frame, uv);
      if (grain >= 0.0) {
        float n = speckle(floor(gl_FragCoord.xy)+grain);
        float value = max(0., color.r - .005);
        float brightness = smoothstep(0.0, .052, value * 1.055 - pow(n,1.38));
        color.rgb = vec3(mix(value * .2, .30 + value * .5 + .55 * fract(15.7*n), brightness));
      }
      gl_FragColor = color;
    }`,
  );
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    throw new Error(`Échec de liaison du programme WebGL : ${gl.getProgramInfoLog(program)}`);
  }
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  if (!buffer || !texture) throw new Error('Mémoire WebGL insuffisante pour la vidéo.');
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const corners = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.clearColor(0, 0, 0, 1);
  return gl.getUniformLocation(program, 'grain');
}

export function createRenderer(canvas: HTMLCanvasElement, movie: HTMLVideoElement) {
  const context = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });
  if (!context) throw new Error('WebGL est indisponible dans ce navigateur.');
  const gl = context;
  const grain = setupVideoQuad(gl);

  let textureWidth = 0;
  let textureHeight = 0;
  let lastTime = -1;
  let pixelRatio = 0;
  let resized = true;
  let frameReady = true;

  new ResizeObserver(() => {
    resized = true;
  }).observe(canvas);
  for (const event of ['loadeddata', 'seeked', 'pause', 'resize']) {
    movie.addEventListener(event, () => {
      frameReady = true;
    });
  }
  const hasVideoCallback = typeof movie.requestVideoFrameCallback === 'function';
  if (hasVideoCallback) {
    function onFrame() {
      frameReady = true;
      movie.requestVideoFrameCallback(onFrame);
    }
    movie.requestVideoFrameCallback(onFrame);
  }

  return function render() {
    if (movie.readyState < 2 || !movie.videoWidth || !movie.videoHeight) return;
    if (!hasVideoCallback && lastTime !== movie.currentTime) frameReady = true;
    const ratio = Math.min(window.devicePixelRatio, 2);
    if (!frameReady && !resized && ratio === pixelRatio) return;

    // A resizable viewport can reuse the last decoded frame, even when paused.
    if (resized || ratio !== pixelRatio) {
      pixelRatio = ratio;
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      resized = false;
    }
    if (frameReady) {
      if (textureWidth !== movie.videoWidth || textureHeight !== movie.videoHeight) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, movie);
        textureWidth = movie.videoWidth;
        textureHeight = movie.videoHeight;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, movie);
      }
      lastTime = movie.currentTime;
      frameReady = false;
    }

    // Only crop the abstract demo on narrow displays. Always preserve the artist’s entire frame.
    const scale = movie.hasAttribute('data-demo')
      ? Math.min(
          canvas.height / textureHeight,
          Math.max(canvas.width / textureWidth, (canvas.height * 0.72) / textureHeight),
        )
      : Math.min(canvas.width / textureWidth, canvas.height / textureHeight);
    const width = Math.round(textureWidth * scale);
    const height = Math.round(textureHeight * scale);
    gl.viewport((canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(grain, movie.hasAttribute('data-demo') ? Math.floor(lastTime * 24) : -1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

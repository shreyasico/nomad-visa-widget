(function () {
  "use strict";

  const VERT = `
    attribute vec2 a_position;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  const FRAG = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_dark;

    float bayer8(vec2 p) {
      ivec2 i = ivec2(mod(p, 8.0));
      int idx = i.x + i.y * 8;
      float m[64];
      m[0]=0.0;  m[1]=32.0; m[2]=8.0;  m[3]=40.0; m[4]=2.0;  m[5]=34.0; m[6]=10.0; m[7]=42.0;
      m[8]=48.0; m[9]=16.0; m[10]=56.0;m[11]=24.0;m[12]=50.0;m[13]=18.0;m[14]=58.0;m[15]=26.0;
      m[16]=12.0;m[17]=44.0;m[18]=4.0; m[19]=36.0;m[20]=14.0;m[21]=46.0;m[22]=6.0; m[23]=38.0;
      m[24]=60.0;m[25]=28.0;m[26]=52.0;m[27]=20.0;m[28]=62.0;m[29]=30.0;m[30]=54.0;m[31]=22.0;
      m[32]=3.0; m[33]=35.0;m[34]=11.0;m[35]=43.0;m[36]=1.0; m[37]=33.0;m[38]=9.0; m[39]=41.0;
      m[40]=51.0;m[41]=19.0;m[42]=59.0;m[43]=27.0;m[44]=49.0;m[45]=17.0;m[46]=57.0;m[47]=25.0;
      m[48]=15.0;m[49]=47.0;m[50]=7.0; m[51]=39.0;m[52]=13.0;m[53]=45.0;m[54]=5.0; m[55]=37.0;
      m[56]=63.0;m[57]=31.0;m[58]=55.0;m[59]=23.0;m[60]=61.0;m[61]=29.0;m[62]=53.0;m[63]=21.0;

      float val = 0.0;
      for (int k = 0; k < 64; k++) {
        if (k == idx) { val = m[k]; break; }
      }
      return val / 64.0;
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution;
      float t = u_time * 0.08;

      vec2 p1 = uv * 2.0 + vec2(t * 0.7, t * 0.5);
      vec2 p2 = uv * 1.5 + vec2(-t * 0.6, t * 0.4);
      vec2 p3 = uv * 3.0 + vec2(t * 0.3, -t * 0.8);

      float n1 = fbm(p1);
      float n2 = fbm(p2 + 3.5);
      float n3 = fbm(p3 + 7.1);

      vec3 coral   = vec3(1.0, 0.22, 0.36);
      vec3 amber   = vec3(1.0, 0.71, 0.0);
      vec3 teal    = vec3(0.0, 0.65, 0.6);
      vec3 soft    = vec3(0.94, 0.91, 0.98);

      vec3 color = mix(coral, amber, n1);
      color = mix(color, teal, n2 * 0.6);
      color = mix(color, soft, n3 * 0.4);

      float lightAlpha = 0.45;
      float darkAlpha  = 0.5;
      float alpha = mix(lightAlpha, darkAlpha, u_dark);

      vec3 bg = mix(vec3(1.0), vec3(0.067), u_dark);
      color = mix(bg, color, alpha);

      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      float threshold = bayer8(gl_FragCoord.xy);

      float ditherScale = mix(0.18, 0.22, u_dark);
      float dithered = step(threshold, luma + ditherScale * (noise(gl_FragCoord.xy * 0.3 + u_time * 0.5) - 0.5));

      vec3 finalColor = color + (dithered - 0.5) * ditherScale * 1.5;

      gl_FragColor = vec4(finalColor, 1.0);
    }
  `;

  let canvas, gl, program, startTime, animId;
  let uResolution, uTime, uDark;

  function createShader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  function init() {
    canvas = document.getElementById("webgl-bg");
    if (!canvas) return;

    gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) return;

    const vs = createShader(gl, gl.VERTEX_SHADER, VERT);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;

    program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 1, -1, -1, 1,
      -1, 1, 1, -1, 1, 1
    ]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    uResolution = gl.getUniformLocation(program, "u_resolution");
    uTime = gl.getUniformLocation(program, "u_time");
    uDark = gl.getUniformLocation(program, "u_dark");

    startTime = performance.now();
    resize();
    window.addEventListener("resize", resize);

    const observer = new MutationObserver(function () {
      render();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    loop();
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function render() {
    if (!gl) return;
    const dark = document.documentElement.dataset.theme === "dark" ? 1.0 : 0.0;
    gl.useProgram(program);
    gl.uniform2f(uResolution, canvas.width, canvas.height);
    gl.uniform1f(uTime, (performance.now() - startTime) / 1000);
    gl.uniform1f(uDark, dark);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function loop() {
    render();
    animId = requestAnimationFrame(loop);
  }

  document.addEventListener("DOMContentLoaded", init);
})();

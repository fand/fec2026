import { backdrops } from './backdrops.mjs';

// Palette colors and core emission are shared by the renderer and preview selector.
export const STREAM_PALETTES = {
  'soft-signal': { label: 'Soft Signal', colors: ['#7894b3', '#7f9fa5', '#928fa9', '#a095a5'], glow: .45 },
  'blue-slate': { label: 'Blue Slate', colors: ['#758ca8', '#829ab1', '#819ba5', '#8d94aa'], glow: .4 },
  mineral: { label: 'Mineral', colors: ['#7a929e', '#869e98', '#919b91', '#8a92a3'], glow: .4 },
  signal: { label: 'Signal (original)', colors: ['#619fe8', '#56bfa6', '#e98e91', '#ddb56b'], glow: 1 },
  prism: { label: 'Prism', colors: null, glow: 1 },
};
const paletteData = Object.fromEntries(Object.entries(STREAM_PALETTES).map(([key, palette]) => [key,
  new Float32Array((palette.colors ?? Array(4).fill('#000000')).flatMap(hex =>
    [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255)))]));

const far = 100, near = 1.5, laneCount = 14;
const fract = x => x - Math.floor(x);
const random = seed => fract(Math.sin(seed * 127.1 + 311.7) * 43758.5453);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };


export function buildStreamInstances(width, height, distance, options) {
  const cx = width * 0.55, cy = height * 0.44, focal = Math.min(width, height) * 0.95;
  const intensity = options.intensity + ((options.lightIntensity ?? options.intensity) - options.intensity) * Number(options.light ?? false);
  const rectangles = [];
  // Camera moves only along Z. Every rectangle stays in a fixed XY plane;
  // no lookAt, billboard rotation, camera roll, or perspective tilt.
  const spacing = options.gap;
  const maxBundleLength = (options.maxCount - 1) * options.rectSpacing * 1.25;
  for (let lane = 0; lane < laneCount; lane++) {
    const phase = random(lane + 5) * spacing;
    // A long bundle may start behind the camera while its trailing rects
    // remain visible. Keep those bundles until the last rect has passed.
    const first = Math.floor((distance - phase - maxBundleLength) / spacing);
    const last = Math.ceil((Math.min(distance + far, options.streamEnd ?? Infinity) - phase) / spacing);
    for (let bundle = first; bundle <= last; bundle++) {
      const seed = bundle * 31 + lane * 173;
      const angle = lane / laneCount * Math.PI * 2 + (random(seed) - 0.5) * 0.18;
      const radius = 7 + random(seed + 1) * 4;
      const x = Math.cos(angle) * radius * 1.3, y = Math.sin(angle) * radius;
      const tint = random(lane + 90);
      const colorIndex = Math.floor(random(seed + 121) * 4);
      const count = options.minCount + Math.floor(random(seed + 7) * (options.maxCount - options.minCount + 1));
      // Independent from bundle spacing: long bundles can overlap in depth.
      // Stable per-bundle variation keeps both dense and loose stacks.
      const step = options.rectSpacing * (0.75 + random(seed + 8) * 0.5);
      const sizeFactor = 1 + options.sizeRandomness * (random(seed * 47 + 61) * 2 - 1);
      for (let item = 0; item < count; item++) {
        const offset = item * step;
        const worldZ = bundle * spacing + phase + offset;
        if (worldZ < (options.streamStart ?? -Infinity) || worldZ > (options.streamEnd ?? Infinity)) continue;
        const z = worldZ - distance;
        if (z <= near || z >= far) continue;
        rectangles.push({ x, y, z, tint, colorIndex, sizeFactor, strength: (0.65 + random(seed + item + 20) * 0.35) * Math.sqrt(3 / count) });
      }
    }
  }
  // Transparent planes must blend back-to-front across all lanes and bundles.
  // Projected size is not a depth proxy: bundles have different size factors.
  rectangles.sort((a, b) => b.z - a.z);
  const instances = [];
  for (const rect of rectangles) {
    const scale = focal / rect.z * options.size * rect.sizeFactor;
    const x = cx + rect.x * focal / rect.z, y = cy + rect.y * focal / rect.z;
    // Include the inverse-distance tail in the culling bounds.
    if (x - scale * 3.05 > width || y - scale * 2.590625 > height || x + scale * 3.05 < 0 || y + scale * 2.590625 < 0) continue;
    // Density 1 preserves the original falloff; 0 removes distance fog only.
    // Keep the near-camera fade independent to avoid abrupt exits.
    const density = Math.max(0, options.fogDensity ?? 1);
    const fog = (density === 0 ? 1 : Math.pow(1 - smooth(25, far, rect.z), density)) * smooth(near, 8, rect.z);
    const edge = smooth(0.04, 0.36, Math.hypot((x - cx) / width, (y - cy) / height));
    const opacity = intensity * fog * (0.3 + edge * 0.7) * rect.strength;
    instances.push(x, y, scale, opacity, 0.57 + rect.tint * 0.16, 0.72 - rect.tint * 0.1, 1, rect.colorIndex);
  }
  return new Float32Array(instances);
}

// Instanced, screen-aligned rectangles with the Graphics scene's box-SDF glow.
export function createStreamRenderer(gl) {
  function program(vertex, fragment) {
    const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, '#version 300 es\n' + source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    });
    const result = gl.createProgram(); shaders.forEach(shader => gl.attachShader(result, shader));
    gl.linkProgram(result); shaders.forEach(shader => gl.deleteShader(shader));
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
    return result;
  }
  const corners = 'vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(-1,1),vec2(1,-1),vec2(1,1));';
  const backdrop = program(`
    precision highp float;
    ${corners}
    out vec2 uv;
    void main(){ vec2 p=corners[gl_VertexID]; uv=p*.5+.5; gl_Position=vec4(p,0,1); }
  `, `
    precision highp float;
    uniform vec2 resolution;
    uniform float lightTheme,prismLight,backgroundMix,backgroundFromLight;
    uniform vec3 lightBase;
    in vec2 uv; out vec4 frag;
    ${backdrops}
    void main(){
      vec3 source=graphicsBackdrop(uv,resolution,backgroundFromLight);
      vec3 destination=videoBackdrop(uv,resolution,lightBase,lightTheme,prismLight);
      frag=vec4(mix(source,destination,backgroundMix),1);
    }
  `);
  const rectangles = program(`
    precision highp float;
    ${corners}
    layout(location=0) in vec4 bounds;
    layout(location=1) in vec4 color;
    uniform vec2 resolution;
    out vec2 local;
    out vec4 tint;
    flat out float paletteIndex;
    out float screenX;
    void main(){
      // Fixed XY planes projected by the CPU. No camera-facing rotation.
      local=corners[gl_VertexID]*vec2(3.05,2.590625);
      vec2 p=bounds.xy+local*bounds.z;
      screenX=p.x/resolution.x;
      gl_Position=vec4(p/resolution*vec2(2,-2)+vec2(-1,1),0,1);
      tint=vec4(color.rgb,bounds.w);
      paletteIndex=color.a;
    }
  `, `
    precision highp float;
    uniform float glowSpread,glowFalloff,lightTheme;
    uniform float prismLight,prismGain,prismColor,prismFill;
    uniform float strokeBrightness,strokeSoftness;
    uniform float paletteEnabled,paletteGlow;
    uniform vec3 paletteColors[4];
    flat in float paletteIndex;
    in vec2 local; in vec4 tint; in float screenX; out vec4 frag;
    void main(){
      vec2 q=abs(local)-vec2(1.05,.590625);
      float d=length(max(q,0.))+min(max(q.x,q.y),0.);
      // Same inverse-distance emission as styles/section-backgrounds/shaders.mjs.
      // Normalize to Graphics' larger rectangles to retain a similar soft edge.
      float edge=abs(d)*4.;
      float glow=(.065/.035)*pow(.035/(edge/glowSpread+.035),glowFalloff);
      float fill=(1.-smoothstep(-fwidth(d),fwidth(d),d))*.022;
      float crop=1.-smoothstep(1.6,2.,max(q.x,q.y));
      float shade=mix(.5,1.,clamp(screenX/.68,0.,1.));
      vec3 emission=tint.rgb*(glow+fill)*tint.a*crop*shade;
      float absorption=(1.-exp(-max(emission.r,max(emission.g,emission.b))*1.7))*lightTheme;
      frag=vec4(emission*(1.-lightTheme)+tint.rgb*.18*absorption,absorption);
      if(prismLight>0.){
        // Colored absorption plus a faint luminous core retains hue in light mode.
        // Screen-aligned geometry and the original dark emission stay unchanged.
        float phase=local.x*.8+local.y*.3+(tint.r-.57)*18.;
        vec3 pearl=mix(vec3(.23,.67,.82),vec3(.62,.40,.85),.5+.5*sin(phase));
        pearl=mix(pearl,vec3(.88,.57,.76),pow(.5+.5*sin(phase+1.8),8.)*.22);
        if(paletteEnabled>0.){
          // Stable hue per bundle; switching palettes does not change geometry.
          pearl=paletteColors[int(clamp(paletteIndex,0.,3.))];
        }
        pearl=clamp(mix(vec3(.52,.60,.74),pearl,prismColor),0.,1.);
        float inside=1.-smoothstep(-fwidth(d),fwidth(d),d);
        float energy=tint.a*crop*shade*prismGain;
        // Broaden the sharp core in screen pixels and lower its peak as it softens.
        float softness=1.+max(0.,strokeSoftness)*2.;
        float core=(1.-smoothstep(0.,max(fwidth(d)*1.5,.0001)*softness,abs(d)))/sqrt(softness);
        float brightness=max(0.,strokeBrightness);
        float alpha=1.-exp(-((glow*.5+core*1.4)*brightness+inside*prismFill*.6)*energy);
        vec3 ink=mix(pearl,vec3(.84,.94,1.),clamp(core*.6*paletteGlow*brightness,0.,1.));
        vec3 rgb=ink*alpha+mix(pearl,vec3(1.),.45)*core*energy*.65*paletteGlow*brightness;
        frag=mix(frag,vec4(rgb,alpha),lightTheme);
      }
    }
  `);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  const backgroundVAO = gl.createVertexArray();
  const uniforms = Object.fromEntries([['backdrop', backdrop], ['rectangles', rectangles]].map(([name, p]) => [name,
    Object.fromEntries(['backgroundMix', 'backgroundFromLight', 'resolution', 'glowSpread', 'glowFalloff', 'lightTheme', 'lightBase', 'prismLight', 'prismGain', 'prismColor', 'prismFill', 'strokeBrightness', 'strokeSoftness', 'paletteEnabled', 'paletteGlow', 'paletteColors[0]'].map(key => [key, gl.getUniformLocation(p, key)]))]));
  return {
    render(width, height, options) {
      const data = buildStreamInstances(width, height, 37 + options.time * 7 + (options.cameraTravel ?? 0), options);
      gl.disable(gl.BLEND); gl.useProgram(backdrop); gl.bindVertexArray(backgroundVAO);
      gl.uniform2f(uniforms.backdrop.resolution, width, height);
      gl.uniform1f(uniforms.backdrop.lightTheme, Number(options.light));
      gl.uniform1f(uniforms.backdrop.backgroundMix, options.backgroundMix ?? 1);
      gl.uniform1f(uniforms.backdrop.backgroundFromLight, options.backgroundFromLight ?? 0);
      gl.uniform3fv(uniforms.backdrop.lightBase, options.lightBase);
      gl.uniform1f(uniforms.backdrop.prismLight, Number(options.prismLight ?? false));
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(rectangles); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.uniform2f(uniforms.rectangles.resolution, width, height);
      gl.uniform1f(uniforms.rectangles.glowSpread, options.glowSpread);
      gl.uniform1f(uniforms.rectangles.glowFalloff, options.glowFalloff);
      gl.uniform1f(uniforms.rectangles.lightTheme, Number(options.light));
      for (const name of ['prismLight', 'prismGain', 'prismColor', 'prismFill']) gl.uniform1f(uniforms.rectangles[name], Number(options[name] ?? 0));
      gl.uniform1f(uniforms.rectangles.strokeBrightness, options.strokeBrightness ?? 1);
      gl.uniform1f(uniforms.rectangles.strokeSoftness, options.strokeSoftness ?? 0);
      const requestedPalette = options.streamPalette ?? (options.signalPalette ? 'signal' : 'prism');
      const paletteKey = Object.hasOwn(STREAM_PALETTES, requestedPalette) ? requestedPalette : 'prism';
      const palette = STREAM_PALETTES[paletteKey];
      gl.uniform1f(uniforms.rectangles.paletteEnabled, Number(Boolean(palette.colors)));
      gl.uniform1f(uniforms.rectangles.paletteGlow, palette.glow);
      gl.uniform3fv(uniforms.rectangles['paletteColors[0]'], paletteData[paletteKey]);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, data.length / 8);
      gl.bindVertexArray(null); gl.disable(gl.BLEND);
    },
    dispose() {
      gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteVertexArray(backgroundVAO);
      gl.deleteProgram(backdrop); gl.deleteProgram(rectangles);
    },
  };
}

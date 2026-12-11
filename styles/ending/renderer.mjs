import { SPRITE_PARTS } from '../section-backgrounds/renderer.mjs';
import { settingsFor } from '../section-backgrounds/presets.mjs';
import { particleFragment, vertex as screenVertex } from '../section-backgrounds/shaders.mjs';

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 particle;
layout(location=1) in vec3 particleTint;
uniform vec2 resolution;
uniform float time, distance, velocity, formation, gain, radius, twist, warp, streak, cameraSpeed;
uniform float exitStart, exitEnd;
uniform float inherited, initialTime, waveWidth, waveStrength, waveSpeed, emissionCount;
uniform highp int waveCount;
uniform vec4 waves[32];
uniform float streakX, streakY, streakWidth, cameraPitch, terrainScale, nearBrightness, farBrightness, particleScale;
uniform highp int spritePart;
out vec3 tint;
out float opacity;
out vec2 spritePosition;
flat out float spriteSize;
flat out float armWidth;
float terrain(vec2 p){return .65*sin(p.x*.17+p.y*.12)+.45*sin(p.x*.34-p.y*.08)+.18*cos(p.x*.7+p.y*.25);}
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 float n=dot(i,vec3(1.,57.,113.));
 return mix(mix(mix(hash(n),hash(n+1.),f.x),mix(hash(n+57.),hash(n+58.),f.x),f.y),
            mix(mix(hash(n+113.),hash(n+114.),f.x),mix(hash(n+170.),hash(n+171.),f.x),f.y),f.z);
}
// Exactly two octaves. World-space sampling keeps each emitted particle fixed.
float fbm2(vec3 p){return noise3(p)*.67+noise3(p*2.03+vec3(17.,31.,7.))*.33;}
void main(){
 float span=100.*cameraSpeed;
 float initialZ=inherited>.5?mod(particle.y-initialTime*2.6,100.):particle.y*cameraSpeed;
 float generation=distance<initialZ?0.:floor((distance-initialZ)/span)+1.;
 float worldZ=initialZ+generation*span;
 float z=worldZ-distance;
 // A slot is recycled only after it passes the camera, at the far emission plane.
 // Its population and world position are fixed by the camera distance at birth.
 float birthDistance=generation<.5?0.:max(0.,(worldZ-span)/cameraSpeed);
 float seed=particle.x*1.73+particle.y*4.19+generation*91.7;
 float airRatio=mix(.06,1.,smoothstep(0.,60.,birthDistance));
 float spiralRatio=smoothstep(45.,100.,birthDistance);
 bool airborne=generation<.5?particle.z>0.:hash(seed+3.)<airRatio;
 bool spiral=generation>=.5&&airborne&&hash(seed+17.)<spiralRatio;
 float spiralWeight=spiral?1.:0.;
 float groundY=terrain(vec2(particle.x,worldZ+initialTime*2.6)/terrainScale)-2.6;
 float cloudHeight=generation<.5?particle.z:1.+hash(seed+29.)*mix(6.,radius*2.+4.,spiralRatio);
 vec2 xy=vec2(particle.x,groundY+(airborne?cloudHeight:0.));
 float baseAngle=(particle.x/95.+.5)*6.283185;
 // Spawn into seven helical ribbons. Existing terrain never bends into the tube.
 float strand=floor(hash(seed+41.)*7.);
 float angle=strand*6.283185/7.+(hash(seed+53.)-.5)*.32+worldZ*.055*twist;
 float ridge=.5+.5*hash(seed+67.);
 float r=radius+(hash(seed+79.)-.5)*1.3;
 if(spiral){
  vec3 q=vec3(cos(angle)*1.7,sin(angle)*1.7,worldZ*.055);
  r*=1.+(fbm2(q)*2.-1.)*.6*warp;
  vec2 bend=vec2(fbm2(vec3(worldZ*.035,2.,5.)),fbm2(vec3(worldZ*.035,19.,11.)))*2.-1.;
  xy=vec2(cos(angle),sin(angle))*r+bend*radius*.7*warp;
 }
 // Preserve Sec3's lateral camera position, easing out only as flight develops.
 xy.x-=sin(initialTime*.07)*2.*(1.-formation);
 float wave=0.;
 for(int i=0;i<32;i++){
  if(i>=waveCount)break;
  vec4 pulse=waves[i];
  float r=pulse.z+time*waveSpeed;
  float width=max(.01,min(waveWidth,r*.18));
  float d=abs(length(vec2(particle.x,worldZ+initialTime*2.6)-pulse.xy)-r);
  wave=max(wave,exp(-pow(d/width,2.))*smoothstep(0.,.3,pulse.w+time));
 }
 float boost=wave*waveStrength*(1.-formation);
 float pitch=radians(cameraPitch)*(1.-formation);
 float cy=xy.y*cos(pitch)+z*sin(pitch),cz=z*cos(pitch)-xy.y*sin(pitch);
 vec2 projected=vec2(xy.x/(resolution.x/resolution.y),cy)*1.55/max(cz,.1);
 spriteSize=clamp(particle.w*particleScale/max(cz,1.)*resolution.y/900.,2.,32.);
 armWidth=max(.035,.44/spriteSize)*streakWidth*(1.+boost*1.5);
 const vec2 corners[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
 float halfWidth=armWidth*3.4;
 vec2 extent=spritePart==1?vec2(streakX,halfWidth):spritePart==2?vec2(halfWidth,streakY):vec2(1);
 spritePosition=corners[gl_VertexID]*extent;
 vec2 local=spritePosition;
 // Flight trails follow the new airborne population; positions remain fixed.
 float orientation=atan(projected.y,projected.x)*(airborne?formation:0.);
 float stretch=1.+formation*streak*min(velocity/32.,4.);
 local.x*=stretch;
 local=mat2(cos(orientation),sin(orientation),-sin(orientation),cos(orientation))*local;
 gl_Position=vec4(projected+(spritePart==0?vec2(0):local*spriteSize/resolution),0,1);
 gl_PointSize=spriteSize;
 float nearGain=mix(nearBrightness,farBrightness,smoothstep(6.,24.,cz));
 // Thin the emitted population toward a finite black opening. A stable random
 // threshold removes particles, rather than dimming a solid curtain uniformly.
 float density=1.-smoothstep(exitStart,exitEnd,worldZ);
 float survival=smoothstep(hash(seed+101.)-.025,hash(seed+101.)+.025,density);
 // Retain every inherited particle until it passes the camera. Subsequent
 // generations use the prototype's population per unit of travel.
 if(inherited>.5&&generation>.5&&float(gl_InstanceID)>=emissionCount)survival=0.;
 if(worldZ>=exitEnd)survival=0.;
 float tunnelGain=mix(.4,1.,ridge);
 float farPlane=inherited>.5&&generation<.5?100.:span;
 opacity=exp(-cz*mix(.029,.012,spiralWeight))*smoothstep(.4,3.,cz)*(1.-smoothstep(farPlane*.85,farPlane,z))*.7;
 opacity*=mix(nearGain,tunnelGain,spiralWeight)*gain*survival*(1.+boost);
 vec3 tubeTint=mix(vec3(.18,.65,.94),vec3(.56,.35,.96),.5+.5*sin(baseAngle*3.+worldZ*.035));
 tubeTint=mix(tubeTint,vec3(.65,.94,1.),ridge*.65);
 tint=mix(mix(particleTint,vec3(.55,.9,1.),min(boost*.25,.75)),tubeTint,spiralWeight);
}`;

const post = `#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform sampler2D source;
uniform vec2 resolution;
uniform float formation,fade;
void main(){
 vec3 c=texture(source,uv).rgb;
 vec3 bloom=vec3(0);
 for(int i=0;i<8;i++){
  float a=float(i)*.785398;
  vec2 d=vec2(cos(a),sin(a));
  bloom+=max(texture(source,uv+d*5./resolution).rgb-.15,0.)*.06;
  bloom+=max(texture(source,uv+d*17./resolution).rgb-.25,0.)*.025;
 }
 c+=bloom*formation;
 vec3 mapped=1.-exp(-c);
 c=mix(c,mapped,formation);
 c*=1.-.16*smoothstep(.18,.71,length(uv-.5));
 frag=vec4(mix(vec3(.003,.007,.012),c,fade),1);
}`;

export function createEndingRenderer(canvas, initial = null) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL 2が必要です');
  const preset = { ...settingsFor('section3'), ...initial };
  const baseCount = Math.round(168000 * preset.particleDensity);
  const capacity = baseCount * 2;
  const programs = [];
  function program(vs, fs) {
    const p = gl.createProgram(); programs.push(p);
    for (const [type, source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s,source); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p,s); gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const uniforms = new Map();
    for (let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++) {
      const u=gl.getActiveUniform(p,i); uniforms.set(u.name,{type:u.type,location:gl.getUniformLocation(p,u.name)});
    }
    return values => {
      gl.useProgram(p);
      for (const [name,value] of Object.entries(values)) {
        const u=uniforms.get(name); if (!u) continue;
        if (u.type===gl.FLOAT_VEC2) gl.uniform2fv(u.location,value);
        else if (u.type===gl.FLOAT_VEC4) gl.uniform4fv(u.location,value);
        else if (u.type===gl.INT||u.type===gl.SAMPLER_2D) gl.uniform1i(u.location,value);
        else gl.uniform1f(u.location,value);
      }
    };
  }
  const particles=program(vertex,particleFragment), present=program(screenVertex,post);
  const sky=program(screenVertex,`#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform float cameraPitch,formation,inherited;
void main(){
 float horizon=.5+.775*tan(radians(cameraPitch));
 float haze=exp(-pow((uv.y-horizon)*9.,2.));
 frag=vec4(vec3(.006,.013,.025)+vec3(.012,.027,.039)*haze*inherited*(1.-formation),1);
}`);
  const waves=new Float32Array(128);
  (initial?.waves??[]).forEach((p,i)=>waves.set([p.x,p.z,p.radius,p.age],i*4));
  const vao=gl.createVertexArray(); gl.bindVertexArray(vao);
  const buffer=gl.createBuffer(), indices=gl.createBuffer();
  const data=new Float32Array(capacity*7);
  const hash=x=>{const n=Math.sin(x*127.1)*43758.5453;return n-Math.floor(n);};
  for(let i=0;i<capacity;i++) {
    const dust=hash(i+32)>=.94, mix=hash(i+23)**7;
    const tint=[.22+.68*mix,.62,.75-.45*mix];
    if(dust) for(let c=0;c<3;c++) tint[c]+=([.55,.67,.82][c]-tint[c])*.65;
    data.set([(hash(i+1)-.5)*95,hash(i+9)*100,dust?1+hash(i+71)*6:0,100+hash(i+47)*165,...tint],i*7);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,28,0);gl.vertexAttribDivisor(0,1);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,28,16);gl.vertexAttribDivisor(1,1);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array([0,1,2,2,1,3]),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const texture=gl.createTexture(), framebuffer=gl.createFramebuffer();
  const floating=!!gl.getExtension('EXT_color_buffer_float');
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  function resize() {
    const scale=Math.min(initial?1:devicePixelRatio,1.5,1600/innerWidth,1000/innerHeight);
    const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale));
    if(canvas.width===w&&canvas.height===h)return;
    canvas.width=w;canvas.height=h;
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,floating?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,floating?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Framebuffer unavailable');
  }
  return {
    render(frame,params) {
      resize();gl.viewport(0,0,canvas.width,canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.clearColor(.006,.013,.025,1);gl.clear(gl.COLOR_BUFFER_BIT);
      const emissionCount=Math.min(capacity,Math.round(baseCount*params.cameraSpeed));
      const values={...preset,...params,...frame,resolution:[canvas.width,canvas.height],lightTheme:0,
        inherited:Number(!!initial),initialTime:initial?.time??0,emissionCount,
        waveCount:initial?.waves?.length??0,'waves[0]':waves};
      gl.bindVertexArray(null);sky(values);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindVertexArray(vao);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      // Keep particle density per world unit stable as the travel volume shrinks.
      const count=initial?Math.max(baseCount,emissionCount):emissionCount;
      for(const spritePart of SPRITE_PARTS) {
        particles({...values,spritePart});
        if(spritePart===0)gl.drawArraysInstanced(gl.POINTS,0,1,count);
        else gl.drawElementsInstanced(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0,count);
      }
      gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
      present({source:0,resolution:values.resolution,formation:frame.formation,fade:frame.fade});gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){for(const p of programs)gl.deleteProgram(p);gl.deleteBuffer(buffer);gl.deleteBuffer(indices);gl.deleteVertexArray(vao);gl.deleteTexture(texture);gl.deleteFramebuffer(framebuffer);gl.getExtension('WEBGL_lose_context')?.loseContext();},
  };
}

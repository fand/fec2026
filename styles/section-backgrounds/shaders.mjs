import { backdrops } from './backdrops.mjs';
import { lowPower } from '../loader.mjs';

export const vertex = `#version 300 es
out vec2 uv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0,1); }
`;

export const common = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform vec2 resolution;
uniform float time, intensity;
uniform float glowSpread, glowFalloff, historyWeight;
uniform sampler2D backbuffer;
uniform float lightTheme;
uniform vec3 lightBase;
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);}
float fbm(vec2 p){return .57*noise(p)+.28*noise(p*2.03+17.)+.15*noise(p*4.13-9.);}
vec3 palette(float t){return .52+.48*cos(6.28318*(t+vec3(0.,.33,.67)));}
vec3 surface(vec3 c){
 c=1.-exp(-max(c,0.)*intensity);
 float a=max(c.r,max(c.g,c.b));
 return mix(vec3(.014,.023,.039)+c,lightBase*(1.-a*.8)+c*.48,lightTheme);
}
`;

export const graphics = common + backdrops + `
uniform float saturation, rectDensity, rectScale, cameraRoll;
uniform float rectAspect, rectSpread, cameraElevation;
uniform bool rectAlignX;
uniform bool pearlLight;
uniform float glassOpacity, glassFrost, pearlStrength;
uniform float lightIntensity, lightGlassOpacity, lightGlassFrost, lightPearlStrength;
uniform float rotationPhase, verticalPhase, rotationOffset;
uniform float graphicsExit, graphicsReveal, backgroundMix, backgroundToLight;
float box(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
void main(){
 vec2 screen=(uv-.5)*vec2(resolution.x/resolution.y,1.);
 float orbit=radians(rotationOffset)+rotationPhase;
 vec3 offset=vec3(cos(orbit)*11.,tan(radians(cameraElevation))*11.,sin(orbit)*11.);
 vec3 forward=normalize(-offset);
 vec3 right=normalize(cross(forward,vec3(0,1,0))),up=cross(right,forward);
 float roll=radians(cameraRoll);
 vec3 rolledRight=right*cos(roll)+up*sin(roll);
 up=up*cos(roll)-right*sin(roll);right=rolledRight;
 // Counter-rotate each projected rectangle around its own center. The camera
 // basis still controls center positions and their original motion.
 vec2 xDirection=rectAlignX?normalize(vec2(right.x,up.x)):vec2(1.,0.);
 vec3 shapeRight=right*xDirection.x+up*xDirection.y;
 vec3 shapeUp=up*xDirection.x-right*xDirection.y;
 float rise=verticalPhase;
 vec3 cameraOrigin=vec3(0.,rise-2.,0.)+offset;
 vec3 col=vec3(0);
 vec3 pearlBase=mix(vec3(.86,.90,.94),vec3(.90,.88,.94),smoothstep(0.,1.,uv.x));
 pearlBase=mix(pearlBase,vec3(.94,.95,.97),.16*exp(-length(screen-vec2(-.4,.05))*2.));
 vec3 glassColor=pearlBase;
 vec3 darkGlass=mix(vec3(.016,.030,.057),vec3(.038,.026,.065),smoothstep(0.,1.,uv.x));
 float spacing=1.25/rectDensity;
 float first=floor((rise-30.)/spacing);
 int count=int(ceil(54./spacing))+1;
 // Parallel rays: orbit the column while ascending, with no perspective scaling.
 // lightTheme is 0 or 1 except during a theme blend: shade only the side in use.
 bool useDark=lightTheme<1., useLight=lightTheme>0.;
 // Low planes are farther away; composite from back to front.
 for(int i=0;i<132;i++){
  if(i>=count)break;
  float id=first+float(i), y=id*spacing;
  // Stable positions across a broad X/Z field, rather than one narrow column.
  vec2 center=(vec2(hash(id+103.),hash(id+307.))*2.-1.)*rectSpread;
  vec3 delta=vec3(center.x,y,center.y)-cameraOrigin;
  // Fade whole rectangles by their center depth. Per-pixel ray depth would
  // dim/clip the near corner after rotating the outline in screen space.
  float depth=dot(delta,forward);
  if(depth<=0.)continue;
  vec2 localScreen=screen*19.-vec2(dot(delta,right),dot(delta,up));
  vec3 localRay=shapeRight*localScreen.x+shapeUp*localScreen.y;
  float localHit=-localRay.y/forward.y;
  vec2 q=(localRay+forward*localHit).xz;
  // Order by projected center height, including camera roll and X/Z scatter.
  float screenY=.5+dot(delta,up)/19.;
  float stagger=clamp(screenY,0.,1.)*.64;
  float grow=smoothstep(stagger,stagger+.36,graphicsReveal);
  float shrink=(1.-smoothstep(stagger,stagger+.36,graphicsExit))*grow;
  if(shrink<.001)continue;
  float halfWidth=(3.+hash(id+11.)*1.8)*rectScale*shrink;
  vec2 size=vec2(halfWidth,halfWidth/rectAspect);
  float d=box(q,size), edge=abs(d);
  float aa=19./resolution.y;
  // Analytic inverse-distance emission: bright edge, long soft tail.
  // Spatial glow is analytic; temporal blending happens after shading.
  float glow=(.065/.035)*pow(.035/(edge/glowSpread+.035),glowFalloff);
  float fill=(1.-smoothstep(-aa,aa,d))*.022;
  float fade=exp(-depth*.035)*smoothstep(0.,2.,depth);
  fade*=shrink;
  fade*=smoothstep(rise-30.,rise-26.,y)*(1.-smoothstep(rise+20.,rise+24.,y));
  // Pearl glass replaces the plain glow color below, so skip it there.
  if(!pearlLight){
   vec3 tint=palette(id*.137+.48)*.85+.15;
   col=col*(1.-fill*fade)+tint*(glow+fill)*fade;
   continue;
  }
  // A restrained cyan / lilac / blush spectrum moves slowly across each pane.
  float spectrum=.5+.5*sin(q.x/halfWidth*1.4+id*.63+time*.12);
  vec3 pearl=mix(vec3(.32,.72,.91),vec3(.70,.53,.90),spectrum);
  pearl=mix(pearl,vec3(.96,.73,.79),pow(.5+.5*sin(q.y/size.y+id+time*.09),8.)*.25);
  float inside=1.-smoothstep(-aa,aa,d);
  if(useLight){
   // Milky translucent fill and a soft inner rim approximate frosted glass.
   // No directional lighting: all four edges retain the same strength.
   vec3 milk=mix(pearlBase,vec3(.99,.995,1.),lightGlassFrost*.85);
   milk=mix(milk,pearl,.06*(1.-lightGlassFrost));
   glassColor=mix(glassColor,milk,inside*lightGlassOpacity*fade);
   float lightRim=inside*exp(-edge/(.25+lightGlassFrost))*lightGlassFrost*.09*fade;
   glassColor=mix(glassColor,vec3(1.),lightRim);
   float ink=(1.-exp(-glow*lightIntensity*2.6))*fade*lightPearlStrength;
   glassColor=mix(glassColor,pearl,ink*.70);
   float lightBloom=pow(.08/(edge/glowSpread+.08),.8)*fade*lightPearlStrength;
   glassColor+=vec3(.025,.028,.035)*lightBloom;
  }
  if(useDark){
   // The same spectrum becomes emitted light over blue-black tinted glass.
   // Keep the pane translucent and its glow independent of the light backdrop.
   float haze=inside*glassOpacity*fade;
   float rim=inside*exp(-edge/(.25+glassFrost))*glassFrost*.09*fade;
   float bloom=pow(.08/(edge/glowSpread+.08),.8)*fade*pearlStrength;
   vec3 darkMilk=vec3(.025,.035,.065)+pearl*.13+vec3(.035)*glassFrost;
   darkGlass=mix(darkGlass,darkMilk,haze);
   darkGlass+=pearl*(glow*intensity*1.5*fade*pearlStrength+bloom*.055);
   darkGlass+=mix(pearl,vec3(.8,.88,1.),glassFrost)*rim*.35;
  }
 }
 // Wide, low-energy ambience instead of a filled luminous slab.
 col+=vec3(.018,.025,.045)*exp(-length(screen-vec2(.35,.1)));
 vec3 color=surface(col);
 float luma=dot(color,vec3(.2126,.7152,.0722));
 color=clamp(mix(vec3(luma),color,saturation),0.,1.);
 if(pearlLight){
  color=mix(1.-exp(-darkGlass),clamp(glassColor,0.,1.),lightTheme);
  // Interpolate only the base color; keep the shrinking glass geometry intact.
  color+=backgroundMix*(videoBackdrop(uv,resolution,lightBase,backgroundToLight,1.)-graphicsBackdrop(uv,resolution,lightTheme));
 }
 frag=vec4(mix(color,texture(backbuffer,uv).rgb,historyWeight),1);
}
`;

export const text = common + `
// Phones draw fewer lines over the same height.
const int TEXT_LINES = ${lowPower ? 24 : 34};
uniform float convergence, noiseDetail, colorVariation;
uniform float textReveal, textAgitation;
uniform float textOpacity, textGlow, textSaturation, textBrightness;
uniform vec3 textBackgroundCenter, textBackgroundEdge;
vec3 threadPigment(float seed){
 // Mineral palette, with warm orange threads among the cooler colors.
 if(seed<.38)return vec3(.015,.94,.88);
 if(seed<.63)return vec3(.025,.80,.44);
 if(seed<.75)return vec3(.045,.30,.96);
 if(seed<.82)return vec3(.94,.98,.12);
 return vec3(1.,.35,.035);
}
void main(){
 vec2 p=uv;float aspect=resolution.x/resolution.y;
 vec3 col=vec3(0),ink=vec3(0),emission=vec3(0);
 float coverage=0.;
 // lightTheme is 0 or 1 except during a theme blend: shade only the side in use.
 bool useDark=lightTheme<1., useLight=lightTheme>0.;
 for(int i=0;i<TEXT_LINES;i++){
  float id=float(i), seed=hash(id+21.);
  float front=mix(-.15,1.2,textReveal)-seed*.10;
  // Past the reveal front this thread adds nothing; skip its noise.
  if(p.x>=front+.02)continue;
  float x=p.x*aspect;
  // Three octaves of coherent noise advect left-to-right, with different speeds.
  float n=fbm(vec2(x*.68*noiseDetail-time*(.075+seed*.045),id*2.7));
  float n2=noise(vec2(x*1.8*noiseDetail-time*.13,id*5.));
  // Pin the bundle near the midline at both ends; fan out in the middle.
  float spread=mix(1.,pow(max(0.,sin(p.x*3.14159265)),1.3),convergence);
  float y=.5+spread*((id/float(TEXT_LINES-1)-.5)*.42+(n-.5)*.22+(n2-.5)*.025);
  float tip=exp(-pow((p.x-front)/.16,2.));
  y+=(noise(vec2(x*17.-time*5.,id*3.1))-.5)*.12*textAgitation*(.3+tip);
  float reveal=1.-smoothstep(front-.08,front+.02,p.x);
  float d=abs(p.y-y);
  float width=(.45+seed*.5)/resolution.y;
  float travel=fract(x*.19-time*(.12+seed*.07)+seed*4.);
  float pulse=pow(max(0.,sin(travel*3.14159)),22.);
  if(useDark){
   float core=exp(-d*d/(width*width*2.));
   float glow=exp(-pow(d/glowSpread*220.,glowFalloff))*.13+exp(-pow(d/glowSpread*45.,glowFalloff))*.022;
   float strength=(.14+.38*seed+pulse*.8);
   vec3 tint=mix(vec3(.25,.67,.8),palette(.48+(seed-.5)*colorVariation)*.7+.3,colorVariation);
   col+=tint*(core+glow)*strength*reveal;
  }
  if(!useLight)continue;
  // Light mode uses colored rims plus luminous cores, not washed-out absorption.
  vec3 pigment=threadPigment(hash(id+81.));
  float luminance=dot(pigment,vec3(.2126,.7152,.0722));
  pigment=clamp(mix(vec3(luminance),pigment,textSaturation),0.,1.);
  pigment*=textBrightness;
  float energy=(.65+.45*seed+pulse*.9)*intensity/.3;
  float lightCore=exp(-d*d/(width*width*1.2));
  float rim=exp(-d*d/(width*width*2.));
  // Screen-relative bloom stays broad at high DPI without widening the core.
  float spreadGlow=sqrt(max(1.,textGlow));
  float halo=exp(-pow(d/(.009*spreadGlow),2.));
  float bloom=exp(-pow(d/(.03*spreadGlow),2.));
  float alpha=(1.-exp(-rim*energy*2.))*reveal;
  ink+=pigment*alpha;
  coverage+=alpha;
  vec3 coreLight=mix(pigment,vec3(textBrightness),.24)*.24*energy;
  // Extract bloom from the thread's local highlight: dim colors and the trough
  // between traveling pulses should not leave an independently glowing halo.
  float coreLuminance=dot(coreLight,vec3(.2126,.7152,.0722));
  float glowEnergy=smoothstep(.08,.35,coreLuminance);
  emission+=(coreLight*lightCore+pigment*(halo*.018+bloom*.005)*textGlow*energy*glowEnergy)*reveal;
 }
 col*=.55+.45*smoothstep(0.,.3,uv.x);
 // Warm mineral gray with a subtle yellow cast.
 vec2 centered=(uv-.5)*vec2(aspect,1.);
 float vignette=smoothstep(.15,1.1,length(centered));
 vec3 base=mix(textBackgroundCenter,textBackgroundEdge,vignette);
 vec3 lightColor=mix(base,ink/max(coverage,.0001),1.-exp(-coverage))+emission;
 vec3 color=mix(surface(col),clamp(lightColor,0.,1.),lightTheme);
 // Fade the complete thread layer, preserving its palette and the background.
 color=mix(mix(surface(vec3(0.)),base,lightTheme),color,textOpacity);
 frag=vec4(mix(color,texture(backbuffer,uv).rgb,historyWeight),1);
}
`;

export const present = `#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform sampler2D source;
void main(){frag=texture(source,uv);}
`;

// Shared UV flow for the Color background and its incoming slide transition.
export const fluidWarpGLSL = `
const float FLOW_NOISE_SCALE = .5; // Half the frequency: twice the feature size.
float flowHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float flowNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(flowHash(i),flowHash(i+vec2(1,0)),f.x),mix(flowHash(i+vec2(0,1)),flowHash(i+1.),f.x),f.y);
}
float flowFbm(vec2 p){return .67*flowNoise(p)+.33*flowNoise(p*2.03+17.);}
vec2 fluidWarpUV(vec2 uv,vec2 resolution,float amount,float phase){
 if(amount<=0.)return uv;
 vec2 aspect=vec2(resolution.x/resolution.y,1.);
 vec2 p=(uv-.5)*aspect;
 // Scale only noise coordinates; preserve the displacement distance.
 vec2 noiseP=p*FLOW_NOISE_SCALE;
 vec2 q=vec2(flowFbm(noiseP*7.2+phase*.32),flowFbm(noiseP*7.2+vec2(5.2,1.3)-phase*.21));
 vec2 flow=vec2(flowFbm(noiseP*9.3+q*2.5),flowFbm(noiseP*9.3+q*2.5+vec2(4.3,7.1)))-.5;
 return .5+(p+flow*amount*.48)/aspect;
}
`;

// Used by both slide captures and the shared background's transition composite.
export const fluidCrossfade = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D previous, next;
uniform vec2 resolution;
uniform float progress, strength, dispersion, previousBrightness, nextBrightness;
uniform bool reverse, clampEdges, outgoingOnly;
uniform bool customTiming;
uniform float warpProgress, blendAmount;
out vec4 outColor;
` + fluidWarpGLSL + `
vec4 readSlide(sampler2D tex,vec2 p){
 if(clampEdges)p=clamp(p,0.,1.);
 if(any(lessThan(p,vec2(0)))||any(greaterThan(p,vec2(1))))return vec4(0);
 return texture(tex,p);
}
// Phones take fewer taps; the transition is short.
const int SPECTRUM_SAMPLES = ${lowPower ? 4 : 8}; // Minimum, for small displacements.
const int MAX_SPECTRUM_SAMPLES = ${lowPower ? 16 : 64};
// Overlapping lobes, without the old flat pure-R/G/B plateaus.
// Display approximation; not a physical wavelength-to-sRGB conversion.
vec3 spectrumWeight(float t){
 vec3 x=(t-vec3(.85,.5,.15))/vec3(.24,.22,.24);
 return exp(-.5*x*x);
}
vec4 readDispersed(sampler2D tex,vec2 offset){
 if(dispersion<=0.||dot(offset,offset)<1e-12)return readSlide(tex,uv+offset);
 vec3 color=vec3(0),coverage=vec3(0),total=vec3(0);
 // Keep adjacent taps about one output pixel apart, even at high dispersion.
 float span=length(offset*resolution)*2.*abs(dispersion);
 int count=int(clamp(ceil(span),float(SPECTRUM_SAMPLES),float(MAX_SPECTRUM_SAMPLES)));
 for(int i=0;i<MAX_SPECTRUM_SAMPLES;i++){
  if(i>=count)break;
  float wavelength=(float(i)+.5)/float(count);
  vec3 weight=spectrumWeight(wavelength);
  vec4 sampleColor=readSlide(tex,uv+offset*mix(1.-dispersion,1.+dispersion,wavelength));
  color+=sampleColor.rgb*weight;
  coverage+=sampleColor.a*weight;
  total+=weight;
 }
 // Channel-wise normalization preserves neutral whites and undisplaced colors.
 color/=total;coverage/=total;
 return vec4(color,max(coverage.r,max(coverage.g,coverage.b)));
}
void main(){
 float p=reverse?1.-progress:progress;
 float move=customTiming?warpProgress:p;
 // easeInOutCubic: shared acceleration/deceleration for both slides.
 float travel=move<.5?4.*move*move*move:1.-pow(2.-2.*move,3.)*.5;
 float blend=customTiming?blendAmount:smoothstep(.4,.6,p);
 // Freeze the shared noise direction for this run. Both offsets have the same
 // derivative: previous moves 0 -> d, next moves -d -> 0, without retracing.
 vec2 displacement=fluidWarpUV(uv,resolution,strength,0.)-uv;
 vec2 fromOffset=displacement*travel;
 vec2 toOffset=outgoingOnly?vec2(0):-displacement*(1.-travel);
 // Outside the short crossfade window, only sample the visible slide.
 if(blend<=0.){
  outColor=reverse?readDispersed(next,fromOffset)*nextBrightness:readDispersed(previous,fromOffset)*previousBrightness;
 }else if(blend>=1.){
  outColor=reverse?readDispersed(previous,toOffset)*previousBrightness:readDispersed(next,toOffset)*nextBrightness;
 }else{
  vec4 fromColor=reverse?readDispersed(next,fromOffset)*nextBrightness:readDispersed(previous,fromOffset)*previousBrightness;
  vec4 toColor=reverse?readDispersed(previous,toOffset)*previousBrightness:readDispersed(next,toOffset)*nextBrightness;
  outColor=mix(fromColor,toColor,blend);
 }
}
`;

export const fluidDisplay = common + `
uniform sampler2D dye;
uniform float saturation, lightIntensityScale, lightSaturationScale;
void main(){
 vec3 c=pow(max(texture(dye,uv).rgb,0.),vec3(.9));
 vec3 darkColor=vec3(.014,.023,.039)+1.-exp(-c*.95*intensity);
 float darkLuma=dot(darkColor,vec3(.2126,.7152,.0722));
 darkColor=clamp(mix(vec3(darkLuma),darkColor,saturation),0.,1.);
 // Pigment absorbs light on the CSS base instead of adding a pale glow.
 float peak=max(c.r,max(c.g,c.b));
 vec3 hue=c/max(peak,.0001);
 vec3 lightColor=lightBase*exp(-(1.-hue*.9)*peak*intensity*lightIntensityScale);
 float lightLuma=dot(lightColor,vec3(.2126,.7152,.0722));
 lightColor=clamp(mix(vec3(lightLuma),lightColor,saturation*lightSaturationScale),0.,1.);
 frag=vec4(mix(darkColor,lightColor,lightTheme),1);
}
`;

export const fluidStep = `#version 300 es
precision highp float;
in vec2 uv;out vec4 frag;
uniform sampler2D source, velocity, pressure, divergence, curl;
uniform vec2 texel;
uniform float dt,time,fluidDetail;
uniform int operation;
float h(float x){return fract(sin(x*127.1)*43758.5453);}
vec3 palette(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)));}
void main(){
 float detail=clamp(fluidDetail,.5,4.);
 int sites=int(ceil(6.*detail));
 vec2 L=uv-vec2(texel.x,0),R=uv+vec2(texel.x,0),B=uv-vec2(0,texel.y),T=uv+vec2(0,texel.y);
 if(operation==0){ // Semi-Lagrangian transport: velocities in grid cells/second.
  vec2 v=texture(velocity,uv).xy;
  frag=texture(source,clamp(uv-dt*v*texel,vec2(0),vec2(1)))*exp(-dt*.055);
 }else if(operation==1){ // Autonomous stirring, smooth forces instead of random per-frame noise.
  vec2 v=texture(source,uv).xy;
  for(int i=0;i<24;i++){
   if(i>=sites)break;
   float k=float(i),phase=k*6.283185/float(sites);
   vec2 center=.5+vec2(sin(time*.23+phase)*.32,cos(time*.19+phase*1.7)*.32);
   vec2 delta=uv-center;delta.x*=texel.y/texel.x;
   float weight=exp(-dot(delta,delta)/(.018/(detail*detail)));
   vec2 force=vec2(cos(time*.23+phase),-sin(time*.19+phase*1.7))*140.;
   v+=(force+vec2(-delta.y,delta.x)*650.*detail)*weight*dt;
  }
  v+=vec2(sin(uv.y*6.283*detail+time*.1),cos(uv.x*6.283*detail-time*.13))*dt*14.;
  if(uv.x<texel.x||uv.x>1.-texel.x)v.x=0.;
  if(uv.y<texel.y||uv.y>1.-texel.y)v.y=0.;
  frag=vec4(v,0,1);
 }else if(operation==2){ // Divergence, reflected normal velocity at walls.
  vec2 v=texture(velocity,uv).xy;
  float l=texture(velocity,L).x,r=texture(velocity,R).x,b=texture(velocity,B).y,t=texture(velocity,T).y;
  if(L.x<0.)l=-v.x;if(R.x>1.)r=-v.x;if(B.y<0.)b=-v.y;if(T.y>1.)t=-v.y;
  frag=vec4(.5*(r-l+t-b),0,0,1);
 }else if(operation==3){ // Pressure Poisson solve (Jacobi).
  float p=(texture(pressure,L).x+texture(pressure,R).x+texture(pressure,B).x+texture(pressure,T).x-texture(divergence,uv).x)*.25;
  frag=vec4(p,0,0,1);
 }else if(operation==4){ // Project velocity onto a divergence-free field.
  vec2 grad=vec2(texture(pressure,R).x-texture(pressure,L).x,texture(pressure,T).x-texture(pressure,B).x)*.5;
  frag=vec4(texture(velocity,uv).xy-grad,0,1);
 }else if(operation==5){ // Feed color from the moving stirring sites.
  vec3 c=texture(source,uv).rgb;
  for(int i=0;i<24;i++){
   if(i>=sites)break;
   float k=float(i),phase=k*6.283185/float(sites);
   vec2 center=.5+vec2(sin(time*.23+phase)*.32,cos(time*.19+phase*1.7)*.32);
   vec2 delta=uv-center;delta.x*=texel.y/texel.x;
   float a=1.-exp(-exp(-dot(delta,delta)/(.003/(detail*detail)))*dt*2.);
   c=mix(c,palette(k/float(sites)+time*.009)*1.6,a);
  }
  frag=vec4(c,1);
 }else if(operation==6){ // Seed the entire domain, so the first frame is useful.
  vec2 p=uv*detail;
  float bands=p.x*.9+p.y*.55+sin(p.y*8.+p.x*3.)*.14;
  vec3 c=palette(bands)*(.65+.25*sin(p.x*9.-p.y*7.));
  frag=vec4(c,1);
 }else if(operation==7){ // Curl.
  float w=.5*(texture(velocity,R).y-texture(velocity,L).y-texture(velocity,T).x+texture(velocity,B).x);
  frag=vec4(w,0,0,1);
 }else if(operation==8){ // Vorticity confinement restores fine eddies lost to advection.
  vec2 grad=.5*vec2(abs(texture(curl,R).x)-abs(texture(curl,L).x),abs(texture(curl,T).x)-abs(texture(curl,B).x));
  grad/=length(grad)+.0001;
  float w=texture(curl,uv).x;
  vec2 force=vec2(grad.y,-grad.x)*w*2.*sqrt(detail);
  frag=vec4(clamp(texture(velocity,uv).xy+force*dt,vec2(-90),vec2(90)),0,1);
 }else{frag=vec4(0);}
}
`;

export const particleVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 particle;
layout(location=1) in vec3 particleTint;
uniform vec2 resolution;
uniform float time;
uniform float streakX, streakY;
uniform float streakWidth, cameraPitch, cameraTravel, terrainScale, waveWidth, waveStrength, particleScale;
uniform float nearBrightness, farBrightness;
uniform highp int waveCount;
uniform vec4 waves[32];
uniform highp int spritePart;
out vec3 tint;
out float opacity;
out vec2 spritePosition;
flat out float spriteSize;
flat out float armWidth;
float terrain(vec2 p){return .65*sin(p.x*.17+p.y*.12)+.45*sin(p.x*.34-p.y*.08)+.18*cos(p.x*.7+p.y*.25);}
void main(){
 float x=particle.x;
 float initialZ=particle.y;
 float z=mod(initialZ-time*2.6,100.);
 float worldZ=z+time*2.6;
 float y=terrain(vec2(x,worldZ)/terrainScale)+particle.z;
 x-=sin(time*.07)*2.;
 // Emission positions and radii use a real-time clock, independent of camera speed.
 float wave=0.;
 for(int i=0;i<32;i++){
  if(i>=waveCount||waveStrength<=0.)break;
  vec4 pulse=waves[i];
  vec2 delta=vec2(particle.x,worldZ)-pulse.xy;
  float distanceToFront=abs(length(delta)-pulse.z);
  // Keep a hollow ring while its radius is small instead of lighting a disk.
  // Use the full XZ circle, including waves overtaken by a moving camera.
  float width=max(.01,min(waveWidth,pulse.z*.18));
  float ring=exp(-pow(distanceToFront/width,2.))*smoothstep(0.,.3,pulse.w);
  wave=max(wave,ring);
 }
 float boost=wave*waveStrength;
 // The pulse stays anchored at its emission point as the camera moves on.
 y-=2.6;
 // Approach from the distance without wrapping the particle field or moving terrain.
 z-=cameraTravel;
 float pitch=radians(cameraPitch);
 float cy=y*cos(pitch)+z*sin(pitch),cz=z*cos(pitch)-y*sin(pitch);
 vec2 projected=vec2(x/(resolution.x/resolution.y),cy)*1.55/max(cz,.1);
 spriteSize=clamp(particle.w*particleScale/max(cz,1.)*resolution.y/900.,2.,32.);
 // Three thin billboard pieces form one cross sprite. Unlike one huge square,
 // long arms do not rasterize all the empty corner pixels or hit point-size limits.
 const vec2 corners[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
 armWidth=max(.035,.44/spriteSize)*streakWidth*(1.+boost*1.5);
 float halfWidth=armWidth*3.4;
 vec2 extent=spritePart==1?vec2(streakX,halfWidth):spritePart==2?vec2(halfWidth,streakY):vec2(1);
 spritePosition=corners[gl_VertexID]*extent;
 gl_Position=vec4(projected+(spritePart==0?vec2(0):spritePosition*spriteSize/resolution),0,1);
 gl_PointSize=spriteSize;
 opacity=exp(-cz*.029)*smoothstep(.4,3.,cz)*(1.-smoothstep(85.,100.,z))*.7*(1.+boost);
 // Sparse foreground particles need their own gain; global intensity also
 // amplifies the many overlapping particles near the horizon.
 opacity*=mix(nearBrightness,farBrightness,smoothstep(6.,24.,cz));
 tint=mix(particleTint,vec3(.55,.9,1.),min(boost*.25,.75));
}
`;

export const particleFragment = `#version 300 es
precision highp float;
in vec3 tint;in float opacity;
in vec2 spritePosition;
flat in float spriteSize;
flat in float armWidth;
uniform float intensity;
uniform float streakX, streakY;
uniform highp int spritePart;
uniform float lightTheme;
out vec4 frag;
void main(){
 vec2 p=spritePart==0?(gl_PointCoord-.5)*2.:spritePosition;
 float pixel=2./spriteSize;
 float coreWidth=max(.09,pixel*.4);
 float core=exp(-dot(p,p)/(coreWidth*coreWidth))*1.1;
 float halo=exp(-dot(p,p)*14.)*.06;
 float emission;
 if(spritePart==0){
  emission=(core+halo)*(1.-smoothstep(.72,1.,max(abs(p.x),abs(p.y))));
 }else{
  float along=spritePart==1?abs(p.x)/streakX:abs(p.y)/streakY;
  float across=spritePart==1?p.y:p.x;
  emission=.3*exp(-across*across/(armWidth*armWidth)-along*3.5)*(1.-smoothstep(.72,1.,along));
 }
 float a=emission*opacity*intensity;
 vec3 c=mix(tint,mix(vec3(.1,.2,.25),tint,.4),lightTheme);
 // Premultiplied output: smoothly move from additive to alpha blending.
 float alpha=min(a,1.);
 frag=vec4(c*mix(a,alpha,lightTheme),alpha*lightTheme);
}
`;

export const particleSky = common + `
uniform float cameraPitch;
void main(){
 float horizon=.5+.775*tan(radians(cameraPitch));
 float haze=exp(-pow((uv.y-horizon)*9.,2.));
 vec3 c=vec3(.006,.013,.025)+vec3(.012,.027,.039)*haze;
 frag=vec4(mix(c,lightBase-c*2.,lightTheme),1);
}
`;

// Blend once over the finished frame, outside all scene history/transition passes.
export const vignette = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 frag;
uniform float amount;
void main(){
 float edge=smoothstep(.18,.71,length(uv-.5));
 frag=vec4(0.,0.,0.,amount*edge);
}
`;

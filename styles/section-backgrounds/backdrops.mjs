// Shared base colors make the scene swap invisible while rectangles come and go.
export const backdrops = `
vec3 graphicsBackdrop(vec2 uv, vec2 resolution, float lightTheme) {
 vec2 screen=(uv-.5)*vec2(resolution.x/resolution.y,1.);
 vec3 pearl=mix(vec3(.86,.90,.94),vec3(.90,.88,.94),smoothstep(0.,1.,uv.x));
 pearl=mix(pearl,vec3(.94,.95,.97),.16*exp(-length(screen-vec2(-.4,.05))*2.));
 vec3 dark=mix(vec3(.016,.030,.057),vec3(.038,.026,.065),smoothstep(0.,1.,uv.x));
 return mix(1.-exp(-dark),pearl,lightTheme);
}
vec3 videoBackdrop(vec2 uv, vec2 resolution, vec3 lightBase, float lightTheme, float prismLight) {
 vec2 p=vec2(uv.x,1.-uv.y);
 float d=length((p-vec2(.55,.44))*resolution)/(max(resolution.x,resolution.y)*.65);
 vec3 dark=mix(vec3(16,26,42),vec3(7,11,18),clamp(d,0.,1.))/255.;
 vec3 blueGray=mix(vec3(.80,.84,.89),vec3(.70,.75,.83),clamp(d,0.,1.));
 blueGray+=vec3(.018,-.006,.012)*smoothstep(.25,.95,p.x);
 return mix(dark,mix(lightBase,blueGray,prismLight),lightTheme);
}
`;

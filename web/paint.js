// このSTLの元座標に合わせた塗装。形状や三角形は変更しない。
export function applyPaint(THREE, material, geometry) {
 geometry.setAttribute('paintPosition', geometry.attributes.position.clone());
 const uniforms = { uVoice:{value:0}, uPaint:{value:1} };
 material.onBeforeCompile = shader => {
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader = 'attribute vec3 paintPosition; varying vec3 vPaint;\n'+shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPaint=paintPosition;');
  shader.fragmentShader = `varying vec3 vPaint;
  uniform float uVoice; uniform float uPaint;
  float ellipseMask(vec2 p, vec2 radii) {return 1.-smoothstep(.92,1.02,length(p/radii));}
  float roundBox(vec2 p,vec2 size,float r) {vec2 q=abs(p)-size+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec3 p=vPaint;
  vec2 face=vec2(.94*(23.-p.y)-.342*(p.z-65.),.342*(23.-p.y)+.94*(p.z-65.));
  float front=1.-smoothstep(12.,15.,p.x);
  float panel=(1.-smoothstep(-.15,.15,roundBox(face,vec2(20.,15.3),8.)))*front;
  vec2 e1=vec2(.94*(30.8-p.y)-.342*(p.z-65.),.342*(30.8-p.y)+.94*(p.z-65.));
  vec2 e2=vec2(.94*(19.7-p.y)-.342*(p.z-60.9),.342*(19.7-p.y)+.94*(p.z-60.9));
  float eyes=max(ellipseMask(e1,vec2(3.4,1.85)),ellipseMask(e2,vec2(3.4,1.85)))*panel;
  float antenna=smoothstep(93.8,94.2,p.z);
  float boots=1.-smoothstep(6.,7.,p.z);
  float badge=ellipseMask(vec2(p.y-32.,p.z-37.),vec2(3.,2.))*front;
  float cuffs=(1.-smoothstep(1.1,1.6,abs(p.z-52.)))*smoothstep(50.,52.,p.y);
  float blue=max(max(eyes,antenna),max(boots,max(badge,cuffs)));
  float neck=(1.-smoothstep(1.3,2.,abs(p.z-44.)))*(1.-smoothstep(10.,13.,abs(p.y-31.)));
  vec3 coat=vec3(.83,.87,.92);
  coat=mix(coat,vec3(.003,.007,.015),panel);
  coat=mix(coat,vec3(.025,.04,.065),neck);
  coat=mix(coat,vec3(.008,.22,.8),blue);
  diffuseColor.rgb=mix(diffuseColor.rgb,coat,uPaint);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.005,.24,1.)*blue*(.35+uVoice*2.0),uPaint);
  `);
 };
 return uniforms;
}

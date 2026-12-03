import * as THREE from 'three';
import { applyPaint } from './paint.js';
import { STLLoader } from './vendor/STLLoader.js';
const mascot = document.getElementById('mascot');
const art = document.getElementById('art');
const status = document.getElementById('render-status');
const motion = new VoiceMotion();
let state = { level: 0, active: false, settings: { threshold:.025, gain:2.5, motion:.7, yaw:90, tilt:0, upAxis:'z', tint:'painted' } };
let received = 0;
const events = new EventSource('/events');
events.addEventListener('state', event => {
 state = JSON.parse(event.data); received = performance.now();
 const s = state.settings;
 mascot.style.width = `${s.size}px`; mascot.style.bottom = `${s.bottom}px`;
 mascot.style.left = s.side === 'left' ? `${s.inset}px` : 'auto';
 mascot.style.right = s.side === 'right' ? `${s.inset}px` : 'auto';
});
events.onerror = () => { state.level=0; state.active=false; };
try {
 const renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true, powerPreference:'low-power' });
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 renderer.setClearColor(0x000000,0);
 renderer.outputColorSpace = THREE.SRGBColorSpace;
 renderer.toneMapping = THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure = 1.3;
 renderer.domElement.setAttribute('aria-label','アップロードしたSTLの3D表示');
 art.append(renderer.domElement);
 const scene = new THREE.Scene();
 const camera = new THREE.OrthographicCamera(-1.6,1.6,1.05,-1.05,.1,50);
 camera.position.set(0,.5,8); camera.lookAt(0,.5,0);
 scene.add(new THREE.HemisphereLight(0xc5eafa,0x253443,2.2));
 const key = new THREE.DirectionalLight(0xfff2df,3.5);key.position.set(-3,5,5);scene.add(key);
 const rim = new THREE.DirectionalLight(0x55e7d1,3);rim.position.set(3,2,-3);scene.add(rim);
 const fill = new THREE.DirectionalLight(0xabb9ff,1.5);fill.position.set(3,0,4);scene.add(fill);
 const geometry = await new STLLoader().loadAsync('/model.stl');
 if (!geometry.attributes.position?.count) throw Error('STLに頂点がありません');

 const material = new THREE.MeshStandardMaterial({color:0x619c91,metalness:.25,roughness:.3,emissive:0x22bfa1,emissiveIntensity:.05});
 const paint = applyPaint(THREE,material,geometry);
 const original = geometry.clone();
 const mesh = new THREE.Mesh(geometry,material);
 const pivot = new THREE.Group();pivot.add(mesh);scene.add(pivot);
 let axis;
 function orient(next) {
  geometry.copy(original);
  if(next === 'z')geometry.rotateX(-Math.PI/2);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  if(size.y<=0 || !Number.isFinite(size.y))throw Error('STLの高さが不正です');
  geometry.center();geometry.scale(3/size.y,3/size.y,3/size.y);
  geometry.computeBoundingSphere();axis=next;
 }
 orient(state.settings.upAxis);
 const resize = new ResizeObserver(() => {
  const width = art.clientWidth, height = art.clientHeight;
  if(!width || !height)return;
  renderer.setSize(width,height,false);
  const halfHeight=1.06, halfWidth=halfHeight*width/height;
  camera.left=-halfWidth;camera.right=halfWidth;camera.top=halfHeight;camera.bottom=-halfHeight;camera.updateProjectionMatrix();
 });
 resize.observe(art);
 renderer.domElement.dataset.ready='true';
 renderer.domElement.dataset.triangles=String(geometry.attributes.position.count/3);
 status.hidden=true;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let previous=performance.now(),lastRender=0,closed=false;
 renderer.domElement.addEventListener('webglcontextlost', event => {event.preventDefault();closed=true;status.hidden=false;status.textContent='3D描画が中断されました。ソースを再読み込みしてください。';});
 function frame(now) {
  if(closed)return;
  requestAnimationFrame(frame);
  if(now-lastRender<1000/30)return;
  lastRender=now;
  const pose=motion.update(state.active && now-received<1000 ? state.level:0,state.settings,(now-previous)/1000);previous=now;
  const s=state.settings;
  if(axis!==s.upAxis)orient(s.upAxis);
  const amount=reduced.matches?0:s.motion;
  pivot.rotation.set(THREE.MathUtils.degToRad(s.tilt),THREE.MathUtils.degToRad(s.yaw)+Math.sin(now/1700)*.035*amount,Math.sin(now/1500)*.008*amount);
  pivot.position.y=Math.sin(now/650)*.012*amount+pose.amount*.015*amount;
  material.color.setHex(s.tint==='silver'?0xb9cbd9:0x619c91);
  material.emissiveIntensity=.035+pose.amount*.65;
  paint.uPaint.value=s.tint==='painted'?1:0;
  paint.uVoice.value=pose.amount;
  renderer.domElement.dataset.palette=s.tint;
  mascot.classList.toggle('speaking',pose.open);
  renderer.domElement.dataset.energy=pose.amount.toFixed(3);
  renderer.domElement.dataset.yaw=String(s.yaw);
  renderer.render(scene,camera);
 }
 requestAnimationFrame(frame);
 window.addEventListener('pagehide',()=>{closed=true;events.close();resize.disconnect();geometry.dispose();original.dispose();material.dispose();renderer.dispose();},{once:true});
} catch(error) {
 status.hidden=false;
 status.textContent=`3D表示を開始できません：${error.message}。OBSのブラウザソースとハードウェアアクセラレーションを確認してください。`;
 mascot.dataset.error='true';
 console.error(error);
}

import * as T from 'three';
import {OrbitControls} from './vendor/three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js';
import {EffectComposer} from './vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from './vendor/three/examples/jsm/postprocessing/RenderPass.js';
import {GTAOPass} from './vendor/three/examples/jsm/postprocessing/GTAOPass.js';
import {OutputPass} from './vendor/three/examples/jsm/postprocessing/OutputPass.js';
const mount=document.querySelector('#stone-viewer');
const camera=new T.PerspectiveCamera(26,1,.08,24);
camera.position.set(-2.42,0.012,0.02);
const scene=new T.Scene();scene.background=new T.Color('white');
const poster=()=>{mount.style.background="white url('./meta.jpg') center / contain no-repeat";};
function start(){
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));
const canvas=renderer.domElement;canvas.setAttribute('aria-label','Interactive 3D scan of Stone of Sex. Use the arrow keys to rotate and plus or minus to zoom.');
canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.style.cssText='display:block;touch-action:none';mount.append(canvas);
const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.minDistance=.55;controls.maxDistance=7;
scene.add(new T.AmbientLight(0xffffff,1.90));
for(const [i,x,y,z] of [[1.52,-3,4,2],[.24,-2,1,-2]]){
 const l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l);
}
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const ao=new GTAOPass(scene,camera,1,1,undefined,{radius:.085,thickness:.085,scale:1.6,samples:16,distanceFallOff:.85});
ao.blendIntensity=1.23;composer.addPass(ao);composer.addPass(new OutputPass());
let ready=false,pending=false;
function draw(){if(ready&&!pending){pending=true;requestAnimationFrame(()=>{pending=false;composer.render();});}}
function resize(){const {clientWidth:w,clientHeight:h}=mount;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);composer.setSize(w,h);draw();}
new ResizeObserver(resize).observe(mount);controls.addEventListener('change',draw);
canvas.addEventListener('keydown',e=>{
 const offsets={ArrowLeft:[-.09,0,1],ArrowRight:[.09,0,1],ArrowUp:[0,-.09,1],ArrowDown:[0,.09,1],'+':[0,0,.89],'=':[0,0,.89],'-':[0,0,1.12]};
 if(!Object.hasOwn(offsets,e.key))return;
 e.preventDefault();const [theta,phi,zoom]=offsets[e.key],q=new T.Spherical().setFromVector3(camera.position);
 q.theta+=theta;q.phi=T.MathUtils.clamp(q.phi+phi,.03,Math.PI-.03);q.radius=T.MathUtils.clamp(q.radius*zoom,.55,7);
 camera.position.setFromSpherical(q);controls.update();draw();
});
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load('./sos2-web.glb',({scene:scan})=>{
 const bounds=new T.Box3().setFromObject(scan,true),center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
 const model=new T.Group();model.scale.setScalar(1/size.y);model.position.copy(center).multiplyScalar(-1/size.y);model.add(scan);
 const marble=new T.MeshLambertMaterial({color:0xf3f3f3,side:T.DoubleSide});
 scan.traverse(obj=>{if(obj.isMesh)obj.material=marble;});
 scene.add(model);ready=true;resize();
},undefined,()=>{canvas.remove();poster();});
}
try{start();}catch{poster();}

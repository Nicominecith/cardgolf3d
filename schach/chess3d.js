/* 3D-Ansicht: spiegelt das 2D-Brett (Stellung + Markierungen); die Spiellogik bleibt unverändert. */
(function(){
  const wrap=document.querySelector('.boardWrap');
  if(!wrap||!window.THREE)return;
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch(e){return;}
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(38,1,.1,100);
  const cv=renderer.domElement;
  cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:30;touch-action:none;background:#1c1a17';
  wrap.appendChild(cv);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  scene.add(new THREE.HemisphereLight(0xffffff,0x443322,.75));
  const sun=new THREE.DirectionalLight(0xffffff,.65);
  sun.position.set(4,10,5);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6});
  scene.add(sun);
  const mat=c=>new THREE.MeshStandardMaterial({color:c,roughness:.5,metalness:.1});
  const box=(w,h,d,m,x,y,z,p)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.receiveShadow=true;(p||scene).add(o);return o;};
  box(8.7,.3,8.7,mat(0x4a2f1b),0,-.22,0);
  const tiles=[];
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
    const t=box(1,.2,1,mat((r+f)%2?0xeed9b5:0x8a5a3b),f-3.5,-.1,3.5-r);
    t.userData={sq:'abcdefgh'[f]+(r+1),base:t.material.color.getHex()};tiles.push(t);
  }

  const white=mat(0xf4ead5), black=mat(0x2b2b30);
  const lathe=pts=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),24);
  const body=(h,neck)=>lathe([[0,0],[.34,0],[.34,.08],[.24,.14],[neck,h],[.22,h+.04],[.22,h+.09],[0,h+.09]]);
  const G={p:body(.42,.11),r:body(.55,.2),n:body(.34,.18),b:body(.72,.1),q:body(.92,.11),k:body(1,.12)};
  function piece(code){
    const m=code[0]==='w'?white:black, t=code[1].toLowerCase(), g=new THREE.Group();
    const add=(geo,x,y,z,rx)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.x=rx||0;o.castShadow=true;g.add(o);return o;};
    add(G[t]||G.p,0,0,0);
    const ball=(rad,y)=>add(new THREE.SphereGeometry(rad,16,12),0,y,0);
    const cube=(w,h,d,x,y,z,rx)=>add(new THREE.BoxGeometry(w,h,d),x,y,z,rx);
    if(t==='p')ball(.17,.66);
    if(t==='r')for(const [x,z] of [[.14,0],[-.14,0],[0,.14],[0,-.14]])cube(.1,.16,.1,x,.71,z);
    if(t==='b'){ball(.17,.98).scale.y=1.35;ball(.05,1.25);}
    if(t==='q'){ball(.16,1.11);add(new THREE.CylinderGeometry(.24,.15,.16,8),0,1.05,0);ball(.07,1.3);}
    if(t==='k'){ball(.15,1.18);cube(.08,.34,.08,0,1.44,0);cube(.24,.08,.08,0,1.47,0);}
    if(t==='n'){ /* Pferdekopf: Hals, Schnauze, Ohren */
      cube(.22,.46,.26,0,.62,.03,-.2);cube(.2,.2,.44,0,.82,-.1,.3);
      cube(.06,.16,.06,.07,.98,.06);cube(.06,.16,.06,-.07,.98,.06);
      if(code[0]==='b')g.rotation.y=Math.PI;
    }
    return g;
  }

  const pieces=new THREE.Group(), marks=new THREE.Group();scene.add(pieces,marks);
  const dotGeo=new THREE.CylinderGeometry(.15,.15,.04,20), ringGeo=new THREE.TorusGeometry(.43,.05,8,32), dotMat=mat(0x2f7d32), ringMat=mat(0xd83a32);
  const tint={'ov-last':0xd9c84a,'ov-selected':0x5fa8ff,'ov-check':0xe0453a};
  let lastKey='';
  function sync(){
    const pos=board.position(), flip=board.orientation()==='black';
    const ov=[...document.querySelectorAll('#overlay .ov-sq')].map(d=>{
      const c=Math.round(parseFloat(d.style.left)/12.5), r=Math.round(parseFloat(d.style.top)/12.5);
      return [xyToSquare((c+.5)/8,(r+.5)/8,board.orientation()),d.className];
    });
    const key=JSON.stringify([pos,flip,ov]);
    if(key===lastKey)return;lastKey=key;
    const at=sq=>tiles.find(t=>t.userData.sq===sq).position;
    pieces.clear();marks.clear();
    for(const sq in pos){const p=piece(pos[sq]);p.position.x=at(sq).x;p.position.z=at(sq).z;pieces.add(p);}
    tiles.forEach(t=>t.material.color.setHex(t.userData.base));
    for(const [sq,cls] of ov){
      for(const name in tint)if(cls.includes(name))tiles.find(t=>t.userData.sq===sq).material.color.setHex(tint[name]);
      const ring=cls.includes('ov-capture');
      if(ring||cls.includes('ov-dot')){
        const o=new THREE.Mesh(ring?ringGeo:dotGeo,ring?ringMat:dotMat);
        o.position.set(at(sq).x,.04,at(sq).z);if(ring)o.rotation.x=Math.PI/2;marks.add(o);
      }
    }
  }

  let angle=0, tilt=.92, on=localStorage.getItem('schach_3d')!=='0', drag=null, size=0;
  const ray=new THREE.Raycaster();
  /* Eingaben nicht an das 2D-Brett darunter weiterreichen */
  ['click','contextmenu','pointercancel','mousedown','touchstart'].forEach(n=>cv.addEventListener(n,e=>{e.stopPropagation();if(n==='contextmenu')e.preventDefault();}));
  cv.addEventListener('pointerdown',e=>{e.stopPropagation();cv.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,moved:false};});
  cv.addEventListener('pointermove',e=>{
    e.stopPropagation();if(!drag)return;
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8)drag.moved=true;
    if(drag.moved){angle-=(e.clientX-drag.px)*.01;tilt=Math.min(1.45,Math.max(.45,tilt+(e.clientY-drag.py)*.006));}
    drag.px=e.clientX;drag.py=e.clientY;
  });
  cv.addEventListener('pointerup',e=>{
    e.stopPropagation();const d=drag;drag=null;if(!d||d.moved)return;
    const r=cv.getBoundingClientRect();
    ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},camera);
    const hit=ray.intersectObjects([...tiles,...pieces.children],true)[0];
    if(!hit)return;
    let o=hit.object;while(o.parent!==scene&&o.parent!==pieces)o=o.parent;
    const sq=o.userData.sq||tiles.find(t=>t.position.x===o.position.x&&t.position.z===o.position.z).userData.sq;
    handleSquareTap(sq);
  });

  const btn=document.createElement('button');
  const apply=()=>{cv.style.display=on?'block':'none';btn.textContent=on?'2D-Ansicht':'3D-Ansicht';};
  btn.onclick=()=>{on=!on;localStorage.setItem('schach_3d',on?'1':'0');apply();};
  document.querySelector('.board-tools').appendChild(btn);apply();

  (function loop(){
    requestAnimationFrame(loop);
    const w=wrap.clientWidth;
    if(!on||!w||!board)return;
    if(w!==size){size=w;renderer.setSize(w,wrap.clientHeight,false);camera.aspect=w/wrap.clientHeight;camera.updateProjectionMatrix();}
    sync();
    const a=angle+(board.orientation()==='black'?Math.PI:0), d=14.5;
    camera.position.set(Math.sin(a)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(a)*Math.cos(tilt)*d);
    camera.lookAt(0,0,0);
    renderer.render(scene,camera);
  })();
})();

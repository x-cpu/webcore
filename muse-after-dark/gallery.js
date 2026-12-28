// The Muse After Dark: 360-degree viewer matched to the rendered camera moves.
{
const $=i=>document.getElementById(i),{works,world}=GALLERY,still=matchMedia('(prefers-reduced-motion: reduce)'),EYE=1.5,RAD=Math.PI/180,FPS=24;
const R=(t,p,ids,first,last)=>({t,p,ids,first,last}),ROOMS={
  entrance:R('The Muse After Dark','Paintings by Chris Smith. Choose one to step closer.',[10],'e1','e1'),
  garden:R('The Garden','Botanical paintings, lit one at a time.',[39,13,25,32,45,3,14],'g1','g3'),
  music:R('The Music Room','Louis Armstrong and company.',[15,12,4,31,30,8],'m1','m2'),
  faces:R('Faces & Memory','Portraits, and the people they hold on to.',[27,44,34,6,17,41,48],'f1','f2'),
  horizons:R('Horizons','Lakes, roads and evening skies.',[5,33,26,40,16,20],'h1','h2'),
  drawing:R('The Drawing Room','Studies in graphite, charcoal and oil.',[19,38,43,47,21,36],'d1','d2'),
  still:R('Still Life & Color','Small quiet objects, and two loud abstracts.',[24,2,42,46,28],'s1','s2'),
  private:R('The Private Collection','Shown for exhibition only.',[22,23,11,7,9,18,35,37],'p1','p2')};
const ORDER=Object.keys(ROOMS),ALL=ORDER.flatMap(k=>ROOMS[k].ids),LETTER={e:'entrance',g:'garden',m:'music',f:'faces',h:'horizons',d:'drawing',s:'still',p:'private'};
const nextRoom=k=>ORDER[(ORDER.indexOf(k)+1)%8],goLabel=k=>{const n=nextRoom(k);return n=='entrance'?'Walk back to the entrance':'Walk into '+ROOMS[n].t};
const roomOf=s=>LETTER[s[0]],still$=s=>s=='e1'?'entrance':s=='g1'?'garden':'room-'+s;
// markers on the floor: [target, x, y, label]
const DOOR=[1.27,.15],MARKS={e1:[['e2',.1,-1.5,'Step forward'],['g1',...DOOR,'The Garden']],e2:[['e1',.1,-4.6,'Step back'],['g1',...DOOR,'The Garden']],g1:[['g2',6.0,1.85,'Walk further in'],['e1',...DOOR,'Entrance']],g2:[['g3',8.5,1.6,'To the far wall'],['g1',2.4,1.5,'Step back']],g3:[['m1',10.75,-.75,'The Music Room'],['g2',6.2,1.7,'Step back']],
  m1:[['m2',15.6,-4.6,'Walk further in'],['f1',15.55,-8.2,'Faces & Memory'],['g3',10.75,-2.0,'The Garden']],m2:[['f1',15.55,-8.2,'Faces & Memory'],['m1',12.5,-3.5,'Step back']],
  f1:[['f2',12.0,-11.0,'Walk further in'],['h1',11.55,-15.9,'Horizons'],['m2',15.55,-9.5,'The Music Room']],f2:[['h1',11.55,-15.9,'Horizons'],['f1',15.8,-11.0,'Step back']],
  h1:[['h2',15.9,-21.6,'Walk further in'],['d1',10.6,-21.25,'The Drawing Room'],['f2',11.55,-17.3,'Faces & Memory']],h2:[['d1',10.6,-21.25,'The Drawing Room'],['h1',13.4,-18.9,'Step back']],
  d1:[['d2',6.8,-19.2,'Walk further in'],['s1',4.6,-17.8,'Still Life & Color'],['h2',9.0,-21.25,'Horizons']],d2:[['s1',4.6,-17.8,'Still Life & Color'],['d1',7.8,-22.2,'Step back']],
  s1:[['s2',4.9,-12.3,'Walk further in'],['p1',7.6,-11.0,'The Private Collection'],['d2',4.6,-16.2,'The Drawing Room']],s2:[['p1',7.6,-11.0,'The Private Collection'],['s1',4.6,-14.9,'Step back']],
  p1:[['p2',8.0,-3.9,'Walk further in'],['e1',4.7,-7.25,'Entrance'],['s2',7.6,-9.4,'Still Life & Color']],p2:[['e1',4.7,-7.25,'Entrance'],['p1',8.3,-7.4,'Step back']]};
let fmt,W,H,F={x:0,y:0,w:1,h:1},stand='e1',art=null,busy=false,run=0,view={yaw:0,pitch:0,tan:.6,shift:0},items=[],last=null;
const src=n=>`media/${fmt}/${n}.jpg`,wait=ms=>new Promise(r=>setTimeout(r,ms)),ease=t=>t*t*(3-2*t);
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const load=async u=>{for(let k=0;k<3;k++){const i=new Image;i.src=u;try{await i.decode();return}catch(e){await nap(400*(k+1))}}}; // a failed download is tried again
const toView=v=>({yaw:v[2]*RAD,pitch:0,tan:18/v[3],shift:v[4]});
const home=s=>{const w=world[fmt];return w.pose[s]?toView(w.pose[s]):s=='e1'?toView(w.view.entrance):s=='e2'?toView(w.cutview):s=='g1'?toView(w.view.garden):{yaw:(fmt=='wide'?46:56)*RAD,pitch:0,tan:fmt=='wide'?.68:.42,shift:-.03}};
const spotAt=s=>{const S=world[fmt].stand;return s=='e1'?S['e1-'+fmt]:S[s]};
const limits=()=>fmt=='wide'?[.16,.95]:[.12,.62];

// ---------- WebGL panorama ----------
const cv=$('view'),gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});let U={},tex={},shown=null;
if(gl){
  const sh=(t,c)=>{const o=gl.createShader(t);gl.shaderSource(o,c);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(o));return o},P=gl.createProgram();
  gl.attachShader(P,sh(gl.VERTEX_SHADER,`#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0,1);}`));
  gl.attachShader(P,sh(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;uniform sampler2D a,b;uniform float mixv,yaw,pitch,tanx,shift,yaw2;uniform vec4 fr;uniform float H;out vec4 o;
vec3 pick(sampler2D s,vec3 d,float y){float c=cos(y),n=sin(y);vec3 r=vec3(d.x*c+d.z*n,d.y,d.z*c-d.x*n);return textureLod(s,vec2(.5+atan(r.x,r.z)/6.28318530718,.5-asin(clamp(r.y,-1.,1.))/3.14159265359),0.).rgb;}
void main(){vec2 q=vec2(gl_FragCoord.x,H-gl_FragCoord.y);float x=((q.x-fr.x)/fr.z-.5)*2.*tanx,y=((.5-(q.y-fr.y)/fr.w)*fr.w/fr.z+shift)*2.*tanx;
vec3 d=normalize(vec3(x,y,1));float c=cos(pitch),n=sin(pitch);d=vec3(d.x,d.y*c+d.z*n,d.z*c-d.y*n);
vec3 k=pick(a,d,yaw);if(mixv>0.)k=mix(k,pick(b,d,yaw),mixv);
float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);o=vec4(k+(g-.5)/255.,1);}`));
  gl.linkProgram(P);gl.useProgram(P);const B=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,B);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const l=gl.getAttribLocation(P,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  for(const n of ['a','b','mixv','yaw','pitch','tanx','shift','fr','H'])U[n]=gl.getUniformLocation(P,n);gl.uniform1i(U.a,0);gl.uniform1i(U.b,1);
}
const pname=s=>s=='e1'?'e1-'+fmt:s;
window.PANO={};
async function pano(s){ // panoramas arrive as script files so the page also works opened straight from disk
  const n=pname(s);if(!gl)return null;if(tex[n])return tex[n];
  return tex[n]=(async()=>{
    for(let k=0;!PANO[n];k++){try{await new Promise((r,j)=>{const e=document.createElement('script');e.src=`media/pano/${n}.js`;e.onload=r;e.onerror=j;document.head.append(e)})}catch(e){if(k>1)throw e;await nap(500*(k+1))}}
    const im=new Image;im.src=PANO[n];await im.decode();delete PANO[n];
    const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),im.width,fmt=='tall'?6144:8192);let px=im;if(max<im.width){px=document.createElement('canvas');px.width=max;px.height=max/2;px.getContext('2d').drawImage(im,0,0,max,max/2)}
    const t=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,px);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t})().catch(e=>{delete tex[n];return null})}
function drop(keep){for(const n in tex)if(!keep.includes(n)){tex[n].then(t=>t&&gl.deleteTexture(t));delete tex[n]}}
let mixTo=null,mixv=0;
function draw(){
  if(gl&&shown){const d=cv.width/W;gl.viewport(0,0,cv.width,cv.height);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shown);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mixTo||shown);
    gl.uniform1f(U.mixv,mixTo?mixv:0);gl.uniform1f(U.yaw,view.yaw);gl.uniform1f(U.pitch,view.pitch);gl.uniform1f(U.tanx,view.tan);gl.uniform1f(U.shift,view.shift);gl.uniform4f(U.fr,F.x*d,F.y*d,F.w*d,F.h*d);gl.uniform1f(U.H,cv.height);gl.drawArrays(gl.TRIANGLES,0,3)}
  place()}
let asked=false;const redraw=()=>{if(!asked){asked=true;requestAnimationFrame(()=>{asked=false;draw()})}};
function project(p){const s=spotAt(stand),X=p[0]-s[0],Y=p[1]-s[1],Z=p[2]-EYE,c=Math.cos(view.yaw),n=Math.sin(view.yaw),x=X*c-Y*n,z0=X*n+Y*c,cp=Math.cos(view.pitch),sp=Math.sin(view.pitch),y=Z*cp-z0*sp,z=z0*cp+Z*sp;
  if(z<.08)return null;return[F.x+F.w*(.5+x/z/(2*view.tan)),F.y+F.h*.5-(y/z/(2*view.tan)-view.shift)*F.w]}

// ---------- layout and hotspots ----------
// On phones taller than 9:16 the picture stops short of the screen's bottom edge. While a walk plays, the live view and the film both grow to fill the screen.
let base=null,K=0,grow=0;
function fill(k){K=base.fit?k:0;const z=base.fit?1+(H/base.h-1)*K:1;F={w:base.w*z,h:base.h*z,x:(W-base.w*z)/2,y:base.y};
  for(const e of document.querySelectorAll('.frame')){const m=K?`linear-gradient(#000 ${80+20*K}%,transparent ${100+K}%)`:'';e.style.transform=K?`translateX(-50%) scale(${z})`:'';e.style.transformOrigin='top center';e.style.maskImage=e.style.webkitMaskImage=m}}
function cover(k,ms){const g=++grow,a=K;if(!base.fit||a==k)return Promise.resolve();if(still.matches)ms=0;
  return new Promise(r=>{const t0=performance.now();(function f(n){if(g!=grow)return r();const t=ms?Math.min(1,Math.max(0,(n-t0)/ms)):1;fill(a+(k-a)*ease(t));draw();t<1?requestAnimationFrame(f):r()})(t0)})}
function size(){
  W=innerWidth;H=innerHeight;const f=W/H<.85?'tall':'wide',r=f=='tall'?9/16:16/9,fit=f=='tall'&&W/H<r,w=fit?W:Math.max(W,H*r);
  base={w,h:w/r,x:(W-w)/2,y:fit?0:(H-w/r)/2,fit};for(const e of document.querySelectorAll('.frame')){e.style.width=w+'px';e.style.height=w/r+'px';e.classList.toggle('fit',fit)}
  fill(K);$('dim').className=art?'on':'';
  const d=Math.min(devicePixelRatio||1,2);cv.width=W*d;cv.height=H*d;
  if(f!=fmt){const first=!fmt;fmt=f;run++;busy=false;$('vid').className='';$('vid').pause();$('front').className='';if(!first&&art)$('front').src=src('close-'+art);if(!first&&art)$('front').className='on';arrive(stand,home(stand),true)}
  document.body.className=fmt+(art?' at-art':'')+(busy?' busy':'');redraw()}
function state(){document.body.className=fmt+(art?' at-art':'')+(busy?' busy':'');const R=ROOMS[roomOf(stand)];
  $('room').hidden=!!art;$('info').hidden=!art||busy;$('rt').textContent=R.t;$('rp').textContent=R.p;$('go').textContent=goLabel(roomOf(stand));$('spots').hidden=!!art;
  if(art){const w=works[art];$('it').textContent=w.title;$('im').textContent=w.medium;$('im').hidden=!w.medium;$('is').textContent=w.size;$('il').href=w.url;$('front').alt=w.title+' by Chris Smith, hanging in the gallery'}else $('front').alt=''}
const sees=s=>world[fmt].see[pname(s)].filter(i=>ROOMS[roomOf(s)].ids.includes(i)||s[0]=='e'&&i==39);
function buttons(){$('spots').innerHTML='';items=[];
  const add=(cls,label,fn,pts)=>{const b=document.createElement('button'),t=document.createElement('span');b.className='spot '+cls;t.textContent=label;if(cls=='art')b.append(document.createElement('i'));b.append(t);b.onclick=()=>{if(!moved&&!busy)fn()};$('spots').append(b);items.push({b,pts,floor:cls=='floor'})};
  for(const i of sees(stand))add('art',works[i].title,()=>see(i),world[fmt].art[i]);
  for(const [to,x,y,l] of MARKS[stand])add('floor',l,()=>goTo(to),[[x,y,0]])}
function place(){for(const o of items){const q=o.pts.map(project);let show=q.every(Boolean);if(show){const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),e=Math.max(...ys);
    show=o.floor?a>20&&a<W-20&&c>70&&c<H-20:b>18&&a<W-18&&e>0&&c<H&&b-a>10;if(show){o.b.style.transform=`translate(${a}px,${c}px)`;if(!o.floor){o.b.style.width=b-a+'px';o.b.style.height=e-c+'px'}}}
    o.b.style.visibility=show?'':'hidden'}}

// ---------- moving ----------
async function arrive(s,v,quick){const k=run;stand=s;view={...v};const w=world[fmt];if(s!='e2'&&s!='g2'&&s!='g3')$('back').src=src(still$(s));buttons();state();
  const t=await pano(s);if(k!=run&&!quick)return;if(stand==s){if(t)shown=t;cv.style.visibility=t?'':'hidden';draw();ahead()}}
function ahead(){const next=MARKS[stand].map(m=>m[0]);drop([stand,...next].map(pname));next.forEach(pano);ROOMS[roomOf(stand)].ids.forEach(i=>load(src('close-'+i)))}
function turn(to,ms){ // shortest way round
  const a={...view};let d=(to.yaw-a.yaw)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;vel=[0,0];
  if(still.matches)ms=0;const far=Math.abs(d)+Math.abs(to.pitch-a.pitch)+Math.abs(to.tan-a.tan);if(far<.002)ms=0;else if(ms)ms*=Math.min(1.6,.5+far*.6);
  return new Promise(r=>{const t0=performance.now();(function f(n){const t=ms?Math.min(1,(n-t0)/ms):1,e=ease(Math.max(0,t));view={yaw:a.yaw+d*e,pitch:a.pitch+(to.pitch-a.pitch)*e,tan:a.tan+(to.tan-a.tan)*e,shift:a.shift+(to.shift-a.shift)*e};draw();t<1?requestAnimationFrame(f):r()})(t0)})}
async function film(name,from,to){ // plays part of a rendered walk over the matching view
  const V=$('vid');if(still.matches)return false;
  if(!V.src.endsWith(`${fmt}/${name}.mp4`)){V.src=`media/${fmt}/${name}.mp4`}
  return new Promise(res=>{let done=false;const end=ok=>{if(!done){done=true;V.onended=V.onerror=V.ontimeupdate=null;V.pause();res(ok)}};V.onerror=()=>end(false);V.onended=()=>end(true);
    const go=()=>V.play().then(()=>{const reveal=()=>V.classList.add('on');V.requestVideoFrameCallback?V.requestVideoFrameCallback(reveal):reveal();if(to!=null){const chk=()=>{if(done)return;V.currentTime>=to-.02?end(true):requestAnimationFrame(chk)};chk()}},()=>end(false));
    const start=()=>{if(from>0){V.onseeked=()=>{V.onseeked=null;go()};V.currentTime=from}else{V.currentTime=0;go()}};V.readyState>=1?start():V.onloadedmetadata=()=>{V.onloadedmetadata=null;start()}})}
async function step(to,v){const t=await pano(to);if(!t){return arrive(to,v)}const p=spotAt(to),s=spotAt(stand),h=Math.atan2(p[0]-s[0],p[1]-s[1]),fwd=Math.cos(h-view.yaw)>0;
  if(!still.matches){mixTo=t;const a={...view};await new Promise(r=>{const t0=performance.now();(function f(n){const q=Math.min(1,Math.max(0,(n-t0)/900));view.tan=a.tan*(1+(fwd?-.22:.18)*ease(q));mixv=ease(Math.max(0,q*1.6-.6));draw();q<1?requestAnimationFrame(f):r()})(t0)})}
  shown=t;mixTo=null;mixv=0;const keep=v||{...view,tan:home(to).tan};const z={...view};stand=to;view=z;buttons();state();await turn(keep,500)}
// rendered walks: arrival point -> [film, where it starts]
const FILMS={g1:['walk','e1'],m1:['to-music','g3'],f1:['to-faces','m2'],h1:['to-horizons','f2'],d1:['to-drawing','h2'],s1:['to-still','d2'],p1:['to-private','s2']};
const filmFor=(to,at)=>to=='e1'?(at[0]=='p'?['to-entrance','p2']:at[0]=='g'?['back','g1']:null):FILMS[to]&&FILMS[to][1][0]==at[0]?FILMS[to]:null;
async function goTo(to){if(busy||to==stand)return;busy=true;state();hint();const k=run,cut=world[fmt].cut/FPS,f=filmFor(to,stand);let ok=true;
  if(to=='e2'){await Promise.all([turn(home('e1'),600),cover(1,600)]);ok=await film('walk',0,cut);if(k!=run)return;if(!ok&&gl)await step('e2',home('e2'));await arrive('e2',home('e2'))}
  else if(f){const from=stand=='e2'?'e2':f[1];if(stand!=from)await step(from,home(from));else await Promise.all([turn(home(from),700),cover(1,600)]);await cover(1,300);if(k!=run)return;pano(to);ok=await film(f[0],from=='e2'?cut:0);if(k!=run)return;if(!ok&&gl)await step(to,home(to));await arrive(to,home(to))}
  else await step(to,to=='g2'&&stand=='g1'||roomOf(to)!=roomOf(stand)||to=='g3'||to[1]=='2'&&to!='g2'||to[1]=='1'?home(to):null);
  $('vid').className='';if(k!=run)return;cover(0,900);busy=false;state();cueNext()}
async function jump(room){const to=ROOMS[room].first;$('rooms').close();if(busy)return;busy=true;state();hint();const k=run,ms=still.matches?0:450;
  if(art){$('front').className='';$('dim').className='';art=null}cv.style.transition=`opacity ${ms}ms`;cv.style.opacity=0;$('back').style.opacity=0;await wait(ms);await arrive(to,home(to));cv.style.opacity=1;$('back').style.opacity=1;await wait(ms);if(k!=run)return;busy=false;state();cueNext()}
const cueNext=()=>{const r=nextRoom(roomOf(stand));cue(r=='garden'?'walk':'to-'+r)};
function cue(n){const V=$('vid');if(!still.matches&&!V.src.endsWith(`${fmt}/${n}.mp4`)){V.src=`media/${fmt}/${n}.mp4`;V.load()}}
async function see(i){if(busy)return;const from=art;busy=true;hint();if(!from)last={...view};state();const k=run,f=$('front');await load(src('close-'+i));if(k!=run)return;
  if(!from&&i==10&&stand=='e1'&&!still.matches){await Promise.all([turn(home('e1'),600),cover(1,600)]);if(await film('zoom',0)){$('dim').className='on now';f.src=src('close-10');await f.decode().catch(()=>{});f.style.transition='none';f.className='on';f.offsetWidth;f.style.transition='';$('vid').className='';await cover(0,500);if(k!=run)return;art=i;busy=false;state();$('il').focus({preventScroll:true});return}cover(0,400)}
  if(!from){const q=world[fmt].art[i],s=spotAt(stand),c=[0,1,2].map(j=>q.reduce((a,p)=>a+p[j],0)/4),dx=c[0]-s[0],dy=c[1]-s[1];turn({yaw:Math.atan2(dx,dy),pitch:Math.atan2(c[2]-EYE,Math.hypot(dx,dy)),tan:Math.max(limits()[0],view.tan*.55),shift:0},800);await wait(still.matches?0:450);f.src=src('close-'+i);await f.decode().catch(()=>{});f.className='on';$('dim').className='on'}
  else{f.className='';await wait(still.matches?0:500);if(k!=run)return;await load(src('close-'+i));if(k!=run)return;f.src=src('close-'+i);await f.decode().catch(()=>{});f.className='on';$('dim').className='on'}
  await wait(still.matches?0:700);if(k!=run)return;art=i;busy=false;state();$('il').focus({preventScroll:true})}
async function out(){if(busy||!art)return;busy=true;const z=art==10&&stand=='e1',f=$('front'),k=run;$('info').hidden=true;
  if(z&&!still.matches){view=home('e1');draw();await cover(1,400);$('dim').className='';const p=film('zoom-back',0);await wait(60);f.style.transition='none';const ok=await Promise.race([p,wait(150)]);f.className='';f.offsetWidth;f.style.transition='';if(ok!==false)await p}
  else{$('dim').className='';if(!sees(stand).includes(art)){const h=ROOMS[ORDER.find(q=>ROOMS[q].ids.includes(art))].first;art=null;await arrive(h,home(h))}else{view={...last};draw()}f.className='';await wait(still.matches?0:700)}
  if(k!=run)return;art=null;busy=false;$('vid').className='';state();draw();cover(0,700);cueNext()}

// ---------- mouse, touch, keys ----------
let vel=[0,0],moved=false,pts=new Map,pinch=0,hinted=false;const stage=$('stage');
if(matchMedia('(pointer: coarse)').matches)$('hint').textContent='Swipe to look around. Pinch to zoom. Tap a ring on the floor to walk.';
function hint(){if(!hinted){hinted=true;$('hint').className='off'}}
const clampV=()=>{const l=limits();view.pitch=Math.max(-.95,Math.min(.95,view.pitch));view.tan=Math.max(l[0],Math.min(l[1],view.tan))};
function look(dx,dy){view.yaw-=dx/F.w*2*view.tan;view.pitch+=dy/F.w*2*view.tan;clampV();redraw()}
stage.addEventListener('pointerdown',e=>{if(busy||art)return;pts.set(e.pointerId,[e.clientX,e.clientY,e.clientX,e.clientY]);moved=false;vel=[0,0]});
addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p||busy||art)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];if(!moved&&Math.hypot(e.clientX-p[2],e.clientY-p[3])<6)return;moved=true;stage.classList.add('drag');hint();p[0]=e.clientX;p[1]=e.clientY;
  if(pts.size==2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch){view.tan*=pinch/d;clampV();redraw()}pinch=d}else{look(dx,dy);vel=[dx,dy]}});
const up=e=>{if(!pts.delete(e.pointerId))return;pinch=0;if(!pts.size){stage.classList.remove('drag');if(moved&&!still.matches)glide();setTimeout(()=>moved=false,0)}};addEventListener('pointerup',up);addEventListener('pointercancel',up);
function glide(){if(busy||art||pts.size||Math.hypot(...vel)<.3)return;look(...vel);vel=vel.map(v=>v*.92);requestAnimationFrame(glide)}
stage.addEventListener('wheel',e=>{e.preventDefault();if(busy||art)return;view.tan*=Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.0016);clampV();hint();redraw()},{passive:false});
addEventListener('keydown',e=>{if($('list').open||$('rooms').open||busy)return;if(art){if(e.key=='Escape')out();if(e.key=='ArrowRight')$('next').click();return}const m={ArrowLeft:[70,0],ArrowRight:[-70,0],ArrowUp:[0,50],ArrowDown:[0,-50]}[e.key];if(m){e.preventDefault();hint();look(...m)}if(e.key=='+'||e.key=='=')stage.dispatchEvent(new WheelEvent('wheel',{deltaY:-60}));if(e.key=='-')stage.dispatchEvent(new WheelEvent('wheel',{deltaY:60}))});
$('go').onclick=()=>goTo(ROOMS[nextRoom(roomOf(stand))].first);$('back2').onclick=out;$('next').onclick=()=>{see(ALL[(ALL.indexOf(art)+1)%ALL.length])};
$('openr').onclick=()=>$('rooms').showModal();$('closer').onclick=()=>$('rooms').close();
for(const k of ORDER){const b=document.createElement('button'),m=new Image,t=document.createElement('b'),n=document.createElement('small');b.className='room';m.src=`media/thumb/${ROOMS[k].ids[0]}.jpg`;m.alt='';m.loading='lazy';t.textContent=k=='entrance'?'Entrance':ROOMS[k].t;n.textContent=ROOMS[k].ids.length==1?'1 work':ROOMS[k].ids.length+' works';b.append(m,t,n);b.onclick=()=>jump(k);$('rl').append(b)}
$('open').onclick=()=>$('list').showModal();$('close').onclick=()=>$('list').close();
for(const k of ORDER){const t=k=='entrance'?'Entrance':ROOMS[k].t,ids=ROOMS[k].ids;const h=document.createElement('h3'),g=document.createElement('div');h.textContent=t;g.className='grid';for(const i of ids){const w=works[i],a=document.createElement('a'),m=new Image,b=document.createElement('b'),s=document.createElement('small');a.href=w.url;m.src=`media/thumb/${i}.jpg`;m.alt='';m.loading='lazy';b.textContent=w.title;s.textContent=w.size;a.append(m,b,s);g.append(a)}$('lb').append(h,g)}
$('front').src='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
addEventListener('resize',size);size();cue('walk');
window.__gallery={get s(){return{stand,art,busy,view:{...view},pano:!!shown,fmt}},project,spots:()=>items.length,goTo,jump,see,home,marks:MARKS};
}

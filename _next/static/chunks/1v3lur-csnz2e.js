(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,85824,a=>{"use strict";var b=a.i(91788);let c=`#version 300 es
in vec3 aPos;      // play-zone pixels: x ∈ [0, 2W], y ∈ [0, H], z = depth px
in vec3 aNormal;
in vec2 aUv;
uniform vec2 uResolution;  // (2W, H + 2\xb7pad)
uniform float uDepth;      // depth range used to normalise z into clip space
out vec3 vNormal;
out vec2 vUv;
void main() {
  vec2 p = aPos.xy / uResolution;          // 0..1
  vec2 clip = vec2(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0);
  // Higher z (toward the viewer) → smaller clip z → drawn in front.
  float z = clamp(-aPos.z / uDepth, -1.0, 1.0);
  gl_Position = vec4(clip, z, 1.0);
  vNormal = aNormal;
  vUv = aUv;
}`,d=`#version 300 es
precision highp float;
in vec3 vNormal;
in vec2 vUv;
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform bool uHasBack;
uniform vec3 uLightDir;
uniform float uShadow;      // self-shadow strength on the curl (0–1, = shadowOpacity)
uniform vec3 uShadowColor;  // shadow tint (= shadowColor), default near-black
out vec4 fragColor;
void main() {
  vec3 N = normalize(vNormal);
  // Pick the face by which way the surface actually faces the viewer (robust
  // through the 3D deform + rotation, unlike gl_FrontFacing/winding): the part
  // still facing us shows the front; the wrapped-over part (facing away) shows
  // the back, mirrored so it reads correctly.
  bool front = N.z >= 0.0;
  vec3 Nl = front ? N : -N;                // lighting normal always toward viewer
  vec4 base;
  if (front) {
    base = texture(uFront, vUv);
  } else {
    base = uHasBack ? texture(uBack, vec2(1.0 - vUv.x, vUv.y)) : vec4(1.0, 1.0, 1.0, 1.0);
  }
  vec3 L = normalize(uLightDir);
  vec3 V = vec3(0.0, 0.0, 1.0);            // orthographic view, looking at +z
  float diff = max(dot(Nl, L), 0.0);
  vec3 R = reflect(-L, Nl);
  float spec = pow(max(dot(R, V), 0.0), 80.0);  // tight glossy ridge at the roll apex
  // Normalized to the FLAT-page response (a flat page facing the viewer has
  // diff = L.z): a page lying flat reads EXACTLY its base color — the same
  // value as the DOM face it hands off to at the start and end of a turn.
  // Without this the landed page sat at ~94% brightness and the handoff
  // popped ~6% brighter in one frame (read as "a shadow vanishing").
  float flatLight = 0.58 + 0.42 * max(L.z, 0.0);
  float light = (0.58 + 0.42 * diff) / flatLight;
  // Edge-on-ness: 0 when the surface lies flat (facing the viewer OR fully
  // turned over onto the far side), 1 at the vertical roll ridge. Both the back
  // darkening and the self-shadow scale by it, so they peak at the ridge and
  // fade to nothing as the page flattens onto either side — the wrapped-over
  // back no longer stays dark through the whole turn and then pops bright at the
  // DOM handoff. On the front face (N.z ≥ 0) this equals the previous (1 − N.z).
  float edge = 1.0 - abs(N.z);
  if (!front) {
    light *= mix(1.0, 0.82, edge);         // curled-under back darkens at the ridge, bright once flat
  }
  vec3 rgb = base.rgb * clamp(light, 0.0, 1.3) + vec3(spec * 0.6); // additive specular highlight
  // Self-shadow on the curling page, tinted TOWARD uShadowColor (= shadowColor),
  // the same quantity shadowOpacity shades on the lifted flap in the flat
  // variant. Peaks at the ridge, zero on the flat resting region. The default
  // shadowColor is near-black, so this matches the old darken-toward-black look.
  rgb = mix(rgb, uShadowColor, uShadow * 0.5 * edge);
  fragColor = vec4(rgb, base.a);
}`;function e(a,b,c){let d=a.createShader(b);if(a.shaderSource(d,c),a.compileShader(d),!a.getShaderParameter(d,a.COMPILE_STATUS)){let b=a.getShaderInfoLog(d);throw a.deleteShader(d),Error(`Curl WebGL shader compile failed: ${b}`)}return d}function f(a){let b=a.createTexture();return a.bindTexture(a.TEXTURE_2D,b),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MIN_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_MAG_FILTER,a.LINEAR),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_S,a.CLAMP_TO_EDGE),a.texParameteri(a.TEXTURE_2D,a.TEXTURE_WRAP_T,a.CLAMP_TO_EDGE),a.texImage2D(a.TEXTURE_2D,0,a.RGBA,1,1,0,a.RGBA,a.UNSIGNED_BYTE,new Uint8Array([255,255,255,255])),b}let g=class a{constructor(a,b=56,g=40){this.hasBack=!1,this.W=1,this.H=1,this.padY=0;let h=a.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!0});if(!h)throw Error("WebGL2 not available");this.gl=h,this.cols=b,this.rows=g;let i=function(a,b){let c=a+1,d=b+1,e=c*d,f=new Float32Array(2*e);for(let e=0;e<d;e++)for(let d=0;d<c;d++){let g=e*c+d;f[2*g+0]=d/a,f[2*g+1]=e/b}let g=new Uint16Array(a*b*6),h=0;for(let d=0;d<b;d++)for(let b=0;b<a;b++){let a=d*c+b,e=a+1,f=a+c,i=f+1;g[h++]=a,g[h++]=e,g[h++]=f,g[h++]=e,g[h++]=i,g[h++]=f}return{texcoords:f,indices:g,vertexCount:e}}(b,g);this.texcoords=i.texcoords,this.indices=i.indices,this.scaledPos=new Float32Array(3*i.vertexCount),this.normals=new Float32Array(3*i.vertexCount);let j=e(h,h.VERTEX_SHADER,c),k=e(h,h.FRAGMENT_SHADER,d),l=h.createProgram();if(h.attachShader(l,j),h.attachShader(l,k),h.linkProgram(l),!h.getProgramParameter(l,h.LINK_STATUS))throw Error(`Curl WebGL link failed: ${h.getProgramInfoLog(l)}`);this.program=l,this.vao=h.createVertexArray(),h.bindVertexArray(this.vao);let m=h.getAttribLocation(l,"aPos"),n=h.getAttribLocation(l,"aNormal"),o=h.getAttribLocation(l,"aUv");this.posBuf=h.createBuffer(),h.bindBuffer(h.ARRAY_BUFFER,this.posBuf),h.bufferData(h.ARRAY_BUFFER,this.scaledPos.byteLength,h.DYNAMIC_DRAW),h.enableVertexAttribArray(m),h.vertexAttribPointer(m,3,h.FLOAT,!1,0,0),this.normBuf=h.createBuffer(),h.bindBuffer(h.ARRAY_BUFFER,this.normBuf),h.bufferData(h.ARRAY_BUFFER,this.normals.byteLength,h.DYNAMIC_DRAW),h.enableVertexAttribArray(n),h.vertexAttribPointer(n,3,h.FLOAT,!1,0,0);let p=h.createBuffer();h.bindBuffer(h.ARRAY_BUFFER,p),h.bufferData(h.ARRAY_BUFFER,this.texcoords,h.STATIC_DRAW),h.enableVertexAttribArray(o),h.vertexAttribPointer(o,2,h.FLOAT,!1,0,0);let q=h.createBuffer();h.bindBuffer(h.ELEMENT_ARRAY_BUFFER,q),h.bufferData(h.ELEMENT_ARRAY_BUFFER,this.indices,h.STATIC_DRAW),h.bindVertexArray(null),this.frontTex=f(h),this.backTex=f(h),h.pixelStorei(h.UNPACK_FLIP_Y_WEBGL,!1),h.pixelStorei(h.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),h.enable(h.DEPTH_TEST),h.depthFunc(h.LEQUAL),h.enable(h.BLEND),h.blendFunc(h.ONE,h.ONE_MINUS_SRC_ALPHA)}resize(b,c,d){let e=Math.round(c*a.PAD_RATIO),f=this.gl.canvas,g=Math.round(2*b*d),h=Math.round((c+2*e)*d);(this.W!==b||this.H!==c||f.width!==g||f.height!==h)&&(this.W=b,this.H=c,this.padY=e,f.width=g,f.height=h,this.gl.viewport(0,0,g,h))}clear(){let a=this.gl;a.clearColor(0,0,0,0),a.clear(a.COLOR_BUFFER_BIT|a.DEPTH_BUFFER_BIT)}upload(a,b){let c=this.gl;c.bindTexture(c.TEXTURE_2D,a),c.texImage2D(c.TEXTURE_2D,0,c.RGBA,c.RGBA,c.UNSIGNED_BYTE,b)}setFront(a){this.upload(this.frontTex,a)}setBack(a){this.hasBack=null!==a,a&&this.upload(this.backTex,a)}computeNormals(){let a=this.scaledPos,b=this.indices,c=this.normals;c.fill(0);for(let d=0;d<b.length;d+=3){let e=3*b[d],f=3*b[d+1],g=3*b[d+2],h=a[f]-a[e],i=a[f+1]-a[e+1],j=a[f+2]-a[e+2],k=a[g]-a[e],l=a[g+1]-a[e+1],m=a[g+2]-a[e+2],n=i*m-j*l,o=j*k-h*m,p=h*l-i*k;c[e]+=n,c[e+1]+=o,c[e+2]+=p,c[f]+=n,c[f+1]+=o,c[f+2]+=p,c[g]+=n,c[g+1]+=o,c[g+2]+=p}for(let a=0;a<c.length;a+=3){let b=Math.hypot(c[a],c[a+1],c[a+2])||1;c[a]/=b,c[a+1]/=b,c[a+2]/=b}}render(a,b,c,d,e,f,g,h=[.1,.1,.12]){let i=this.gl,{W:j,H:k,padY:l}=this,m=Math.PI,n=Math.max(e,.05),o=this.texcoords,p=this.scaledPos,q=o.length/2;for(let e=0;e<q;e++){let g=f+o[2*e]*j,h=o[2*e+1]*k,i=(g-a)*c+(h-b)*d,q=g,r=h,s=0;if(i>0){let a=i/n;if(a<=m){let b=n*Math.sin(a)-i;q=g+c*b,r=h+d*b,s=n*(1-Math.cos(a))}else{let a=m*n-2*i;q=g+c*a,r=h+d*a,s=2*n}}p[3*e]=j+q,p[3*e+1]=l+r,p[3*e+2]=s}this.computeNormals(),i.bindBuffer(i.ARRAY_BUFFER,this.posBuf),i.bufferSubData(i.ARRAY_BUFFER,0,p),i.bindBuffer(i.ARRAY_BUFFER,this.normBuf),i.bufferSubData(i.ARRAY_BUFFER,0,this.normals),i.clearColor(0,0,0,0),i.clear(i.COLOR_BUFFER_BIT|i.DEPTH_BUFFER_BIT),i.useProgram(this.program),i.bindVertexArray(this.vao),i.uniform2f(i.getUniformLocation(this.program,"uResolution"),2*j,k+2*l),i.uniform1f(i.getUniformLocation(this.program,"uDepth"),2*n*2),i.uniform3f(i.getUniformLocation(this.program,"uLightDir"),f<0?-.3:.3,-.4,.85),i.uniform1f(i.getUniformLocation(this.program,"uShadow"),g),i.uniform3f(i.getUniformLocation(this.program,"uShadowColor"),h[0],h[1],h[2]),i.uniform1i(i.getUniformLocation(this.program,"uHasBack"),+!!this.hasBack),i.activeTexture(i.TEXTURE0),i.bindTexture(i.TEXTURE_2D,this.frontTex),i.uniform1i(i.getUniformLocation(this.program,"uFront"),0),i.activeTexture(i.TEXTURE1),i.bindTexture(i.TEXTURE_2D,this.backTex),i.uniform1i(i.getUniformLocation(this.program,"uBack"),1),i.drawElements(i.TRIANGLES,this.indices.length,i.UNSIGNED_SHORT,0),i.bindVertexArray(null)}dispose(){let a=this.gl;a.bindVertexArray(null),a.deleteVertexArray(this.vao),a.deleteBuffer(this.posBuf),a.deleteBuffer(this.normBuf),a.deleteTexture(this.frontTex),a.deleteTexture(this.backTex),a.deleteProgram(this.program)}loseContext(){this.dispose(),this.gl.getExtension("WEBGL_lose_context")?.loseContext()}};g.PAD_RATIO=.18;class h{constructor(a=a=>new g(a)){this.createRenderer=a,this.renderer=null,this.canvas=null,this.owner=null,this.failed=!1}acquire(a){if(this.failed)return null;if(!this.renderer){let a=document.createElement("canvas");try{this.renderer=this.createRenderer(a)}catch{return this.failed=!0,null}this.canvas=a}return this.owner=a,{renderer:this.renderer,canvas:this.canvas}}release(a){this.owner===a&&(this.owner=null,this.canvas?.remove())}dispose(){this.renderer?.loseContext(),this.canvas?.remove(),this.renderer=null,this.canvas=null,this.owner=null}}var i=a.i(71345);async function j(b,c,d){try{let{snapdom:e}=await a.A(74264),f=await e.toPng(b,{dpr:c,backgroundColor:d,embedFonts:!1});return f.complete||await new Promise((a,b)=>{f.onload=()=>a(),f.onerror=()=>b(Error("Curl snapshot image failed to load"))}),f}catch{return null}}let k=[.1,.1,.12];function l(a,b,c,d,e,f,g){if(!b)return!1;let h=-b.creaseDir.y,i=b.creaseDir.x,j=b.progress/100,k=Math.max(.05,e*(j<1-.18?1-j:(1-j)*(1-j)/.18));return a.render(b.creaseMid.x,b.creaseMid.y,h,i,k,c?-d:0,f,g),!0}a.s(["CurlWebglLayer",0,function(a){let{width:c,height:d,active:e,fold:f,flipped:m,curlRadius:n,shadowOpacity:o,shadowColor:p,pageBackground:q,frontContent:r,backContent:s,onUnavailable:t,onReadyChange:u,warm:v=!0}=a,w=(0,b.useMemo)(()=>(function(a){if(!a||"u"<typeof document)return k;let b=document.createElement("canvas");b.width=1,b.height=1;let c=b.getContext("2d");if(!c)return k;c.fillStyle="#1a1b1e",c.fillStyle=a,c.fillRect(0,0,1,1);let[d,e,f]=c.getImageData(0,0,1,1).data;return[d/255,e/255,f/255]})(p),[p]),x=(0,b.useRef)(null),y=(0,b.useRef)(null),z=(0,b.useRef)(null),A=(0,b.useContext)(i.f),B=(0,b.useRef)({pool:null}),C=A??B.current,D=(0,b.useRef)(C);D.current=C;let E=(0,b.useRef)(Symbol("curl-page")),F=(0,b.useRef)(null),G=(0,b.useRef)({front:null,back:null}),H=(0,b.useRef)(!1),I=(0,b.useRef)(t);I.current=t;let J=(0,b.useRef)(u);J.current=u;let K=(0,b.useRef)(f);K.current=f;let L=(0,b.useRef)(m);L.current=m;let M=(0,b.useRef)(n);M.current=n;let N=(0,b.useRef)(o);N.current=o;let O=(0,b.useRef)(w);O.current=w;let P=null!=s,Q=(0,b.useRef)(P);Q.current=P;let R=`${c}x${d}|${P}|${m}`,S=(0,b.useRef)(null),T=(0,b.useRef)(R);T.current=R;let U=()=>{let a=F.current,b=G.current;a&&b.front&&S.current===T.current&&(a.renderer.setFront(b.front),a.renderer.setBack(Q.current?b.back:null),H.current=!0,l(a.renderer,K.current,L.current,c,M.current,N.current,O.current)&&J.current?.(!0))},V=(0,b.useRef)(U);V.current=U,(0,b.useLayoutEffect)(()=>{if(!e)return;let a=D.current,b=x.current;if(!b)return;a.pool??(a.pool=new h);let f=E.current,g=a.pool.acquire(f);if(!g)return void I.current?.();F.current=g;let{canvas:i}=g;i.setAttribute("aria-hidden","true"),i.style.display="block",i.style.width="100%",i.style.height="100%",b.appendChild(i);let j=Math.min(window.devicePixelRatio||1,2);return g.renderer.resize(c,d,j),g.renderer.clear(),V.current(),()=>{F.current=null,H.current=!1,J.current?.(!1),a.pool?.release(f)}},[e,c,d]),(0,b.useEffect)(()=>{let a=B.current;return()=>{A||(a.pool?.dispose(),a.pool=null)}},[]),(0,b.useEffect)(()=>{if(!v&&!e||S.current===R)return;let a=Math.min(window.devicePixelRatio||1,2),b=!1;return(async()=>{let c=y.current&&getComputedStyle(y.current).backgroundColor||"#ffffff",d=y.current?await j(y.current,a,c):null;if(b)return;if(!d)return void I.current?.();let e=null;if(P&&z.current){if(e=await j(z.current,a,c),b)return;if(!e)return void I.current?.()}G.current={front:d,back:e},S.current=R,V.current()})(),()=>{b=!0}},[R,v,e]),(0,b.useEffect)(()=>{v||e||(G.current={front:null,back:null},S.current=null)},[v,e]),(0,b.useEffect)(()=>{let a=F.current;a&&e&&H.current&&f&&l(a.renderer,f,m,c,n,o,w)&&J.current?.(!0)},[e,f,m,c,n,o,w]);let W={position:"absolute",top:0,left:-99999,width:c,height:d,overflow:"hidden",background:q??"var(--curl-page-background, white)",pointerEvents:"none"};return b.default.createElement(b.default.Fragment,null,(v||e)&&b.default.createElement(b.default.Fragment,null,b.default.createElement("div",{ref:y,style:W,"aria-hidden":"true"},r),P&&b.default.createElement("div",{ref:z,style:W,"aria-hidden":"true"},s)),b.default.createElement("div",{ref:x,"aria-hidden":"true",style:{position:"absolute",top:-Math.round(d*g.PAD_RATIO),left:0,width:2*c,height:d+2*Math.round(d*g.PAD_RATIO),pointerEvents:"none",display:e?"block":"none",zIndex:6}}))}],85824)},74264,a=>{a.v(b=>Promise.all(["static/chunks/2gekz_hoyzowt.js"].map(b=>a.l(b))).then(()=>b(83217)))}]);
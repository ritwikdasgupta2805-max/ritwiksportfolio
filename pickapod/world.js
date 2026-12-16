// The pod and the four worlds inside it, drawn in one fragment shader.
// Everything is in CSS pixels, y down. Peas are spheres; opening one grows it until you are inside.
window.makeWorld = function (canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const FS = `
precision highp float;
uniform vec2 R; uniform float px, T, E, P, A, O, POD, WIDE, TURN, SP; uniform vec4 K[4]; uniform float W[4]; uniform vec4 G; uniform float RR, Z;
#define S(a,b,x) smoothstep(a,b,x)
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}

// Why is it dark at night: one lit window, and a sky that fills with stars as you listen
float stars(vec2 u,float sc,float th,float t){vec2 g=u*sc,i=floor(g),f=fract(g)-.5;float r=h2(i);if(r>th)return 0.;
  vec2 o=(vec2(h2(i+3.1),h2(i+9.7))-.5)*.42;float d=length(f-o),tw=.65+.35*sin(t*(1.+r*9.)+r*80.);float b=.25+.75*h2(i+5.5);
  return (S(.09,.0,d)+.25*S(.28,.0,d)*b)*tw*b;}
vec3 night(vec2 u,float e,float p,float t){
  vec3 c=mix(vec3(.34,.24,.56),vec3(.075,.06,.2),S(-.55,.5,u.y));c=mix(c,vec3(.035,.03,.11),S(.3,1.1,u.y));
  float band=exp(-pow((u.y-.25-u.x*.55)*2.6,2.));c+=vec3(.2,.14,.34)*band*fb(u*4.+2.)*(.35+p*.9);
  vec2 v=u+vec2(t*.0022,0.);float s=stars(v,7.,.22+.3*p,t)*1.1+stars(v+3.,14.,.1+.42*p,t)*.85+stars(v+8.,27.,.04+.5*p,t)*.6;
  c+=s*mix(vec3(1.,.93,.8),vec3(.8,.85,1.),h2(floor(v*7.)))*S(-.5,-.1,u.y);
  float k=fract(t/11.),q=S(.0,.02,k)*S(.13,.06,k);vec2 m=u-vec2(.5-k*7.,.78-k*2.4);c+=vec3(1.,.95,.85)*q*S(.006,.0,abs(dot(m,normalize(vec2(.32,-1.)))))*S(.0,.02,m.x)*S(.3,.0,m.x);
  float hl=-.2+.09*sin(u.x*2.3+.6)+.025*sin(u.x*7.);
  vec2 w=u-vec2(.1,hl+.055);float glow=.75+.35*e;c+=vec3(1.,.62,.25)*.16*glow/(1.+60.*dot(w,w));
  float hill=S(.004,-.004,u.y-hl);vec3 hc=mix(vec3(.03,.025,.09),vec3(.11,.08,.2),S(-.25,0.,u.y-hl));hc+=vec3(1.,.6,.25)*.12*glow*exp(-dot(w*vec2(2.2,5.),w*vec2(2.2,5.))*5.);c=mix(c,hc,hill);
  float roof=step(abs(w.x),.1-max(w.y-.03,0.)*1.1)*step(-.08,w.y)*step(w.y,.105);c=mix(c,vec3(.04,.03,.1),roof);
  vec2 q2=abs(w-vec2(.02,-.005));float win=S(.022,.018,max(q2.x,q2.y));c=mix(c,vec3(1.,.78,.42)*(.85+.3*glow),win*(1.-S(.0025,.001,min(q2.x,q2.y))*.6));
  return c;}

// Bills at Packers: cold field, hot lights, and a kick that keeps coming down short
vec3 field(vec2 u,float e,float p,float t){
  float hz=.06;vec3 c=mix(vec3(.05,.13,.2),vec3(.015,.035,.08),S(hz,.9,u.y));
  float cr=S(hz+.24+.03*cos(u.x*3.),hz+.22+.03*cos(u.x*3.),u.y);vec2 cg=u*vec2(92.,78.);cg.x+=.5*mod(floor(cg.y),2.);float cs=h2(floor(cg))*S(.62,.2,length(fract(cg)-.5));
  c=mix(c,mix(vec3(.04,.07,.11),vec3(.2,.26,.3),cs)*(.6+4.*step(.992,fract(h2(floor(cg))*91.+t*.22))*cs),cr*.85);
  for(int i=0;i<2;i++){float sx=i==0?-1.:1.;vec2 l=vec2(sx*.36,.66);vec2 d=u-l;float bank=S(.012,.0,abs(d.y)-.035)*S(.012,.0,abs(d.x)-.1);
    vec2 g=fract((d+vec2(.1,.035))*vec2(30.,28.))-.5;c+=vec3(.95,.98,1.)*bank*S(.45,.1,length(g))*(1.2+.8*e);c+=vec3(.5,.72,.85)*(.035+.03*e)/(.02+dot(d,d)*1.4)*.5;
    vec2 a=normalize(vec2(-sx*.28,-.75));float al=dot(d,a),ac=abs(d.x*a.y-d.y*a.x);c+=vec3(.5,.72,.85)*.13*S(.1+al*.32,.0,ac)*S(0.,.1,al)*S(1.1,.2,al)*(.7+.4*fb(u*3.+t*.05));
    c=mix(c,vec3(.03,.05,.07),S(.006,.003,abs(d.x))*step(d.y,-.03)*step(hz+.2,u.y));}
  if(u.y<hz){float z=.22/(hz-u.y+.012);float x=u.x*z;float stp=step(.5,fract(z*.42+.1));vec3 g=mix(vec3(.07,.3,.13),vec3(.1,.38,.16),stp);
    float aa=.05*z*z*px/RR*9.+.012;float ln=S(.035+aa,.035-aa*.3,abs(fract(z*.84+.1)-.5));float hs=S(.02,.012,abs(abs(x)-.23))*step(.6,fract(z*4.2));float sd=S(.04,.03,abs(abs(x)-1.02));
    g=mix(g,vec3(.82,.92,.88),clamp(ln*step(abs(x),1.)+hs+sd,0.,1.)*S(14.,2.,z)*.8);g*=.5+.75*exp(-dot(u*vec2(1.2,1.6),u*vec2(1.2,1.6)))+.12*e;g*=1.-.16*ns(vec2(x,z)*22.);c=g;}
  vec2 q=u-vec2(0.,hz);vec3 ye=vec3(1.,.82,.16);float w=.0065;float pl=S(w+.003,w,abs(q.x))*step(0.,q.y)*step(q.y,.13)+S(w+.003,w,abs(q.y-.13))*step(abs(q.x),.135)+S(w+.002,w-.001,abs(abs(q.x)-.13))*step(.13,q.y)*step(q.y,.46);c=mix(c,ye,clamp(pl,0.,1.));
  float k=fract(t/9.)*1.5;if(k<1.){float y=-.62+k*.9-.0+1.55*k*(1.-k);float sz=.05*(1.-k*.78);vec2 b=u-vec2(.07*sin(k*2.6),mix(y,-.0,S(.8,1.,k)));float an=t*9.;b=mat2(cos(an),-sin(an),sin(an),cos(an))*b;float bd=length(b*vec2(1.,1.65));float bl=S(sz,sz-.006,bd);
    vec3 bc=mix(vec3(.3,.13,.06),vec3(.62,.3,.14),S(-sz,sz,b.y));bc=mix(bc,vec3(.95),step(abs(b.y),sz*.07)*step(abs(b.x),sz*.4));c=mix(c,bc,bl);}
  float f=fb(u*vec2(1.6,3.)+vec2(t*.06,0.));c+=vec3(.5,.7,.8)*.1*f*S(-.5,.2,u.y)*(.6+.6*e);return c;}

// Warriors at Grizzlies: one ball that bounces to the rhythm of the conversation
vec3 court(vec2 u,float e,float p,float t){
  float hz=-.16;vec3 c=mix(vec3(.23,.07,.06),vec3(.07,.02,.045),S(hz,.75,u.y));
  vec2 cg=u*vec2(78.,66.);cg.x+=.5*mod(floor(cg.y),2.);float cs=h2(floor(cg))*S(.62,.15,length(fract(cg)-.5));c+=vec3(.55,.24,.13)*cs*cs*.3*S(hz,hz+.08,u.y)*S(.62,.1,u.y);
  float bt=t*1.35,f=fract(bt),b=4.*f*(1.-f);float bh=(.3+.14*e);vec2 bc=vec2(0.,-.02+b*bh);float r=.235;float sq=S(.1,0.,min(f,1.-f))*.1;
  c+=vec3(1.,.55,.22)*.22*S(.75,0.,abs(u.x)/(.25+(.95-u.y)*.4))*S(1.1,-.2,u.y);
  if(u.y<hz){float z=.2/(hz-u.y+.02);float x=u.x*z;float id=floor(x*7.);float ln=h1(id)*3.;float bd=h1(id*3.+floor(z*1.3+ln)*7.);vec3 w=mix(vec3(.62,.3,.11),vec3(.83,.47,.19),bd);w*=.9+.16*ns(vec2(x*60.,z*3.+id));w*=1.-.3*S(.06,.0,abs(fract(x*7.)-.5)-.44)*S(8.,1.,z);
    w*=.28+1.05*exp(-dot((u-vec2(0.,-.45))*vec2(1.3,1.9),(u-vec2(0.,-.45))*vec2(1.3,1.9)));float lw=S(.06,.035,abs(length(vec2(x,z-1.15)*vec2(1.,1.15))-.62));w=mix(w,vec3(.98,.93,.85)*(.5+.5*exp(-dot(u,u))),lw*.85);
    vec2 sh=(u-vec2(0.,-.42))*vec2(1.,3.4);float ss=r*(1.+b*.7);w*=1.-.72*(1.-b*.55)*S(ss*1.15,ss*.2,length(sh));
    vec2 rf=u-vec2(0.,-.84-bc.y+.02);w+=vec3(.8,.3,.08)*.17*S(r,r*.3,length(rf*vec2(1.,.8)));c=w;}
  vec2 q=(u-bc)/vec2(r*(1.+sq),r*(1.-sq));float d=dot(q,q);if(d<1.){vec3 n=vec3(q,sqrt(1.-d));float an=t*1.7;vec3 m=n;m.yz=mat2(cos(an),-sin(an),sin(an),cos(an))*m.yz;m.xy=mat2(.94,-.34,.34,.94)*m.xy;
    vec3 l=normalize(vec3(-.45,.75,.6));float df=max(dot(n,l),0.);vec3 bl=vec3(.93,.42,.11)*(.2+.95*df);vec2 dm=vec2(atan(m.x,m.z),asin(clamp(m.y,-1.,1.)))*26.;bl*=.93+.12*S(.5,.15,length(fract(dm)-.5));
    float sw=.028,s1=min(abs(m.x),abs(m.y)),s2=abs(abs(m.x)-.62+.34*(m.y*m.y));bl*=1.-.86*S(sw+.018,sw,min(s1,s2));bl+=vec3(1.,.8,.6)*pow(max(dot(reflect(-l,n),vec3(0,0,1)),0.),22.)*.35;bl+=vec3(.9,.4,.12)*.2*S(.35,1.,-n.y);
    c=mix(c,bl,S(1.,.97,d));}
  return c;}

// The Mothman: you are driving. Something keeps up. Then the story turns, and the road is empty.
vec3 road(vec2 u,float e,float p,float t,float tn){
  float hz=.02+.006*sin(t*1.7)+.004*sin(t*4.1);u.x+=.05*sin(t*.21);
  vec3 c=mix(vec3(.1,.22,.23),vec3(.015,.045,.06),S(hz,.75,u.y));c=mix(c,mix(vec3(.62,.42,.36),vec3(.11,.17,.25),S(hz,.6,u.y)),tn);
  c+=vec3(.7,.8,.75)*stars(u+5.,16.,.12,t)*.5*S(.3,.7,u.y);
  for(int i=0;i<3;i++){float f=float(i);float sc=4.+f*-1.1;float x=abs(u.x)*sc-t*(.03+.03*f)*0.+f*7.;float s=sign(u.x)*11.;float id=floor(x*2.2+s);float tr=(.18+.16*f)*(.55+.75*h1(id+f*31.))*S(.02+f*.05,.34+f*.12,abs(u.x)+.05);float w=fract(x*2.2+s)-.5;
    float y=hz+tr*(1.-abs(w)*1.7)+.012*ns(u*70.);c=mix(c,mix(mix(vec3(.06,.14,.15),vec3(.012,.03,.035),f*.5),vec3(.1,.1,.13)*(1.-f*.35),tn*.7),S(.004,-.004,u.y-y)*step(hz-.02,u.y));}
  if(u.y<hz){float z=.16/(hz-u.y+.006);float x=u.x*z;float rd=S(.62,.58,abs(x));vec3 g=mix(vec3(.03,.06,.05),vec3(.07,.075,.085),rd)*(.85+.3*ns(vec2(x*18.,z*5.+t*5.)));
    g=mix(g,vec3(.95,.78,.3),S(.028,.018,abs(x))*step(.5,fract(z*.55+t*.62))*rd);g=mix(g,vec3(.8),S(.018,.01,abs(abs(x)-.53))*rd*.7);
    float b1=exp(-dot(vec2(x*1.5,(z-.75)*.9),vec2(x*1.5,(z-.75)*.9)));g*=.4+2.1*b1+.5*tn;g+=vec3(.9,.85,.65)*.06*b1;c=g;c=mix(c,mix(vec3(.1,.2,.21),vec3(.5,.36,.33),tn),S(2.,16.,z));}
  float f=fb(u*vec2(2.2,5.)+vec2(t*.1,t*.03));c+=mix(vec3(.3,.46,.44),vec3(.55,.42,.38),tn)*f*.22*exp(-abs(u.y-hz)*5.);
  float sway=.02*sin(t*.7);vec2 q=u-vec2(sway,hz+.27+.016*sin(t*1.1));float on=(1.-tn)*S(.0,.03,fract(t/5.3)-.02)*(.75+.5*e);
  float bd=length(vec2(q.x*1.15,(q.y+.085)*.5));float hd=length((q-vec2(0.,.028))*vec2(1.,.95));float fl=.5+.5*sin(t*1.3);float ax=abs(q.x);float top=.055-.55*ax*ax+.02*fl*ax*8.,btm=-.16-.75*ax+1.9*ax*ax;float wing=S(-.02,.05,top-q.y)*S(-.05,.07,q.y-btm)*S(.3,.12,ax);
  float fig=max(max(S(.085,.05,bd),S(.066,.044,hd)),wing*.62);c=mix(c,vec3(.006,.018,.022),fig*(1.-tn)*.86);
  for(int i=0;i<2;i++){vec2 d=q-vec2(i==0?-.034:.034,.02);c+=vec3(1.,.1,.04)*on*(S(.015,.007,length(d*vec2(1.,1.25)))*1.1+.00085/(dot(d,d)+.0012));}
  return c;}

vec3 scene(float id,vec2 u){float a=step(abs(id-A),.1);float e=E*a,p=mix(.25,P,a),t=T+id*3.7;
  if(id<.5)return night(u,e,p,t);if(id<1.5)return field(u,e,p,t);if(id<2.5)return court(u,e,p,t);return road(u,e,p,t,TURN*a);}

float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
// pod in its own axes: s runs along it (-1..1), returns signed distance across
vec3 podc(vec2 p){vec2 q=WIDE>.5?p.yx:p.xy;float s=(q.y-G.y)/G.z;float c=G.x-(WIDE>.5?-1.:1.)*G.w*(1.-s*s);float a=clamp(1.-pow(abs(s),2.4),0.,1.);return vec3(s,q.x-c,a);}
vec3 home(vec2 p){
  vec3 bg=mix(vec3(.885,.868,.965),vec3(.80,.775,.925),S(0.,R.y,p.y*.8+p.x*.35));float rr=K[0].z>0.?RR:1.;
  vec3 sh=podc(p-vec2(.2,.34)*rr);float sw=rr*1.34*pow(sh.z,.62);bg=mix(bg,vec3(.49,.43,.69),.5*S(rr*.55,-rr*.5,abs(sh.y)-sw)*S(1.12,.9,abs(sh.x)));
  vec3 g=podc(p);float w=rr*1.36*pow(g.z,.62);
  // stem
  vec2 tip=WIDE>.5?vec2(G.y-G.z,G.x):vec2(G.x,G.y-G.z);vec2 d1=WIDE>.5?vec2(-.42,-.12)*rr:vec2(.05,-.22)*rr,d2=WIDE>.5?vec2(-.66,-.5)*rr:vec2(.44,-.37)*rr;vec2 b0=WIDE>.5?vec2(.3,.02)*rr:vec2(-.03,.3)*rr;
  float st=min(seg(p,tip+b0,tip+d1)-rr*.085,seg(p,tip+d1,tip+d2)-rr*.07);bg=mix(bg,mix(vec3(.36,.58,.16),vec3(.62,.8,.32),S(rr*.05,-rr*.09,st)),S(px,-px,st));
  float d=abs(g.y)-w;if(d>px*1.5||abs(g.x)>=.9995)return bg;
  float lip=rr*.3*POD*pow(g.z,.4)+.001,wc=max(w-lip,0.)*S(0.,.6,POD)*POD;float k=clamp((abs(g.y)-wc)/max(w-wc,.001),0.,1.);float sd=sign(g.y);float nx=cos(3.14159*k)*-sd;
  float li=clamp(.56+.44*nx,0.,1.);
  float sn=sin(3.14159*k);vec3 shell=mix(vec3(.27,.5,.1),vec3(.72,.87,.36),S(.0,1.,.35*sn+.62*li));shell=mix(shell,vec3(.93,.98,.72),.55*pow(sn,6.)*li*li);shell*=.94+.08*ns(vec2(g.x*60.,g.y*.12));
  vec3 cav=mix(vec3(.5,.71,.22),vec3(.25,.44,.1),S(.2,1.,abs(g.y)/max(wc,1.)));cav*=.9+.12*S(-wc,wc,g.y);cav=mix(cav,vec3(.15,.3,.07),S(.55,1.,abs(g.x))*.6);
  vec3 c=mix(cav,shell,S(-px,px,abs(g.y)-wc));
  for(int i=0;i<4;i++){vec4 k4=K[i];vec2 q=p-k4.xy-vec2(.07,.15)*rr;c*=1.-.62*S(k4.z*1.22,k4.z*.72,length(q))*step(1.,k4.z)*S(px,-px*3.,abs(g.y)-wc);}
  return mix(c,bg,S(-px,px,d));}

vec3 glass(vec3 c,vec2 q,float r,float id,float op,vec2 p){
  vec2 u=(p-q)/r;float d=dot(u,u);float l=sqrt(d);if(l>1.+px*1.5/r)return c;float z=sqrt(max(1.-d,0.));vec3 n=vec3(u,z);
  vec2 v=u*mix(mix(.82,1.12,d),Z,op);vec3 s=scene(id,vec2(v.x,-v.y));
  float k=1.-op;s*=mix(1.,.42+.72*S(1.02,.35,l),k);s+=k*vec3(.62,.86,.34)*.42*S(.35,1.,u.y)*S(.62,1.,l);            // green light from the pod
  float fr=pow(1.-z,2.6);s+=k*fr*vec3(.78,.8,.95)*.5*S(.6,-.7,u.y);
  vec2 h=(u-vec2(-.36,-.5));h=mat2(.82,.57,-.57,.82)*h;s+=k*.85*S(1.,.55,length(h/vec2(.27,.145)));s+=k*.5*S(.07,.03,length(u-vec2(-.62,-.16)));s+=k*.16*S(.5,.0,length(u-vec2(.34,.52)));
  return mix(c,s,S(1.+px/r,1.-px/r,l));}

void main(){vec2 p=vec2(gl_FragCoord.x,R.y*(1./px)-gl_FragCoord.y)*px;vec3 c;
  if(O>.999){int a=int(A+.5);vec4 k=a==0?K[0]:a==1?K[1]:a==2?K[2]:K[3];vec2 u=(p-k.xy)/k.z;c=scene(A,vec2(u.x,-u.y)*Z);}
  else{c=home(p);for(int i=0;i<4;i++){float f=float(i);if(abs(f-A)>.1&&K[i].z>1.)c=glass(c,K[i].xy,K[i].z,f,0.,p);}
    c=mix(c,vec3(.12,.07,.2),.35*O);for(int i=0;i<4;i++){float f=float(i);if(abs(f-A)<.1&&K[i].z>1.)c=glass(c,K[i].xy,K[i].z,f,S(.0,.75,O),p);}}
  c+=(h2(gl_FragCoord.xy*.731)-.5)/170.;gl_FragColor=vec4(c,1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return null; } return o; };
  const v = sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), f = sh(gl.FRAGMENT_SHADER, FS);
  if (!v || !f) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const U = {}; const u = n => U[n] || (U[n] = gl.getUniformLocation(pr, n));
  let w = 0, h = 0, q = 1;
  return {
    size(W, H, quality) { w = W; h = H; q = quality; canvas.width = Math.round(W * q); canvas.height = Math.round(H * q); gl.viewport(0, 0, canvas.width, canvas.height); },
    lost: () => gl.isContextLost(),
    draw(s) {
      gl.uniform2f(u('R'), w, canvas.height / q); gl.uniform1f(u('px'), 1 / q); gl.uniform1f(u('T'), s.t); gl.uniform1f(u('E'), s.energy); gl.uniform1f(u('P'), s.progress);
      gl.uniform1f(u('A'), s.active); gl.uniform1f(u('O'), s.open); gl.uniform1f(u('POD'), s.pod); gl.uniform1f(u('WIDE'), s.wide ? 1 : 0); gl.uniform1f(u('TURN'), s.turn); gl.uniform1f(u('RR'), s.r); gl.uniform1f(u('Z'), s.zoom);
      gl.uniform4fv(u('K[0]'), s.peas); gl.uniform4f(u('G'), ...s.geo); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
};

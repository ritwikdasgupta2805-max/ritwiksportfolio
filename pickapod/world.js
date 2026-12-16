// The worlds. One fragment shader, used for the live posters on the home page and for the listening page.
// House rule: never draw mountains, hills, houses or homes. Sky, sea, fog, light and objects only.
// Units are CSS pixels, y down. V is the view: centre x, centre y, scale.
window.makeWorld = function (canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const FS = `
precision highp float;
uniform vec2 R; uniform float px, T, E, P, A, TURN; uniform vec3 V;
#define S(a,b,x) smoothstep(a,b,x)
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.15;}

float fb5(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float stars(vec2 u,float sc,float th,float t){vec2 g=u*sc,i=floor(g),f=fract(g)-.5;float r=h2(i);if(r>th)return 0.;
  vec2 o=(vec2(h2(i+3.1),h2(i+9.7))-.5)*.42;float d=length(f-o),tw=.65+.35*sin(t*(1.+r*9.)+r*80.);float b=.25+.75*h2(i+5.5);
  return (S(.09,.0,d)+.25*S(.28,.0,d)*b)*tw*b;}
// Why is it dark at night: nothing but sky. It starts nearly empty and fills with stars as you listen
vec3 night(vec2 u,float e,float p,float t){
  vec3 c=mix(vec3(.02,.018,.07),vec3(.07,.05,.19),S(.9,-.3,u.y));c=mix(c,vec3(.012,.01,.04),S(-.15,-.9,u.y));
  mat2 m=mat2(.83,.56,-.56,.83);vec2 b=m*(u-vec2(.0,.16));float w=b.y+.05*sin(b.x*3.);float band=exp(-w*w*26.);float d=fb5(b*vec2(2.6,5.)+vec2(t*.004,2.)),d2=fb5(b*vec2(5.,11.)+9.);
  vec3 g=mix(vec3(.3,.2,.62),vec3(1.,.72,.5),exp(-dot(b*vec2(1.7,5.),b*vec2(1.7,5.))));c+=g*band*(.14+.75*p)*(.35+1.1*d)*(1.-.8*S(.48,.68,d2)*exp(-w*w*90.));
  vec2 v=u+vec2(t*.002,0.);float den=.6+1.1*band;float s=stars(v,7.,(.16+.3*p)*den,t)*1.15+stars(v+3.,14.,(.07+.42*p)*den,t)*.9+stars(v+8.,28.,(.03+.55*p)*den,t)*.65;c+=s*mix(vec3(1.,.9,.76),vec3(.76,.84,1.),h2(floor(v*7.)))*(1.+.35*e);
  float k=fract(t/11.),q=S(.0,.02,k)*S(.13,.06,k);vec2 z=u-vec2(.5-k*7.,.78-k*2.4);c+=vec3(1.,.95,.85)*q*S(.006,.0,abs(dot(z,normalize(vec2(.32,-1.)))))*S(.0,.02,z.x)*S(.3,.0,z.x);return c;}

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
    float aa=.05*z*z*px/V.z*9.*.1+.012;float ln=S(.035+aa,.035-aa*.3,abs(fract(z*.84+.1)-.5));float hs=S(.02,.012,abs(abs(x)-.23))*step(.6,fract(z*4.2));float sd=S(.04,.03,abs(abs(x)-1.02));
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
  for(int i=0;i<4;i++){float f=float(i);float sc=26.-f*5.6;float x=u.x*sc+f*13.7;float id=floor(x);float rn=h1(id+f*17.);float cx=.5+.3*(h1(id+f*5.)-.5),w=(.07+.1*rn)*(1.+.5*S(hz+.1,hz,u.y));
    float side=S(.05+.055*f,.13+.07*f,abs((id+.5-f*13.7)/sc));float lean=(h1(id+3.)-.5)*.3*(u.y-hz)*sc*.1;float tk=S(w,w*.55,abs(fract(x)-cx-lean))*step(.3,rn);float br=0.;for(int j=0;j<3;j++){float g=float(j);float y0=hz+.16+.17*g+.12*h1(id+g*3.);float sd=h1(id+g)>.5?1.:-1.;float dx=(fract(x)-cx-lean)*sd;br=max(br,S(.011,.004,abs(u.y-y0-dx*.06))*step(0.,dx)*S(.48,.1,dx)*step(.3,rn));}
    vec3 tc=mix(mix(vec3(.075,.17,.18),vec3(.012,.03,.036),f/3.),mix(vec3(.42,.3,.31),vec3(.05,.045,.07),f/3.),tn*.85);c=mix(c,tc,max(tk,br*.8)*side*step(hz-.012,u.y)*(.45+.5*f/3.));}
  if(u.y<hz){float z=.16/(hz-u.y+.006);float x=u.x*z;float rd=S(.62,.58,abs(x));vec3 g=mix(vec3(.03,.06,.05),vec3(.07,.075,.085),rd)*(.85+.3*ns(vec2(x*18.,z*5.+t*5.)));
    g=mix(g,vec3(.95,.78,.3)*mix(.22,1.,S(.16,.7,z)),S(.028,.018,abs(x))*step(.5,fract(z*.55+t*.62))*rd);g=mix(g,vec3(.8),S(.018,.01,abs(abs(x)-.53))*rd*.7);
    float b1=exp(-dot(vec2(x*1.5,(z-.75)*.9),vec2(x*1.5,(z-.75)*.9)));g*=.4+2.1*b1+.5*tn;g+=vec3(.9,.85,.65)*.06*b1;c=g;c=mix(c,mix(vec3(.1,.2,.21),vec3(.5,.36,.33),tn),S(2.,16.,z));}
  float f=fb(u*vec2(2.2,5.)+vec2(t*.1,t*.03));c+=mix(vec3(.3,.46,.44),vec3(.55,.42,.38),tn)*f*.22*exp(-abs(u.y-hz)*5.);
  float sway=.02*sin(t*.7);vec2 q=u-vec2(sway,hz+.27+.016*sin(t*1.1));float on=(1.-tn)*S(.0,.03,fract(t/5.3)-.02)*(.75+.5*e);
  float bd=length(vec2(q.x*1.15,(q.y+.085)*.5));float hd=length((q-vec2(0.,.028))*vec2(1.,.95));float fl=.5+.5*sin(t*1.3);float ax=abs(q.x);float top=.055-.55*ax*ax+.02*fl*ax*8.,btm=-.16-.75*ax+1.9*ax*ax;float wing=S(-.02,.05,top-q.y)*S(-.05,.07,q.y-btm)*S(.3,.12,ax);
  float fig=max(max(S(.085,.05,bd),S(.066,.044,hd)),wing*.62);c=mix(c,vec3(.006,.018,.022),fig*(1.-tn)*.86);
  for(int i=0;i<2;i++){vec2 d=q-vec2(i==0?-.034:.034,.02);c+=vec3(1.,.1,.04)*on*(S(.015,.007,length(d*vec2(1.,1.25)))*1.1+.00085/(dot(d,d)+.0012));}
  return c;}

// Why is the sky blue: only sky. The sun goes down as you listen, and the blue goes with it
vec3 air(vec2 u,vec2 so,float k,float t){float r=length(u-so);
  vec3 c=mix(mix(vec3(.55,.8,.97),vec3(1.,.56,.27),k),mix(vec3(.05,.27,.7),vec3(.11,.11,.34),k),S(-.1,.75,u.y+.12*k));c+=vec3(.34,.02,.03)*4.*k*(1.-k)*S(.55,-.1,u.y)*.55;c=mix(c,vec3(.93,.34,.42),k*.5*exp(-pow((u.y-.16)*5.,2.)));
  c+=mix(vec3(1.,.96,.84),vec3(1.,.58,.22),k)*(.016/(r*r+.018))*.62;
  vec2 q=vec2(u.x*1.5+t*.009,u.y*3.1+u.x*.25)*(1.+.35*S(.5,-.1,u.y))+vec2(2.3,.6);float n=fb5(q+.35*fb5(q*1.7)),l=fb5(q+.35*fb5(q*1.7)+normalize(so-u)*.16);float a=S(.5,.74,n)*S(-.95,.1,u.y);
  vec3 lit=mix(vec3(1.),vec3(1.,.74,.5),k),sh=mix(vec3(.62,.74,.9),vec3(.5,.26,.42),k);c=mix(c,mix(sh,lit,clamp(.55+(n-l)*5.,0.,1.)),a*.86);return c;}
vec3 day(vec2 u,float e,float p,float t){
  float k=S(.35,1.,p);vec2 so=vec2(-.12+.1*k,.6-.5*k);vec3 c=air(u,so,k,t);c=mix(c,mix(vec3(1.,1.,.96),vec3(1.,.84,.52),k),S(.082,.079,length(u-so))*(1.-.25*k));
  return mix(c,c*mix(vec3(.16,.3,.5),vec3(.3,.16,.22),k),S(.0,-.75,u.y));}

// Why can't you look at an eclipse: the moon arrives, and two people are standing on a hill
vec3 eclipse(vec2 u,float e,float p,float t){
  vec2 so=vec2(0.,.3);float tot=S(.4,.46,p);vec2 mo=so+vec2(.36,.2)*(1.-S(.0,.45,p));vec2 d=u-so;float r=length(d),a=atan(d.y,d.x);
  float dk=mix(.62,1.,tot);vec3 c=mix(mix(vec3(.5,.3,.22),vec3(.95,.5,.28),tot),mix(vec3(.13,.2,.38),vec3(.02,.03,.09),dk),S(-.32,.16,u.y));c=mix(c,vec3(.012,.015,.05),S(.2,1.,u.y)*dk);
  c+=stars(u+7.,13.,.2,t)*tot*.7*S(-.05,.3,u.y);
  vec2 dn=d/max(r,.001);float ray=fb(dn*3.2+vec2(5.,1.5+t*.03))*.7+fb(dn*8.+vec2(2.,4.-t*.02))*.45;float cor=.030*(.55+ray*1.5)*(1.+.35*e)/(max(r-.165,0.)+.028);cor*=S(.78,.17,r);c+=vec3(.86,.92,1.)*cor*tot;
  float sun=S(.171,.166,r);c+=vec3(1.,.8,.5)*(1.-tot)*(.05/(r*r+.05))*.7;c=mix(c,vec3(1.,.95,.78)*1.15,sun*(1.-tot));float m=length(u-mo);c=mix(c,mix(vec3(.05,.05,.09),vec3(.0,.0,.012),tot),S(.1745,.170,m)*mix(S(.19,.16,r),1.,tot));
  float dia=S(.40,.45,p)*S(.53,.47,p);vec2 dp=u-so-vec2(-.15,-.083);c+=vec3(1.,.95,.85)*dia*(.0035/(dot(dp,dp)+.0012));c+=vec3(1.,.35,.4)*tot*S(.006,.0,abs(r-.172))*.5*S(.55,.8,ray);
  float hl=-.2;vec3 g=mix(vec3(.05,.05,.07),vec3(.012,.012,.02),S(0.,-.3,u.y-hl));g+=vec3(.6,.7,1.)*.05*tot*S(-.05,.0,u.y-hl);c=mix(c,g,S(.004,-.004,u.y-hl));
  for(int i=0;i<2;i++){float h=i==0?.135:.112;vec2 q=u-vec2(i==0?-.045:.035,hl);float b=max(abs(q.x)-mix(.021,.013,clamp(q.y/h,0.,1.))-(i==1?.008*S(.07,.0,q.y):0.),q.y-h*.76);float hd=length(q-vec2(i==1?-.003:0.,h*.88))-.0135;c=mix(c,vec3(.01,.01,.018),S(.0025,-.0015,min(b,hd))*step(-.01,q.y));}
  return c;}

// What is the butterfly effect: one thread of light that is really many. They leave together, and the longer you listen the sooner they part
vec3 chaos(vec2 u,float e,float p,float t){
  vec3 c=mix(vec3(.012,.02,.045),vec3(.03,.06,.1),exp(-dot(u-vec2(0.,.25),u-vec2(0.,.25))*2.2));c+=vec3(.05,.1,.13)*.5*fb(u*vec2(1.6,1.1)+vec2(t*.02,-t*.03))*S(-.7,.5,u.y);
  float s=(1.-u.y)/1.75,sd=mix(.66,.16,S(.02,.75,p)),g=pow(clamp((s-sd)/.62,0.,1.6),1.55);float y=u.y,fl=t*.22;
  float b0=.13*sin(y*2.3+fl)+.045*sin(y*5.1-fl*1.3),bs=.299*cos(y*2.3+fl)+.23*cos(y*5.1-fl*1.3);
  for(int i=0;i<18;i++){float f=float(i),h=h1(f+2.),k=(f-8.5)/8.5;float w1=3.1+h*3.4,w2=7.+h*5.,p1=h*40.+fl*(.6+h),p2=h*71.-fl*(.8+h);
    float x=b0+g*(k*.46+.19*sin(y*w1+p1)+.07*sin(y*w2+p2));float dx=bs+g*(.19*w1*cos(y*w1+p1)+.07*w2*cos(y*w2+p2));float d=abs(u.x-x)/sqrt(1.+dx*dx);
    float hero=i==6||i==11?1.:0.;vec3 tc=i==6?vec3(1.,.74,.34):i==11?vec3(.45,.85,1.):mix(vec3(.95,.5,.42),vec3(.42,.5,.95),f/17.);
    float br=mix(.09+.14*S(0.,.35,g),.8,hero)*(.8+.5*e);c+=tc*br*(S(.0042,.0008,d)+.00085/(d*d+.0011)*.35*(.4+hero));
    float q=fract(t*(.045+.02*h)+h*7.);float py=1.-q*1.9;float pd=length(vec2(u.x-x,(u.y-py)));c+=tc*(.0004*S(.0,.12,g)+.00042*hero)/(pd*pd+.00025)*S(0.,.08,q);}
  return c;}

mat2 ro(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
float box(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
#define AA(d) S(.0025,-.0025,d)
// How deep is the ocean: you sink as you listen. The light goes first, then come the sparks, then the bottom
vec3 deep(vec2 u,float e,float p,float t){
  float D=S(.05,.6,p)+.02;float y=u.y-D*2.6;vec3 c=mix(vec3(.1,.52,.66),vec3(.01,.1,.27),S(.5,-1.6,y));c=mix(c,vec3(.002,.007,.022),S(-.35,-2.3,y));
  for(int i=0;i<6;i++){float f=float(i);float x=u.x-(-.5+f*.2)-(.75-u.y)*(.12-.05*f)-.03*sin(t*.3+f);c+=vec3(.5,.9,.9)*.12*S(.08+.05*(.75-u.y),0.,abs(x))*S(-.6,.7,u.y)*(.5+.6*h1(f+2.))*S(.5,.02,D);}
  float sf=.72+D*2.6+.012*sin(u.x*18.+t)+.01*sin(u.x*31.-t*1.3);c=mix(c,vec3(.75,.93,.95),S(-.004,.004,u.y-sf));
  float sp=S(.3,.6,D);for(int i=0;i<30;i++){float f=float(i);vec2 b=vec2(h1(f)-.5+.03*sin(t*.4+f),fract(h1(f+9.)+t*(.012+.02*h1(f+3.))*1.)*1.9-.95);float tw=.4+.6*sin(t*(1.+h1(f+6.)*2.)+f*5.);c+=mix(vec3(.15,.95,.8),vec3(.5,.45,1.),h1(f+2.))*sp*max(tw,0.)*(.00014+.0001*e)/(dot(u-b,u-b)+.00012);}
  vec2 q=ro(.03*sin(t*.8))*(u-vec2(.05+.02*sin(t*.37),.16+.012*sin(t*.9)));float hull=length(q*vec2(.85,1.))-.085;vec2 l=q-vec2(-.05,-.02),dr=normalize(vec2(-.5+.12*sin(t*.3),-.62));float al=dot(l,dr),ac=abs(l.x*dr.y-l.y*dr.x);c+=vec3(1.,.9,.6)*(.26+.3*D)*S(.03+al*.33,0.,ac)*step(0.,al)*S(.8,.0,al)*(.8+.3*fb(u*9.+t*.1));
  float lt=mix(1.,.42,D);vec3 ye=vec3(.95,.7,.15)*lt;c=mix(c,ye*(.45+.6*S(-.09,.09,q.y)),AA(hull));c=mix(c,ye*.6,AA(box(q-vec2(.0,.095),vec2(.028,.018))));c=mix(c,vec3(.12,.1,.12)*lt,AA(length(q-vec2(-.035,.005))-.043));c=mix(c,vec3(1.,.9,.62)*(.8+.3*e),AA(length(q-vec2(-.035,.005))-.034));c=mix(c,vec3(.3,.22,.07)*lt,AA(box(q-vec2(0.,-.095),vec2(.07,.009))));
  for(int i=0;i<12;i++){float f=float(i);float k=fract(t*.11+f/12.);vec2 b=vec2(.12+.03*sin(f*2.+t*1.5+k*6.),.2+k*.85);c+=vec3(.6,.9,1.)*.5*lt*S(.0035,.001,abs(length(u-b)-.004-.007*h1(f+4.)))*S(1.,.7,k);}
  float fl=-.9+.72*S(.5,.62,p);vec3 mud=vec3(.2,.17,.13)*(.1+.7*exp(-dot((u-vec2(-.22,fl))*vec2(2.2,5.),(u-vec2(-.22,fl))*vec2(2.2,5.))*1.6));c=mix(c,mud*(.85+.3*ns(u*vec2(30.,90.))),S(.006,-.006,u.y-fl)*step(.47,p));
  float puff=S(.625,.68,p);c=mix(c,vec3(.22,.19,.15)*.55,puff*fb(u*vec2(3.,4.)+vec2(t*.05,-t*.03))*S(.45,-.1,u.y-fl)*step(fl-.02,u.y)*.75);return c;}

// How hot is the sun: you start right against it, and you walk away
vec3 fire(vec2 u,float e,float p,float t){
  float R0=mix(.62,.2,S(.5,.8,p));vec2 ce=vec2(0.,mix(.1,.24,S(.5,.8,p)));vec2 q=u-ce;float r=length(q);vec2 dn=q/max(r,.001);vec3 c=vec3(.014,.004,.008)+stars(u+3.,16.,.22,t)*S(R0*1.3,R0*2.4,r)*.7;
  float x=max(r-R0,0.);float ray=fb(dn*3.+vec2(4.,t*.05))*.8+fb(dn*7.-vec2(t*.04,3.))*.5;c+=mix(vec3(1.,.36,.06),vec3(1.,.78,.5),S(.0,.35,ray-.4))*(.034*(1.+.5*e))/(x*x*3.+x*.5+.045)*(.35+ray);
  for(int i=0;i<3;i++){float f=float(i),ca=.6+f*2.1+.1*sin(t*.07+f);vec2 w=ro(ca-1.5708)*(q-vec2(cos(ca),sin(ca))*R0*.985);float h=.085+.03*f+.012*sin(t*.4+f*2.);float a=length(w*vec2(1.25,1.))-h;c+=vec3(1.,.42,.1)*(S(.011,.0,abs(a+.005*(ns(w*22.+t*.6)-.5)))*(.5+.8*ns(w*30.-t*.8))+.0012/(a*a+.002)*.35*S(.3,.1,abs(a)))*step(R0-.004,r);}
  if(r<R0){float z=sqrt(R0*R0-r*r)/R0;vec2 s=q/(z*.6+.55)/R0*.31+vec2(t*.004,0.);float n=fb(s*14.+fb(s*9.+t*.05))*.6+fb(s*34.-t*.07)*.5;vec3 b=mix(vec3(.82,.17,.015),vec3(1.,.76,.24),S(.3,.8,n));b=mix(b,vec3(1.,.95,.72),S(.66,.9,n));b*=(.6+.55*z)*(1.+.15*e);float spt=S(.4,.2,fb(s*5.+11.))*S(.2,.6,z);b=mix(b,vec3(.28,.04,.01),spt*.75);b+=vec3(1.,.5,.15)*pow(1.-z,3.)*.5;c=mix(c,b,S(R0,R0-.005,r));}return c;}

// What was Artemis II for: the Earth goes down behind the moon, and comes back
vec3 orbit(vec2 u,float e0,float p,float t){vec3 c=vec3(.006,.007,.015)+stars(u+vec2(9.+t*.002,9.),14.,.35,t)*.8+stars(u+vec2(1.+t*.002,1.),27.,.25,t)*.5;float gone=S(.4,.515,p),back=S(.665,.76,p);vec2 ep=p<.6?vec2(-.2+.02*p,mix(.56,-.08,gone)):vec2(.3,mix(.05,.5,back));vec2 e=u-ep;float er=length(e);c+=vec3(.3,.6,1.)*.0025/(max(er-.075,0.)+.02)*S(.3,.08,er)*S(-.1,.08,e.x*.7+e.y*.5+.04);if(er<.08){float z=sqrt(.0064-er*er)/.08;vec3 n=vec3(e/.08,z);float l=S(-.05,.6,dot(n,normalize(vec3(.75,.45,.35))));float ld=S(.5,.56,fb(e*22.+3.));vec3 b=mix(vec3(.04,.22,.6),vec3(.2,.42,.2),ld);b=mix(b,vec3(1.),S(.5,.66,fb(e*vec2(16.,34.)+8.))*.9);c=mix(c,b*l*1.25,S(.08,.077,er));}
  vec2 m=u-vec2(.3,-.72);float mr=length(m);float Rm=.92;if(mr<Rm){float z=sqrt(Rm*Rm-mr*mr)/Rm;vec3 n=vec3(m/Rm,z);vec2 s=m/(z*.5+.6)+vec2(t*.003,0.);float h=fb(s*5.);vec3 b=mix(vec3(.3,.3,.32),vec3(.66,.65,.63),S(.3,.7,h));float cr=0.;for(int j=0;j<3;j++){float g=3.5*pow(2.,float(j));vec2 gi=floor(s*g),gf=fract(s*g)-.5;float rr=.16+.22*h2(gi+float(j));float dd=length(gf-(vec2(h2(gi+2.),h2(gi+5.))-.5)*.3);float on=step(.45,h2(gi+8.));cr+=on*(S(.05,.0,abs(dd-rr))*.35*sign(gf.y+gf.x*.5)-.28*S(rr,rr*.5,dd));}b+=cr*.55;b*=S(-.15,.75,dot(n,normalize(vec3(.35,.8,.35))));c=mix(c,b*1.15,S(Rm,Rm-.004,mr));}
  float nz=length(u-vec2(.06,.112));c+=vec3(1.,.9,.7)*(.0011*S(.725,.79,p)*(1.+.4*sin(t*1.3)))/(nz*nz+.0006);vec2 q=ro(.5+.06*sin(t*.23))*(u-vec2(-.06+.05*sin(t*.11),.33+.02*sin(t*.31)));vec3 cp=vec3(.8,.82,.86)*(.45+.6*S(-.05,.05,q.y));float cone=max(abs(q.y)-.045+.028*clamp((-q.x+.03)/.08,0.,1.),abs(q.x+.01)-.04);float svc=box(q-vec2(.062,0.),vec2(.033,.036));float pan=0.;for(int i=0;i<4;i++){float f=float(i);vec2 w=ro(f*1.5708+.6)*(q-vec2(.07,0.));float b=box(w-vec2(.11,0.),vec2(.07,.013));c=mix(c,vec3(.14,.22,.46)+.12*step(.8,fract(w.x*60.)),AA(b));}c=mix(c,cp,AA(svc));c=mix(c,cp*vec3(.75,.75,.78),AA(cone));c=mix(c,vec3(.2,.2,.24),AA(box(q-vec2(.102,0.),vec2(.009,.016))));return c;}

vec3 scene(float id,vec2 u){float a=step(abs(id-A),.1);float e=E*a,p=mix(.25,P,a),t=T+id*3.7;
  if(id<.5)return night(u,e,p,t);if(id<1.5)return field(u,e,p,t);if(id<2.5)return court(u,e,p,t);if(id<3.5)return road(u,e,p,t,TURN*a);if(id<4.5)return day(u,e,p,t);if(id<5.5)return eclipse(u,e,p,t);if(id<6.5)return chaos(u,e,p,t);if(id<7.5)return deep(u,e,p,t);if(id<8.5)return fire(u,e,p,t);return orbit(u,e,p,t);}

void main(){vec2 p=vec2(gl_FragCoord.x,R.y/px-gl_FragCoord.y)*px;vec2 v=(p-V.xy)/V.z;vec3 c=scene(A,vec2(v.x,-v.y));c+=(h2(gl_FragCoord.xy*.731)-.5)/170.;gl_FragColor=vec4(c,1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return null; } return o; };
  const v = sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), f = sh(gl.FRAGMENT_SHADER, FS);
  if (!v || !f) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const U = {}; const u = n => U[n] || (U[n] = gl.getUniformLocation(pr, n));
  let q = 1;
  return {
    canvas,
    size(W, H, quality) { q = quality; const w = Math.round(W * q), h = Math.round(H * q); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } },
    // paints a w x h picture in the top left corner and returns its size in real pixels
    draw(w, h, s) {
      const pw = Math.min(Math.round(w * q), canvas.width), ph = Math.min(Math.round(h * q), canvas.height); gl.viewport(0, canvas.height - ph, pw, ph);
      gl.uniform2f(u('R'), w, canvas.height / q); for (const [n, v] of [['px', 1 / q], ['T', s.t], ['E', s.energy], ['P', s.progress], ['A', s.world], ['TURN', s.turn]]) gl.uniform1f(u(n), v || 0);
      gl.uniform3f(u('V'), ...s.view); gl.drawArrays(gl.TRIANGLES, 0, 3); return [pw, ph];
    }
  };
};

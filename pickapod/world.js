// The worlds. One fragment shader, used for the live posters on the home page and for the listening page.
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

// Why is the sky blue: the same hill and house by day. The sun goes down as you listen, and the blue goes with it
vec3 day(vec2 u,float e,float p,float t){
  float k=S(.35,1.,p);vec2 so=vec2(-.2+.06*k,.62-.78*k);vec2 d=u-so;float r=length(d);
  vec3 hi=mix(vec3(.07,.3,.72),vec3(.12,.13,.36),k),lo=mix(vec3(.5,.76,.95),vec3(.98,.5,.27),k);vec3 c=mix(lo,hi,S(-.25,.62,u.y+.1*k));c=mix(c,vec3(.95,.36,.4),k*.45*S(.5,.0,abs(u.y-.08)));
  c+=mix(vec3(1.,.97,.85),vec3(1.,.62,.28),k)*(.02/(r*r+.02))*(.5+.2*e);c=mix(c,mix(vec3(1.,.99,.93),vec3(1.,.8,.5),k),S(.092,.084,r));
  for(int i=0;i<3;i++){float f=float(i);vec2 q=vec2(u.x*(1.4+f*.5)+t*(.012+.006*f)+f*4.,u.y*(4.2+f)-f*1.3);float n=S(.5,.78,fb(q))*S(.02,.22,u.y+.12);c=mix(c,mix(vec3(1.),vec3(1.,.66,.5),k)*(.93+.1*f-.1*f),n*(.75-.18*f));}
  // loose blue light, bouncing about
  for(int i=0;i<6;i++){float f=float(i);vec2 b=vec2(sin(t*(.21+.03*f)+f*2.4)*.5,.33+.3*sin(t*(.17+.02*f)+f*1.3));float m=length(u-b);c+=mix(vec3(.35,.62,1.),vec3(1.,.6,.4),k)*(.00035+.0006*e)/(m*m+.0007);}
  float hl=-.2+.09*sin(u.x*2.3+.6)+.025*sin(u.x*7.);vec3 g=mix(mix(vec3(.2,.47,.2),vec3(.05,.18,.1),S(0.,-.5,u.y-hl)),mix(vec3(.3,.2,.2),vec3(.06,.05,.12),S(0.,-.4,u.y-hl)),k);g*=.9+.2*ns(u*vec2(40.,90.));c=mix(c,g,S(.004,-.004,u.y-hl));
  vec2 w=u-vec2(.1,hl+.055);float roof=step(abs(w.x),.1-max(w.y-.03,0.)*1.1)*step(-.08,w.y)*step(w.y,.105);vec3 hc=mix(mix(vec3(.96,.94,.9),vec3(.72,.26,.2),step(.032,w.y)),mix(vec3(.3,.18,.24),vec3(.2,.1,.17),step(.032,w.y)),k);c=mix(c,hc*(.86+.14*S(.05,-.08,w.x)),roof);
  vec2 q2=abs(w-vec2(.02,-.012));float win=S(.022,.018,max(q2.x,q2.y));c=mix(c,mix(vec3(.3,.5,.7),vec3(1.,.8,.42),k),win*(1.-S(.0025,.001,min(q2.x,q2.y))*.6));return c;}

// Why can't you look at an eclipse: the moon arrives, and two people are standing on a hill
vec3 eclipse(vec2 u,float e,float p,float t){
  vec2 so=vec2(0.,.3);float tot=S(.4,.46,p);vec2 mo=so+vec2(.36,.2)*(1.-S(.0,.45,p));vec2 d=u-so;float r=length(d),a=atan(d.y,d.x);
  float dk=mix(.62,1.,tot);vec3 c=mix(mix(vec3(.5,.3,.22),vec3(.95,.5,.28),tot),mix(vec3(.13,.2,.38),vec3(.02,.03,.09),dk),S(-.32,.16,u.y));c=mix(c,vec3(.012,.015,.05),S(.2,1.,u.y)*dk);
  c+=stars(u+7.,13.,.2,t)*tot*.7*S(-.05,.3,u.y);
  vec2 dn=d/max(r,.001);float ray=fb(dn*3.2+vec2(5.,1.5+t*.03))*.7+fb(dn*8.+vec2(2.,4.-t*.02))*.45;float cor=.030*(.55+ray*1.5)*(1.+.35*e)/(max(r-.165,0.)+.028);cor*=S(.78,.17,r);c+=vec3(.86,.92,1.)*cor*tot;
  float sun=S(.171,.166,r);c+=vec3(1.,.8,.5)*(1.-tot)*(.05/(r*r+.05))*.7;c=mix(c,vec3(1.,.95,.78)*1.15,sun*(1.-tot));float m=length(u-mo);c=mix(c,mix(vec3(.05,.05,.09),vec3(.0,.0,.012),tot),S(.1745,.170,m)*mix(S(.19,.16,r),1.,tot));
  float dia=S(.40,.45,p)*S(.53,.47,p);vec2 dp=u-so-vec2(-.15,-.083);c+=vec3(1.,.95,.85)*dia*(.0035/(dot(dp,dp)+.0012));c+=vec3(1.,.35,.4)*tot*S(.006,.0,abs(r-.172))*.5*S(.55,.8,ray);
  float hl=-.2-.1*u.x*u.x+.012*sin(u.x*9.);vec3 g=mix(vec3(.05,.05,.07),vec3(.012,.012,.02),S(0.,-.3,u.y-hl));g+=vec3(.6,.7,1.)*.05*tot*S(-.05,.0,u.y-hl);c=mix(c,g,S(.004,-.004,u.y-hl));
  for(int i=0;i<2;i++){float h=i==0?.135:.112;vec2 q=u-vec2(i==0?-.045:.035,hl);float b=max(abs(q.x)-mix(.021,.013,clamp(q.y/h,0.,1.))-(i==1?.008*S(.07,.0,q.y):0.),q.y-h*.76);float hd=length(q-vec2(i==1?-.003:0.,h*.88))-.0135;c=mix(c,vec3(.01,.01,.018),S(.0025,-.0015,min(b,hd))*step(-.01,q.y));}
  return c;}

// What is the butterfly effect: wings drawn like a weather map, and the weather they might start
vec3 butter(vec2 u,float e,float p,float t){
  vec2 ce=vec2(.02,.24+.012*sin(t*1.3));vec2 q=u-ce;float r=length(q);float sw=1.5*p/(r*2.4+.35);float an=sw*2.2;vec2 v=mat2(cos(an),-sin(an),sin(an),cos(an))*q;
  float f=fb(v*vec2(2.6,4.6)+vec2(t*.05,t*.02)),f2=fb(v*6.+f*2.+t*.04);vec3 c=mix(vec3(.03,.1,.15),vec3(.2,.36,.42),f);c=mix(c,vec3(.42,.52,.54),S(.5,.85,f2)*.5);c*=mix(1.,.5,S(.2,-.75,u.y));c+=vec3(.3,.5,.5)*.12*S(.5,.0,r);
  float st=fract(t/7.),fl=S(.93,.94,st)*S(1.,.95,st)*step(.3,p);vec2 tq=u-vec2(-.24,-.12);float wb=.02*sin(tq.y*14.+t*2.)+.03*sin(tq.y*5.-t);float tw=.012+.16*pow(clamp((tq.y+.17)/.36,0.,1.),1.8);float tor=S(tw,tw*.45,abs(tq.x-wb))*step(-.17,tq.y)*S(.22,.1,tq.y)*S(.2,.6,p);c=mix(c,vec3(.13,.18,.2)+.12*ns(vec2(tq.x*40.+t*6.,tq.y*30.)),tor*.9);c+=vec3(.7,.8,.9)*fl*.5*f;
  float gy=-.28+.015*sin(u.x*6.);c=mix(c,mix(vec3(.12,.2,.15),vec3(.02,.045,.05),S(0.,-.35,u.y-gy)),S(.004,-.004,u.y-gy));
  float fp=.42+.58*abs(cos(t*(1.1+.5*e)));vec2 b=mat2(.97,-.24,.24,.97)*q;b.x/=fp;float ax=abs(b.x);vec2 m=vec2(ax,b.y);
  float w1=length((mat2(.80,.6,-.6,.80)*(m-vec2(.122,.088)))*vec2(.82,1.3))-.125;float w2=length((mat2(.86,-.5,.5,.86)*(m-vec2(.08,-.072)))*vec2(.95,1.22))-.086;float wg=min(w1,w2);
  float fw=S(.004,-.002,wg);float iso=abs(fract(wg*30.+fb(m*9.)*1.6)-.5);vec3 wc=mix(vec3(1.,.72,.25),vec3(.94,.3,.1),S(-.1,.0,wg));wc*=.72+.45*fp-.12*step(b.x,0.);wc=mix(wc,vec3(.16,.045,.03),S(.1,.03,iso)*.75);wc=mix(wc,vec3(.06,.02,.03),S(-.02,-.008,wg));wc=mix(wc,vec3(1.,.95,.85),S(.0065,.003,length(fract(m*vec2(26.,26.))-.5)*.03)*S(-.02,-.012,wg)*.9);
  c+=vec3(1.,.5,.15)*.06*S(.3,.0,wg);c=mix(c,wc,fw);vec2 bq=mat2(.97,-.24,.24,.97)*q;c=mix(c,vec3(.04,.015,.025),S(.004,-.001,length(bq*vec2(1.,.16))-.0125));for(int i=0;i<2;i++){float s=i==0?-1.:1.;vec2 an2=bq-vec2(0.,.075);float y=an2.y;c=mix(c,vec3(.04,.015,.025),S(.0035,.0015,abs(an2.x-s*(y*.42+y*y*1.6)))*step(0.,y)*step(y,.095));}
  return c;}

vec3 scene(float id,vec2 u){float a=step(abs(id-A),.1);float e=E*a,p=mix(.25,P,a),t=T+id*3.7;
  if(id<.5)return night(u,e,p,t);if(id<1.5)return field(u,e,p,t);if(id<2.5)return court(u,e,p,t);if(id<3.5)return road(u,e,p,t,TURN*a);if(id<4.5)return day(u,e,p,t);if(id<5.5)return eclipse(u,e,p,t);return butter(u,e,p,t);}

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

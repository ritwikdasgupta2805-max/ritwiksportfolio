// Real footage, drawn with one small shader so a poster can grow into the full screen without a seam.
// House rule: never show mountains, hills, houses or homes.
// A film is 9:16. V is where it sits: left, top, height, in CSS pixels.
window.makeWorld = function (canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const FS = `
precision highp float;
uniform vec2 R; uniform float px, T, E, P, TURN, K, M; uniform vec3 V; uniform sampler2D A, B;
#define S(a,b,x) smoothstep(a,b,x)
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y/px-gl_FragCoord.y)*px,q=(p-V.xy)/V.z,uv=vec2(q.x*16./9.,q.y);
  float edge=S(1.,.88,uv.y);uv.y=min(uv.y,.985);
  vec3 c=mix(texture2D(A,uv).rgb,texture2D(B,uv).rgb,M)*edge;
  if(K>.5&&K<1.5){ // ocean: the light goes as you listen, then the tiny glowing things come out
    float D=pow(clamp(P/.97,0.,1.),1.2);c*=exp(-D*vec3(6.,3.4,2.3)*(.75+.8*uv.y));c+=vec3(.0,.006,.02)*D;
    vec2 u=vec2(q.x-.28,q.y-.5);float sp=S(.3,.62,P);
    for(int i=0;i<34;i++){float f=float(i);vec2 b=vec2((h1(f)-.5)*.64+.018*sin(T*.4+f),fract(h1(f+9.)-T*(.004+.008*h1(f+3.)))*1.06-.53);float w=.4+.6*sin(T*(.7+h1(f+6.)*1.6)+f*5.),z=.35+.65*h1(f+4.);c+=mix(vec3(.15,.95,.8),vec3(.45,.5,1.),h1(f+2.))*sp*max(w,0.)*z*(.00004+.00003*E)/(dot(u-b,u-b)+.00003);}
  }
  if(K>1.5){ // the road: two red eyes open ahead, once the story gets there
    c*=mix(1.,.62,TURN);vec2 m=q-vec2(.3+.006*sin(T*.5),.36+.003*sin(T*1.3));float l=length(m-vec2(-.017,0.)),r=length(m-vec2(.017,0.)),bl=S(.0,.06,abs(sin(T*.37)));
    c+=vec3(1.,.07,.03)*TURN*bl*(.00016/(l*l+.00004)+.00016/(r*r+.00004))*(.8+.5*E);
  }
  c*=1.+.06*E;c+=(h2(gl_FragCoord.xy*.731)-.5)/200.;gl_FragColor=vec4(c,1.);
}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return null; } return o; };
  const v = sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return null;
  const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const U = {}, u = n => n in U ? U[n] : (U[n] = gl.getUniformLocation(pr, n)); gl.uniform1i(u('A'), 0); gl.uniform1i(u('B'), 1);
  const tex = src => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, x] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, x); src ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3)); return t; };
  gl.activeTexture(gl.TEXTURE0); const black = tex(), moving = tex(), stills = {}; let q = 1;
  return {
    canvas,
    size(W, H, quality) { q = quality; const w = Math.round(W * q), h = Math.round(H * q); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } },
    still(id, img) { gl.activeTexture(gl.TEXTURE0); stills[id] = tex(img); },
    frame(video) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, moving); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); },
    // paints a w x h picture in the top left corner and returns its size in real pixels
    draw(w, h, s) {
      const pw = Math.min(Math.round(w * q), canvas.width), ph = Math.min(Math.round(h * q), canvas.height); gl.viewport(0, canvas.height - ph, pw, ph);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, stills[s.id] || black); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, moving);
      gl.uniform2f(u('R'), w, canvas.height / q); for (const [n, x] of [['px', 1 / q], ['T', s.t], ['E', s.energy], ['P', s.progress], ['TURN', s.turn], ['K', s.kind], ['M', s.mix]]) gl.uniform1f(u(n), x || 0);
      gl.uniform3f(u('V'), ...s.view); gl.drawArrays(gl.TRIANGLES, 0, 3); return [pw, ph];
    }
  };
};

// The artwork lives on the title screen only. In play, rays intersect a
// corrugated tunnel and a second, rotating set of crystalline folds. Use a
// separate, full-resolution canvas for the timing rings and particles.
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = x => Math.min(1, Math.max(0, x));
  const rand = Math.random;
  const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p,0.,1.); }';
  const fragment = `
    precision highp float;
    uniform vec2 pixels;
    uniform float t,stage,thump,surge,drive,soft;
    const float PI = 3.14159265;
    const float TAU = 6.2831853;

    // Spectrum of a thin film, with a violet floor in the shadows.
    vec3 tint(float h) {
      vec3 c = .53+.47*cos(TAU*(h+vec3(.0,.326,.63)));
      return vec3(.032,.014,.08)+c*c*1.04;
    }
    float spark(float x,float width) {
      x *= width;
      return 1./(1.+x*x);
    }
    mat2 rot(float a) {
      float s=sin(a),c=cos(a);
      return mat2(c,-s,s,c);
    }
    void main() {
      vec2 p=(2.*gl_FragCoord.xy-pixels)/min(pixels.x,pixels.y);
      float r=max(length(p),.001);
      float a=atan(p.y,p.x);
      float tm=t*(1.-.88*soft);
      float d=tm*.29+drive*.16;
      float aperture=0.32;
      float k=0.;
      float phi=.48;
      float z=1./(r+.07);
      float x=a;
      float y=z;
      float rim=.68;
      vec3 col=vec3(.003,.003,.027);
      // The switch of coordinates between scenes reverses depth and changes
      // the rotational symmetry. The player always has the same fixed target.
      if (stage < .5) {
        // A blue and rose cornea, stretched into an almond.
        rim=length(p*vec2(.51,1.04))+.09*abs(p.x);
        k=9.;
        x=a+.25*sin(r*3.-d)+.17*d;
        y=1.8*log(r)+d+.18*sin(7.*x+tm*.42);
        phi=.39+.14*sin(3.*x+tm*.24)+.06*cos(4.*r);
      } else if (stage < 1.5) {
        // Prismatic hexagonal folds.
        rim=r;
        k=6.;
        x=a+.36*d+.18*z;
        y=z*1.75+d*1.55+.43*abs(cos(3.*x));
        phi=.13+.14*sin(3.*x+d)+.035*z;
      } else if (stage < 2.5) {
        // The spiral spins inwards while the notes fly outwards.
        rim=length(p*vec2(1.25,.7));
        k=5.;
        x=a+.82*log(r)-d*.44+.2*cos(2.*a+tm*.3);
        y=1.58*log(r)-d*1.65+.23*sin(x*5.);
        phi=.12+.13*sin(5.*x+.85*y)+.11*log(r);
      } else if (stage < 3.5) {
        // A hall of mirrors.
        rim=r;
        k=4.;
        x=a-.28*d+.12*cos(z*4.+tm);
        y=log(r)*2.55+d*1.25+.4*abs(sin(x*4.));
        phi=.42+.29*cos(y*2.2)+.08*sin(4.*x);
      } else {
        rim=r;
        k=12.;
        x=a+.3*sin(tm*.65+.7*z)+.3*d;
        y=z*1.88+d*2.+.17*cos(k*x);
        phi=.62+.42*sin(y*.91+tm*.6)+.13*cos(k*x);
      }
      vec2 uv=vec2(abs(fract(.5+k*x/TAU)-.5)*2.,y);
      float edge=.77+.13*sin(uv.y*3.+x*k)-rim;
      float ridge = sin(edge*11.+tm*.48+.75*cos(x*k));
      vec3 glass=vec3(0.);
      for (int i=0;i<4;i++) {
        float j=float(i);
        // Nested reflective creases. A broad band and thin bright contour
        // share a distance field so the surface reads at lower resolutions.
        vec2 q=uv;
        q.y+=.12*j*cos(q.x*3.14+tm*.47);
        q=rot(j*.76+.13*sin(.58*tm))*(q+vec2(.18,-.12)*j);
        q += .24*sin(q.yx*4. + .53*tm+j);
        q += .08*cos(q.yx*7.8-.21*tm);
        float h=sin(q.x*4.4+cos(q.y*3.3)+j+ridge*.5);
        float f=sin(q.y*3.+sin(q.x*4.+tm*.32)+1.37*j);
        float dist=h+.7*f;
        float light=.2+.8*pow(abs(f),2.);
        float density=.7*spark(dist,4.5)+1.25*spark(dist,24.)+.27*spark(dist-.29,11.);
        glass+=tint(phi+.038*j+.043*dist)*density*light;
        glass+=vec3(.68,.86,1.)*spark(dist,67.)*light*.52;
      }
      float m=.29+.78*smoothstep(.03,.38,abs(ridge))+.33*thump;
      float s=sin(x*k*2.+.3*sin(z*9.+tm)+.48*cos(5.*y));
      vec3 plasma=tint(phi+.15)*(.46*spark(s,11.)+.23*spark(s,3.));
      col+=glass*m+plasma;
      col+=tint(phi+.05)*(.16+.55*spark(edge,10.)+.16*cos(y*4.+x*k));
      col*=.3+.7*smoothstep(.35,.83,r);
      // The playable band is deliberately darker than the periphery.
      col*=.47+.52*smoothstep(.6,1.08,r);
      col*=1.-.61*smoothstep(.78,1.24,abs(p.y));
      col*=.54+.5*smoothstep(.12,.95,abs(p.x)+abs(p.y)*.28);
      col*=.89 + .32*surge;
      float front=fract(log(r+.02)*.73-d);
      col+=tint(phi+.45)*.36*spark(front-.5,37.)*smoothstep(.6,1.,r);
      // A crown of blinking eyes in the fourth scene. Cylindrical coordinates
      // keep every reflection tangential to the central aperture.
      if (stage>2.5 && stage<3.5 && r>.8 && soft<.5) {
        vec3 under=col;
        float orbit=8.*a/TAU+.13*tm+.04*sin(tm);
        float id=floor(orbit+.5);
        float theta=(orbit-id)*TAU/8.;
        float wave=cos(id*PI*.5+tm);
        vec2 v=vec2(sin(theta)*r,cos(theta)*r-1.03-.078*wave)*3.15;
        float openness=.065+.935*smoothstep(-1.,-.78,sin(tm*2.25+id*1.5708));
        float shape=abs(v.y)+.43*(v.x*v.x*max(.64,openness)-openness);
        vec2 point=v+vec2(.12*sin(id*PI+tm*.68),.045);
        float q=length(point);
        float arg=atan(point.y,point.x);
        float spoke=sin(arg*25.+2.*sin(arg*13.)+7.*q);
        vec3 pearl=vec3(.75,.81,1.)*(.85-.7*abs(v.x))+.35*tint(phi);
        vec3 mini=tint(.32+.11*wave+.042*spoke)*(.87+.38*spoke)
                 + .72*tint(.09)*spark(q-.19,68.);
        mini *= smoothstep(.14,.16,q);
        mini+=vec3(1.)*spark(length(point-vec2(.058,.107)),89.)*2.;
        vec3 mirror=mix(mini,pearl,smoothstep(.336,.36,q));
        col=mix(col,mirror,1.-smoothstep(-.022,.004,shape));
        col*=1.-.85*spark(shape,23.);
        col+=tint(.34+wave*.15)*1.8*spark(shape-.055,49.);
        col+=tint(.87)*.48*spark(shape-.11,52.);
        col=mix(under,col,smoothstep(.8,.84,r)*(1.-smoothstep(.405,.497,abs(orbit-id))));
      }
      // Independent radial filaments inside the iris.
      float lens=r/aperture;
      float arc=a+.058*sin(8.*lens-d)+.12*tm;
      float hair=sin(arc*37.+sin(lens*11.+tm)+2.*sin(arc*9.));
      hair+=.5*sin(arc*79.+lens*12.)+.25*cos(arc*153.-lens*25.);
      float pupil=.45+.045*cos(tm*1.66)-.11*surge;
      vec3 iris=tint(phi+.06*sin(7.*a)+.12*lens)*(.54+.26*hair);
      iris+=tint(phi+.46)*spark(lens-pupil-.05-hair*.012,16.)*(1.1+.48*hair);
      iris+=vec3(.18,.28,.55)*spark(lens-.85-hair*.073,12.);
      iris*=smoothstep(pupil-.01,pupil+.018,lens)*(1.-smoothstep(.77,1.,lens));
      col=mix(iris+vec3(.001,.002,.014),col,smoothstep(.92,1.04,lens));
      col+=tint(phi)*.21*spark(lens-1.,9.);
      col*=1.-soft*.57;
      col=1.-exp(-col*1.52);
      gl_FragColor=vec4(col,1.);
    }
  `;

  class Field {
    constructor(canvas) {
      this.canvas = canvas;
      this.scale = 1;
      this.started = false;
      this.ready = false;
      canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        this.ready = false;
      });
      canvas.addEventListener('webglcontextrestored', () => this.init());
    }
    init() {
      this.started = true;
      const gl = this.gl = this.canvas.getContext('webgl', {
        antialias:false, depth:false, alpha:false, powerPreference:'low-power'
      });
      if (!gl) return;
      const program = gl.createProgram();
      for (const [kind, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.warn(gl.getShaderInfoLog(shader));
          return;
        }
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      this.u = {};
      for (const name of ['pixels','t','stage','thump','surge','drive','soft'])
        this.u[name] = gl.getUniformLocation(program, name);
      this.ready = true;
      this.resize();
    }
    resize() {
      if (!this.ready) return;
      const {clientWidth:w,clientHeight:h} = this.canvas;
      const ratio = Math.min(1.6, devicePixelRatio, Math.sqrt(1240000 / (w * h))) * this.scale;
      this.canvas.width = Math.round(w * ratio);
      this.canvas.height = Math.round(h * ratio);
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.gl.uniform2f(this.u.pixels, this.canvas.width, this.canvas.height);
    }
    render(t, stage, beat, intensity, drive, soft) {
      if (!this.started) this.init();
      if (!this.ready) return false;
      const {gl, u} = this;
      // Resolution scaling only affects the scenery, never the timing display.
      if (t < this.previous || !this.previous) this.slow = 0;
      if (t - this.previous > .029) this.slow++;
      else this.slow = Math.max(0, this.slow - .5);
      this.previous = t;
      if (this.slow >= 10 && this.scale > .47) {
        this.scale *= .75;
        this.slow = 0;
        this.resize();
      }
      gl.uniform1f(u.t, t);
      gl.uniform1f(u.stage, stage);
      gl.uniform1f(u.thump, beat * (soft ? .25 : 1));
      gl.uniform1f(u.surge, intensity * (soft ? .2 : 1));
      gl.uniform1f(u.drive, drive * (soft ? .1 : 1));
      gl.uniform1f(u.soft, +soft);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }
  }

  function circle(c, r, color, width) {
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function star(c, x, y, size, color) {
    c.beginPath();
    c.moveTo(x, y - size);
    c.quadraticCurveTo(x + size * .09, y - size * .09, x + size * .8, y);
    c.quadraticCurveTo(x + size * .09, y + size * .09, x, y + size);
    c.quadraticCurveTo(x - size * .09, y + size * .09, x - size * .8, y);
    c.quadraticCurveTo(x - size * .09, y - size * .09, x, y - size);
    c.fillStyle = color;
    c.fill();
  }
  const spectrum = ['#7afffa','#ff8dff','#96bfff','#fff3d3','#fff'];
  class Visions {
    constructor() {
      this.field = new Field(document.querySelector('#space'));
      this.canvas = document.querySelector('#rings');
      this.c = this.canvas.getContext('2d');
      this.stars = Array.from({length:450}, () => ({
        a:rand() * TAU, z:rand(), size:rand(), color:spectrum[Math.floor(rand() * 5)],
        x:rand(), y:rand()
      }));
      this.burst = [];
      this.soft = false;
      this.cursor = [0, 0];
      this.resize();
    }
    resize() {
      const {clientWidth:w, clientHeight:h} = this.canvas;
      this.w = w;
      this.h = h;
      this.size = Math.min(w, h);
      this.r = this.size * .16;
      this.thick = Math.max(2, this.size / 300);
      const ratio = Math.min(devicePixelRatio || 1, 2.3, Math.sqrt(3600000 / (w * h)));
      this.canvas.width = Math.round(w * ratio);
      this.canvas.height = Math.round(h * ratio);
      this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
      this.field.resize();
    }
    home(t) {
      const {c, w, h, stars, cursor} = this;
      c.clearRect(0, 0, w, h);
      if (this.soft) return;
      c.save();
      for (let i = 0; i < stars.length * .61; i++) {
        const s = stars[i];
        const x = s.x * w + Math.cos(t * .18 + s.a) * s.z * 19 + cursor[0] * s.z * 15;
        const y = (s.y * h - t * (1 + s.z * 3.5)) % h + cursor[1] * s.z * 15;
        const glow = .5 + .5 * Math.sin(s.a + t * (1 + s.z));
        c.globalAlpha = glow * .69;
        if (s.size > .93) {
          star(c, x, y < 0 ? y + h : y, 2 + s.z * 6, s.color);
        } else {
          c.fillStyle = s.color;
          c.fillRect(x, y < 0 ? y + h : y, s.size * 1.9, s.size * 1.9);
        }
      }
      c.restore();
    }
    reset() {
      this.burst = [];
      this.impact = -10;
      this.driven = 0;
      this.power = 0;
    }
    strike(event, now) {
      if (event.type === 'miss') return;
      this.impact = now;
      this.power = event.type === 'perfect' ? 1 : .55;
      this.driven += this.power;
      const n = this.soft ? 14 : Math.ceil(92 * this.power);
      const hue = IrisScore.scenes[event.note.scene].hue;
      for (let i = 0; i < n; i++) {
        const a = rand() * TAU;
        this.burst.push({
          a, start:now, age:.4 + rand() * .69, v:.15 + rand() * .75, z:rand() * .47,
          color:'hsl(' + (hue + 130 * rand()) + ' 100% ' + (68 + rand() * 30) + '%)',
          star:rand() > .82, size:.2 + rand()
        });
      }
    }
    dust(t, surge, drive, direction) {
      const {c, stars, size, w, h} = this;
      c.save();
      const tm = (t * .23 + drive * .075) * (this.soft ? .1 : 1);
      const amount = this.soft ? 65 : 420;
      for (let i = 0; i < amount; i++) {
        const s = stars[i];
        const z = (s.z + tm) % 1;
        const depth = .04 + (direction ? z : 1 - z);
        const r = (.12 + s.x * .22) * size / depth;
        if (r < this.r * 1.06 || r > Math.hypot(w, h) * .51) continue;
        const a = s.a + tm * .38 + depth * Math.sin(s.a * 3) * .36;
        const x = r * Math.cos(a), y = r * Math.sin(a);
        const b = Math.min(3, .53 / depth) * (s.size + .45);
        c.globalAlpha = clamp((1 - depth) * 1.4 + surge * .47) * .85;
        if (s.size > .94) star(c, x, y, b * 3.8, s.color);
        else {
          const trail = 1 + (.006 + .067 * surge) / (depth + .4);
          c.lineWidth = Math.max(b, .6);
          c.strokeStyle = s.color;
          c.beginPath();
          c.moveTo(x,y);
          c.lineTo(x * trail, y * trail);
          c.stroke();
        }
      }
      c.restore();
    }
    explosion(now, surge) {
      const {c, r, size} = this;
      c.save();
      this.burst = this.burst.filter(p => {
        const life = (now - p.start) / p.age;
        if (life < 0 || life >= 1) return false;
        const a = p.a + life * p.z;
        const radius = (r + size * life * p.v) / (1 - life * p.z);
        const x = radius * Math.cos(a), y = radius * Math.sin(a);
        c.globalAlpha = (1 - life) ** 1.7;
        if (p.star) star(c, x, y, p.size * (10 - life * 7), p.color);
        else {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x * (1.02 + .12 * p.z), y * (1.02 + .12 * p.z));
          c.strokeStyle = p.color;
          c.lineWidth = p.size * 2.4;
          c.stroke();
        }
        return true;
      });
      if (surge > .015 && !this.soft) {
        c.globalAlpha = surge * .57;
        const size = r * (1 + (now - this.impact) * 5);
        circle(c, size, '#c6c1ff', 1.6);
      }
      c.restore();
    }
    // Full playable 2D scenery for browsers without WebGL.
    fallback(t, scene, pulse) {
      const {c, r, size} = this;
      const hue = IrisScore.scenes[scene].hue;
      const n = [7,6,5,4,12][scene];
      const tm = this.soft ? 0 : t * (scene === 2 ? -.27 : .25);
      const bg = c.createRadialGradient(0,0,0,0,0,size);
      bg.addColorStop(0,'#080320');
      bg.addColorStop(.36,'hsl('+hue+' 84% 12%)');
      bg.addColorStop(.76,'#07021f');
      bg.addColorStop(1,'#01010a');
      c.fillStyle = bg;
      c.fillRect(-this.w/2, -this.h/2, this.w, this.h);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const layers = this.soft ? 16 : 44;
      for (let j = 0; j < layers; j++) {
        const q = (j / layers + tm * .52 + 60) % 1;
        const a = tm + q * .97;
        c.beginPath();
        for (let i = 0; i <= 200; i++) {
          const x = TAU * i / 200;
          const b = (.82 + Math.sin(n * (x + a)) * .17 + .12 * Math.sin(x * n * 2. - a * 6.));
          const dist = r * (1.12 + q * q * 7 * b) * (1. + pulse * .048);
          c.lineTo(Math.cos(x) * dist, Math.sin(x) * dist);
        }
        c.closePath();
        c.globalAlpha = Math.sin(Math.PI * q) * .52;
        c.strokeStyle = 'hsl(' + (hue + q * 180) + ' 98% 60%)';
        c.lineWidth = j % 3 ? 1 : 3;
        c.stroke();
      }
      c.restore();
      const iris = c.createRadialGradient(0,0,0,0,0,r);
      [[0,'#000'],[.43,'#020314'],[.48,'#ffbc71'],[.64,'#1bbafd'],[.92,'#481d89'],[1,'#04041e']].forEach(([x,color])=>iris.addColorStop(x,color));
      circle(c,r,iris);
    }
    crystals(t, scene, drive, surge) {
      // Project orbiting octahedra onto the field. Back faces pass through
      // the glass, but stay out of the timing lane.
      const {c, size} = this;
      if (this.soft || (scene !== 1 && scene !== 4)) return;
      const time = t * .32 + drive * .09;
      const amount = scene === 1 ? 10 : 16;
      c.save();
      for (let i=0; i<amount; i++) {
        const theta = i / amount * TAU + time * (scene === 1 ? 1 : -1);
        const z = Math.sin(theta * 3 + time * 1.3);
        const projection = 1 / (1.0 - z * .19);
        const dist = (.62 + .058 * Math.cos(2 * theta)) * projection;
        const turn = theta * 2 + time * 3;
        const length = (.047 + .014 * surge) * projection * size;
        const hue = (scene === 1 ? 186 : 22) + 42 * z;
        const point = j => {
          const angle = j / 4 * TAU + turn;
          const w = Math.sin(angle);
          return [length * (.59 * Math.cos(angle)), length * .24 * w, w];
        };
        c.save();
        c.rotate(theta);
        c.translate(0, -size * dist);
        for (let j=0; j<4; j++) {
          const a=point(j), b=point(j+1);
          for (const side of [-1,1]) {
            c.beginPath();
            c.moveTo(a[0],a[1]);
            c.lineTo(b[0],b[1]);
            c.lineTo(0,side*length*1.45);
            c.closePath();
            c.globalAlpha = a[2]+b[2] > 0 ? .63 : .2;
            c.fillStyle = 'hsl('+(hue+side*25)+' 95% '+(49+a[2]*25+side*13)+'%)';
            c.fill();
            c.strokeStyle = '#efefff';
            c.lineWidth = 1;
            c.stroke();
          }
        }
        c.globalAlpha = .86;
        star(c,0,-1.45*length,length*.36,'#fff');
        c.restore();
      }
      c.restore();
    }
    target(now, round) {
      const {c,r,thick:k} = this;
      const note = round.note;
      const left = note ? note.at - now : 10;
      const ready = Math.abs(left) < round.scene.window;
      const hue = round.scene.hue;
      c.save();
      // A fixed reticle and four markers remain stationary, even in reverse.
      circle(c,r,'#03011fb3',k*3.6);
      c.shadowBlur = ready ? 19 : 8;
      c.shadowColor = ready ? '#87ffff' : '#87aaff';
      circle(c,r,'#fff',k * (ready ? 1.65 : 1.1));
      c.shadowBlur = 0;
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        const s = k * 2.6;
        c.fillStyle = 'white';
        c.beginPath();
        c.moveTo(r + k * 1.6, 0);
        c.lineTo(r + k * 1.6 + s, s * .68);
        c.lineTo(r + k * 1.6 + s, -s * .68);
        c.fill();
        c.strokeStyle = '#f7f8ffb8';
        c.lineWidth = 1;
        for (let m = 1; m < 13; m++) {
          c.rotate(Math.PI / 26);
          c.beginPath();
          c.moveTo(r - k * 1.9, 0);
          c.lineTo(r - k * (m % 3 ? 2.9 : 4), 0);
          c.stroke();
        }
        c.rotate(-Math.PI * 12 / 26);
      }
      c.restore();
      if (!note || left > note.gap) return;
      // Map the time error to a signed distance from the white ring. Leave a
      // brief gap after each note so the next ring has a distinct entrance.
      const f = Math.min(1, left / (note.gap * .84));
      const ratio = note.reverse ? 1 - .83 * f : Math.max(.55, 1 + 1.56 * f);
      const radius = r * ratio;
      const alpha = clamp((1 - left / note.gap) * 7);
      c.save();
      c.globalAlpha = alpha;
      c.rotate(this.soft ? 0 : (note.reverse ? -1 : 1) * now * .95);
      const width = Math.max(k * 2, r * .044);
      const gradient = c.createLinearGradient(-radius,-radius,radius,radius);
      const color = 'hsl('+hue+' 100% 61%)';
      gradient.addColorStop(0, color);
      gradient.addColorStop(.32, '#a7fff9');
      gradient.addColorStop(.67, '#ff7df9');
      gradient.addColorStop(1, '#d77dff');
      circle(c, radius, '#070518ab', width * 2.2);
      c.shadowBlur = this.soft ? 0 : k * 6;
      c.shadowColor = color;
      circle(c, radius, gradient, width * (ready ? 1.35 : 1));
      c.shadowBlur = 0;
      circle(c, radius, '#ffffffce', width * .24);
      const glow = ready ? 1.42 : 1;
      for (let i=0;i<6;i++) {
        c.rotate(TAU / 6);
        star(c, radius, 0, width * glow * 2, 'white');
      }
      c.restore();
    }
    label(t, round) {
      const {c, r} = this;
      const event = round.last;
      const dt = event ? t - event.time : 10;
      const isCount = t < 1.29 && !event;
      let label = '', small = '', color = 'white', alpha = 1;
      if (isCount) {
        label = t < .64 ? '2' : '1';
      } else if (dt < .54) {
        if (event.type === 'miss') {
          label = event.diff < 0 ? '太早' : '错过';
          color = '#ff98c2';
        } else {
          label = event.type === 'perfect' ? '完美' : '命中';
          color = event.type === 'perfect' ? '#9dfffb' : '#fff6e2';
          small = event.restore ? '生命 +1' : '+' + event.bonus;
        }
        alpha = clamp((.54-dt)*5);
      }
      c.save();
      if (label) {
        c.globalAlpha = alpha;
        circle(c, r * .84, 'rgba(2,2,19,.72)');
        c.scale(1 + .1 * Math.exp(-dt * 12),1 + .1 * Math.exp(-dt * 12));
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'italic 900 ' + (r * (isCount ? .67 : .42)) + 'px Arial,"Noto Sans CJK SC",sans-serif';
        c.fillStyle = color;
        c.shadowBlur = 13;
        c.shadowColor = isCount ? '#98b9ff70' : color + '70';
        c.fillText(label, -r * .025, small ? -r * .105 : 0);
        if (small) {
          c.font = 'bold ' + Math.max(13, r*.2) + 'px Arial,sans-serif';
          c.fillStyle = 'white';
          c.fillText(small, 0, r * .29);
        }
      } else {
        star(c, r * .24, -r * .29, r * .116, '#fff');
      }
      c.restore();
    }
    play(now, round) {
      const {c, w, h} = this;
      const scene = round.note?.scene ?? IrisScore.scenes.length - 1;
      const time = Math.max(0, now);
      const surge = Math.exp(-Math.max(0,time-this.impact) * 5.6) * this.power;
      const beat = Math.exp(-(((time-round.scene.start)/round.scene.beat+4)%1)*6);
      const drive = this.driven - surge;
      const gpu = this.field.render(time, scene, beat, surge, drive, this.soft);
      c.save();
      c.clearRect(0, 0, w, h);
      c.translate(w/2, h/2);
      if (!gpu) this.fallback(time, scene, beat);
      this.dust(time, this.soft ? 0 : surge, drive, scene === 2);
      this.crystals(time, scene, drive, surge);
      this.explosion(time, surge);
      this.target(time, round);
      this.label(time, round);
      c.restore();
    }
  }
  window.Visions = Visions;
})();

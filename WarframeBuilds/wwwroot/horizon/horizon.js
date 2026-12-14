// Event Horizon · fixed view for the WarframeBuilds home page.
(() => {
    'use strict';
    const canvas = document.querySelector('canvas[data-horizon]');
    if (!canvas) return;
    const base = document.currentScript.src;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const view = { azimuth: 1.63191, elevation: .3724, roll: .35365,
        speed: 2.5, lensing: 1.5, temperature: 4500 };

    const scene = `
precision highp float;
precision highp sampler2D;
precision highp sampler3D;

// Units: one critical impact parameter at the reference mass.
// Every pixel has its own ray in the plane spanned by the camera and
// its displacement on the sensor. No mesh is used to paint the halo.
uniform sampler2D rays, bends, sky, wisps;
uniform sampler3D eddies;
uniform vec2 sizePx, origin, roll, inclination;
uniform float radiusPx, heading, heat, mass, shadow, scaleDisk, clockSec;
uniform vec4 flow;
uniform float flowMix;
in vec2 coord;
out vec4 outColor;
const float PI = 3.14159265359;
const float TAU = 6.28318530718;
const float INVTAU = .15915494309;
const float M = .19245008973;
const float distanceToObserver = 12.;
float sq(float v){return v*v;}
float sat(float v){return clamp(v,0.,1.);}

// Visible-band palette, in scene linear light. Heat is a reference color
// temperature, not a claim to model bolometric emission or a measured source.
vec3 spectrum(float k){
    vec3 c=mix(vec3(1.,.026,.0025), vec3(1.,.202,.028), smoothstep(.24,.70,k));
    c=mix(c,vec3(1.,.53,.186),smoothstep(.66,1.01,k));
    c=mix(c,vec3(1.,.86,.68),smoothstep(.98,1.25,k));
    c=mix(c,vec3(.51,.72,1.),smoothstep(1.22,1.77,k));
    return mix(c,vec3(.12,.37,1.),smoothstep(1.72,2.6,k));
}

// The second texture stores the exit angle obtained from the SAME curved ray
// as both disk crossings. Sampling a distant sphere with this final direction
// bends and demagnifies stars as the observer or the strength changes.
vec3 universe(vec2 dir, float tableRow, float incoming){
    float exitAngle=textureLod(bends,vec2(tableRow,.5),0.).r;
    // Blend toward a nearer source plane away from the critical curve.
    // This limits the field of the Einstein arc, keeping outer stars distinct.
    float separation=max(0.,sin(incoming)*distanceToObserver/max(mass,.01)-1.);
    float phase=PI-incoming+(exitAngle-PI)/(1.+.63*sq(separation));
    float sn=-sin(phase), cs=-cos(phase);
    vec2 el=inclination;
    vec3 w=vec3(dir.x*sn,el.x*cs+dir.y*el.y*sn,el.y*cs-dir.y*el.x*sn);
    vec2 st=vec2(atan(w.x,-w.z)+heading*TAU,asin(clamp(w.y,-.99999,.99999)))*INVTAU;
    vec2 sampleUV=vec2(.282,.63)+st*vec2(7.,6.86);
    float pix=max(length(dFdx(w)),length(dFdy(w)));
    float lod=clamp(log2(1.+pix*1440.)-1.18,0.,7.);
    vec3 deep=textureLod(sky,sampleUV,lod).rgb;
    // A second, much closer shell contributes fine, weakly shifted points.
    vec2 nearUV=vec2(.364,.723)+vec2(heading+dir.x*incoming*.157,el.x*.19-dir.y*incoming*.157)*vec2(9.,8.76);
    vec3 fine=textureLod(sky,nearUV,.18).rgb;
    float fade=smoothstep(.15,1.65,separation);
    deep=deep*mix(1.17,.97,fade)+max(fine-.044,vec3(0.))*.97*fade;
    return pow(deep,vec3(1.79));
}

// The thin, bright shear layer and the slower, vertically extended gas are
// evaluated along the bent ray. x: b/r; dx: d(b/r)/d(angle). The red, green
// and blue noise channels contain independent vortices, narrow strands and
// larger knots. All UVs wrap at a whole number of turns.
vec4 gas(float b, float x, float dx, float a, float height, float da,
         float los, float spread){
    float unitB=b/scaleDisk;
    float halfArc=min(.038/max(height,.001),.55);
    float width=abs(dx)*halfArc+.0006;
    if(x+width<unitB/5.8 || x-width>unitB/1.01) return vec4(0.);

    float r=clamp(unitB/max(.00005,x),1.01,5.8);
    float inv=1./r, v=inv*sqrt(inv);
    float lr=log(r);
    float omega=.066*v;
    // A pair of overlapping lifetimes lets the faster inner gas stretch
    // filaments without eventually winding them into sub-pixel noise.
    vec2 spiral=vec2(a)-flow.xy*omega-flow.zw;
    float mip=clamp(log2(1.+382.*spread)-.49,0.,5.35);
    vec2 wind=vec2(lr*.66,lr*.61+.22);
    vec3 n0=textureLod(wisps,wind+vec2(spiral.x*3.,0.),mip).rgb;
    vec3 n1=textureLod(wisps,wind+vec2(spiral.y*3.,0.),mip).rgb;
    vec3 n=(mix(n0,n1,flowMix)-.502)*mix(1.,1.38,4.*flowMix*(1.-flowMix));
    vec2 q=vec2(5.*a+lr*.92-.084*clockSec,lr*1.29+.37);
    vec3 lace=textureLod(wisps,q+n.rg*vec2(.024,.009),mip+.6).rgb-.5;
    float knot=dot(n,vec3(.88,.96,.51))+dot(lace,vec3(.47,.46,.22));
    float vein=exp2(clamp(3.94*knot,-3.4,3.9));
    // Projection of the circular velocity onto the photon momentum. For a
    // face-on view los is zero. Positive projection blue-shifts and beams.
    float doppler=1./max(.38,1.-los*sqrt(M)*v);
    float edge=1.035+.045*n.b;
    float body=smoothstep(edge,1.28,r)*(1.-smoothstep(2.58,5.72,r));
    float falloff=pow(1.28*inv,4.17);
    float grav=sqrt(max(.1,1.-3.*M*inv));
    float boost=pow(doppler,2.36)*grav*grav*grav;
    float hot=heat*pow(1.28*inv,.52)*pow(doppler,1.11)*(1.+.28*knot);
    vec3 light=spectrum(hot)*body*falloff*boost*(.45+5.32*vein);
    float depth=body*min(1.,sq(2.08*inv))*(1.76+.34*vein);

    // Four off-midplane optical depth samples in a real 3D noise volume.
    // The derivative of u is integrated locally through the gas thickness.
    // Higher layers puff up, shear and cool instead of duplicating the core.
    vec3 veil=vec3(0.);
    float opacity=0.;
    for(int i=0; i<4; i++){
        float z=(float(i)-1.5)*(1./2.);
        float delta=z*halfArc;
        float y=x+dx*delta+.5*delta*delta*x*(.57735*mass*x/max(.01,b)-1.);
        float rho=unitB/max(.00005,y);
        if(rho>1.01 && rho<5.65){
            float f=1./rho;
            float sweep=a+da*delta;
            float t=TAU*(sweep-clockSec*.024);
            vec2 plane=vec2(cos(t),sin(t))*rho;
            vec3 p=vec3(plane*.118,.5+z*.088);
            float haze=textureLod(eddies,p,0.).r-.5;
            haze+=.55*(textureLod(eddies,p*2.57+vec3(haze*.032),0.).r-.5);
            vec2 uv=vec2(sweep*2.-clockSec*.056+log(rho)*.85,log(rho)*.58+z*.058+.18);
            vec3 band=textureLod(wisps,uv+vec2(.03,.016)*haze,mip+.62).rgb-.5;
            float density=exp2(clamp(3.65*haze+dot(band,vec3(2.34,1.73,2.68)),-4.,3.5));
            density*=smoothstep(1.01,1.31,rho)*(1.-smoothstep(2.5,5.65,rho))*(1.18-abs(z));
            float d=1./max(.38,1.-los*sqrt(M)*f*sqrt(f));
            float strength=density*sq(1.30*f)*sq(1.30*f)*d*d;
            float warmth=heat*sqrt(1.26*f)*sqrt(d)*(.76+haze*.26+band.b*.29);
            veil+=spectrum(warmth)*strength;
            opacity+=density*min(1.,sq(2.*f));
        }
    }
    float path=1.+.4/(1.+height*13.);
    return vec4((light+veil*.18)*path,1.-exp(-depth-opacity*.12));
}

void main(){
    vec2 d=(coord-origin)*sizePx/radiusPx;
    d=vec2(dot(d,roll),dot(d,vec2(-roll.y,roll.x)));
    float B=max(length(d),.00001);
    vec2 axis=d/B;
    // At B=1 the reference ray is critical. Account for the camera's finite
    // distance, then use the orbital angle swept out from the incoming ray.
    float b=B*sqrt((sq(distanceToObserver)+1.)/(sq(distanceToObserver)+B*B));
    float offset=asin(min(.999999,b/distanceToObserver));
    float eta=clamp(mass/b,0.,2.)-1.;
    float tableRow=(512.+512.*sign(eta)*sqrt(abs(eta))+.5)/1025.;
    float se=inclination.x, ce=inclination.y;
    vec2 tilt=vec2(-sign(se)*ce*axis.y,abs(se));
    float h=max(.00001,length(tilt));
    vec2 cf=tilt/h;
    float phi=atan(tilt.y,tilt.x);
    float az=atan(ce*cf.x-se*axis.y*cf.y,axis.x*cf.y)*INVTAU+heading;
    // The same ray can cross the disk twice, separated by pi in its own
    // orbital plane. For each crossing, look up inverse radius and slope.
    float col=((phi+offset)*162.9746617+.5)/769.;
    vec4 ray=textureLod(rays,vec2(col,tableRow),0.);
    vec2 grad=min(fwidth(log(vec2(b)/max(vec2(.001),ray.xy))),vec2(.18));
    float da=-ce*axis.x*INVTAU;
    float los=b*ce*axis.x/scaleDisk;
    float width=max(.001,1./radiusPx);
    vec3 space=universe(axis,tableRow,offset);
    vec4 primary=gas(b,ray.x,ray.z,az,h,da,los,grad.x);
    vec4 secondary=vec4(0.);
    if(b>=shadow && b<3.9*shadow+.36)
        secondary=gas(b,ray.y,ray.w,az+.5,h,da,los,grad.y);
    // For an observer within the gas thickness the incoming segment may
    // already traverse plasma before its first midplane intersection.
    if(abs(se)<.036 && phi>2.5 && abs(axis.y)<.44){
        float before=offset+phi-PI;
        vec4 front=gas(b,sin(before),cos(before),az-.5,h,da,los,.016);
        primary+=front*(1.-smoothstep(.015,.036,abs(se)));
        primary.a=sat(primary.a);
    }
    float sep=b-shadow;
    vec3 scene=space*smoothstep(-width,width,sep);
    scene=scene*(1.-secondary.a)+secondary.rgb*.34;
    // Unresolved higher-order images: an antialiased cusp with a narrow
    // orange shoulder. Suppress any contribution from the captured sky.
    float px=max(.0042*shadow,width*.63);
    float peak=exp(-sq((sep-.003)/px))*(.0042*shadow/px);
    float shoulder=exp(-abs(sep)*78./shadow);
    float soft=exp(-abs(sep)*18./shadow);
    float facing=axis.x*ce;
    vec3 ring=spectrum(heat*(.98+.27*facing))*(.93+.47*facing);
    scene+=ring*(peak*2.85+.48*shoulder+.044*soft)*smoothstep(-.13,-.018,sep);
    scene=scene*(1.-primary.a)+primary.rgb;
    // Keep full precision in the hot filaments before the glare pass.
    vec3 film=pow(max(vec3(0.),1.-exp(-scene*.94)),vec3(.57));
    // Hold some color in the shoulder, even on the beamed side.
    float l=max(.001,max(max(scene.r,scene.g),scene.b));
    film=mix(film, pow(scene/l,vec3(.32)), .35*smoothstep(1.6,7.,l));
    outColor=vec4(film, smoothstep(.67,1.03,b/shadow));
}
`;
const down=`
precision highp float;
uniform sampler2D image;
uniform vec2 tap;
in vec2 coord;
out vec4 outColor;
void main(){
   vec3 v=texture(image,coord).rgb*4.;
   vec2 a=vec2(tap.x,0.),b=vec2(0.,tap.y);
   v+=(texture(image,coord+a).rgb+texture(image,coord-a).rgb+texture(image,coord+b).rgb+texture(image,coord-b).rgb)*2.;
   v+=texture(image,coord+a+b).rgb+texture(image,coord-a+b).rgb+texture(image,coord+a-b).rgb+texture(image,coord-a-b).rgb;
   v/=16.;
   #ifdef EXTRACT
     v*=smoothstep(.085,.79,max(v.r,max(v.g,v.b)));
   #endif
   outColor=vec4(v,1.);
}`;
const grade=`
precision highp float;
in vec2 coord;
uniform sampler2D base,small,fine,medium,wide;
uniform vec2 aspect;
uniform float sharpen;
out vec4 outColor;
void main(){
   vec4 scene=texture(base,coord);
   vec3 g0=texture(small,coord).rgb,g1=texture(fine,coord).rgb,g2=texture(medium,coord).rgb,g3=texture(wide,coord).rgb;
   vec3 flame=max(g0*.14+g1*.2+g2*.41+g3*.52-.002,vec3(0.));
   vec3 beam=vec3(0.);
   for(int i=1;i<6;i++){
      vec2 v=vec2(float(i)*.074*aspect.x,0.);
      beam+=(texture(medium,coord+v).rgb+texture(medium,coord-v).rgb)*(6.-float(i));
   }
   vec3 glow=(flame+beam*.0047)*vec3(1.,.73,.55);
   vec3 color=scene.rgb;
   if(sharpen>0.){
      vec2 p=.75/vec2(textureSize(base,0));
      vec3 b=(texture(base,coord+p).rgb+texture(base,coord-p).rgb+texture(base,coord+vec2(p.x,-p.y)).rgb+texture(base,coord-vec2(p.x,-p.y)).rgb)*.25;
      color+=clamp((color-b)*sharpen,vec3(-.045),vec3(.055));
   }
   color=1.-(1.-color)*exp(-glow*scene.a);
   vec2 v=(coord-.5);
   color*=1.-.27*smoothstep(.11,.51,dot(v,v));
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
   color+=grain*(.012+.02*color.r)*min(1.,color.r*40.);
   outColor=vec4(color,1.);
}`;

    function renderer(gl, stars, gas) {
        const vertex = `void main(){
            vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
            coord = p;
            gl_Position = vec4(p*2.-1.,0.,1.);
        }`;
        function compile(type, source) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, '#version 300 es\n' + source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
                throw new Error(gl.getShaderInfoLog(shader));
            return shader;
        }
        const vs = compile(gl.VERTEX_SHADER, 'out vec2 coord;\n' + vertex);
        function pass(fragment, textures) {
            const program = gl.createProgram();
            const fs = compile(gl.FRAGMENT_SHADER, fragment);
            gl.attachShader(program, vs);
            gl.attachShader(program, fs);
            gl.linkProgram(program);
            gl.deleteShader(fs);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS))
                throw new Error(gl.getProgramInfoLog(program));
            gl.useProgram(program);
            const uniforms = {};
            for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
                const name = gl.getActiveUniform(program, i).name;
                uniforms[name] = gl.getUniformLocation(program, name);
            }
            textures.forEach((name, i) => gl.uniform1i(uniforms[name], i));
            return (target, inputs) => {
                gl.useProgram(program);
                gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null);
                gl.viewport(0, 0, target?.width ?? canvas.width, target?.height ?? canvas.height);
                inputs.forEach(({ type, texture }, i) => {
                    gl.activeTexture(gl.TEXTURE0 + i);
                    gl.bindTexture(type, texture);
                });
                return uniforms;
            };
        }
        const trace = pass(scene, ['rays','bends','sky','wisps','eddies']);
        const extract = pass('#define EXTRACT\n' + down, ['image']);
        const blur = pass(down, ['image']);
        const composite = pass(grade, ['base','small','fine','medium','wide']);
        gl.deleteShader(vs);

        function map(type, repeat = false, mip = false) {
            const texture = gl.createTexture();
            gl.bindTexture(type, texture);
            gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
            gl.texParameteri(type, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
                gl.texParameteri(type, axis, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
            return { type, texture };
        }
        const flat = gl.TEXTURE_2D;
        function imageMap(image) {
            const result = map(flat, true, true);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.texImage2D(flat, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.generateMipmap(flat);
            return result;
        }
        function atlas(data, width, height, format) {
            const result = map(flat);
            const full = gl.getExtension('OES_texture_float_linear');
            const internal = format === gl.RED ? (full ? gl.R32F : gl.R16F) : (full ? gl.RGBA32F : gl.RGBA16F);
            gl.texImage2D(flat, 0, internal, width, height, 0, format, gl.FLOAT, data);
            return result;
        }
        const volume = map(gl.TEXTURE_3D, true);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 64, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, atmosphere());
        const inputs = [...geodesics(), imageMap(stars), imageMap(gas), volume];
        const targets = [1,3,8,22,55].map(divisor => ({ ...map(flat), divisor, buffer: gl.createFramebuffer() }));
        const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        function resize(width, height, quality) {
            const scale = Math.min(devicePixelRatio || 1, 2, maxSize / Math.max(width,height),
                Math.sqrt(2300000 / (width * height))) * quality;
            const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
            if (targets[0].width === w && targets[0].height === h) return;
            canvas.width = w;
            canvas.height = h;
            for (const t of targets) {
                t.width = Math.max(1, Math.round(w / t.divisor));
                t.height = Math.max(1, Math.round(h / t.divisor));
                gl.bindTexture(flat, t.texture);
                gl.texImage2D(flat, 0, gl.RGBA8, t.width, t.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                gl.bindFramebuffer(gl.FRAMEBUFFER, t.buffer);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, flat, t.texture, 0);
                if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
                    throw new Error('Incomplete render target');
            }
        }
        const paint = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
        return (time, quality) => {
            const w = canvas.clientWidth, h = canvas.clientHeight;
            resize(w, h, quality);
            const u = trace(targets[0], inputs);
            const { azimuth, elevation, roll, lensing, temperature } = view;
            const home = canvas.hasAttribute('data-home');
            const phone = home && w <= 760;
            const portrait = !home && w / h < 1.1;
            const tablet = home && !phone && w / h < 1.1;
            const x = phone || portrait ? .52 : Math.min(.69, Math.max(.608, .805 - .1*w/h));
            const y = phone ? .38 : tablet ? .31 : portrait ? .42 : .443;
            const radius = phone || portrait ? Math.min(.201*w, .19*h) : Math.min(.123*w, .1953*h);
            gl.uniform2f(u.sizePx, canvas.width, canvas.height);
            gl.uniform2f(u.origin, x, 1-y);
            gl.uniform1f(u.radiusPx, radius * canvas.height/h);
            gl.uniform2f(u.roll, Math.cos(roll), Math.sin(roll));
            gl.uniform2f(u.inclination, Math.sin(elevation), Math.cos(elevation));
            gl.uniform1f(u.heading, azimuth / (2*Math.PI));
            gl.uniform1f(u.heat, temperature / 5700);
            gl.uniform1f(u.mass, .43 + .57*lensing);
            gl.uniform1f(u.shadow, .43 + .57*lensing);
            gl.uniform1f(u.scaleDisk, .74 + .26*lensing);
            gl.uniform1f(u.clockSec, time);
            const cycle = time/12, a = Math.floor(cycle), b = Math.floor(cycle+.5);
            gl.uniform4f(u.flow, (cycle-a-.5)*12, (cycle-b)*12, a*.2173, b*.2173-.10865);
            gl.uniform1f(u.flowMix, .5+.5*Math.cos(2*Math.PI*cycle));
            paint();
            for (let i=1; i<targets.length; i++) {
                const prev = targets[i-1];
                const p = (i === 1 ? extract : blur)(targets[i], [prev]);
                gl.uniform2f(p.tap, 1.46/prev.width, 1.46/prev.height);
                paint();
            }
            const post = composite(null, targets);
            gl.uniform2f(post.aspect, canvas.height/canvas.width, 1);
            gl.uniform1f(post.sharpen, quality < .92 ? .41 : .095);
            paint();
        };

        // Build a small atlas of null geodesics in the observer's orbital plane.
        // x = b/r, x'' = k x² - x. The independent variable is swept angle, not
        // time. Fourth-order Taylor stepping with h = π/512 from x=0, x'=1.
        // Rows are quadratic in the distance from the critical impact parameter:
        // this preserves the steep deflection gradient at the photon sphere.
        function geodesics(){
          const N=1025,W=769, step=Math.PI/512;
          const path=new Float32Array(N*W*4), exits=new Float32Array(N);
          for(let j=0;j<N;j++){
            const q=(j-512)/512,k=(1+q*Math.abs(q))/Math.sqrt(3);
            let x=0,v=1,end=0,i=0;
            const row=j*W;
            for(;i<1281 || (!end && i<2600);i++){
              if(i<W){path[(row+i)*4]=x;path[(row+i)*4+2]=v;}
              if(i>=512 && i<512+W){path[(row+i-512)*4+1]=x;path[(row+i-512)*4+3]=v;}
              if(end){if(x>-.48 && x<0) x-=step;continue;}
              const a=k*x*x-x,b=(2*k*x-1)*v,c=2*k*v*v+(2*k*x-1)*a,d=6*k*v*a+(2*k*x-1)*b;
              const dx=step*(v+step*(a*.5+step*(b/6+step*c/24)));
              if(x+dx<0){end=(i-x/dx)*step;v=-1;}else v+=step*(a+step*(b*.5+step*(c/6+step*d/24)));
              x+=dx;
              if(x>=1.64){x=1.64;v=0;end=9.9;}
            }
            exits[j]=j>=512?exits[j-1]:end;
          }
          return [atlas(path,W,N,gl.RGBA),atlas(exits,N,1,gl.RED)];
        }

        // Periodic trilinear fBm in a 64³ volume. The data is scalar, not sprites.
        function atmosphere(){
          const n=64, s=new Float32Array(n*n*n);
          let seed=249819;
          function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296-.5;}
          const mix=(x,y,t)=>x+(y-x)*t;
          for(let f=4,a=.84;f<=64;f*=2,a*=.59){
            const field=Float32Array.from({length:f*f*f},rnd), m=f-1;
            const g=Uint32Array.from({length:n},(_,i)=>(i*f/n)|0);
            const b=Float32Array.from({length:n},(_,i)=>{const t=i*f/n-g[i];return t*t*(3.-2.*t);});
            for(let z=0,j=0;z<n;z++)for(let y=0;y<n;y++){
              const A=g[z]*f*f, B=((g[z]+1)&m)*f*f, C=g[y]*f,D=((g[y]+1)&m)*f;
              for(let x=0;x<n;x++,j++){
                const l=g[x],r=(l+1)&m;
                const xy=mix(mix(field[A+C+l],field[A+C+r],b[x]),mix(field[A+D+l],field[A+D+r],b[x]),b[y]);
                const yz=mix(mix(field[B+C+l],field[B+C+r],b[x]),mix(field[B+D+l],field[B+D+r],b[x]),b[y]);
                s[j]+=mix(xy,yz,b[z])*a;
              }
            }
          }
          return Uint8Array.from(s,q=>Math.min(255,Math.max(0,Math.round(127.5+q*203))));
        }
    }

    const readImage = async name => {
        const image = new Image();
        image.src = new URL(name + '.webp', base).href;
        await image.decode();
        return image;
    };
    let gl, draw, fence, frame = 0, visible = false, loading = false;
    let last = 0, time = 2.35, quality = 1, slowFrames = 0;
    function fallback(error) {
        canvas.style.visibility = 'hidden';
        if (error) console.warn('Event Horizon', error);
    }
    function tick(now) {
        frame = 0;
        if (!draw || !visible || document.hidden || motion.matches) return;
        frame = requestAnimationFrame(tick);
        if (last && now-last < 32) return;
        if (fence) {
            if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
            gl.deleteSync(fence);
            fence = null;
            if (last && now-last > 52) {
                if (++slowFrames >= 4) {
                    quality = Math.max(.55, quality-.15);
                    slowFrames = 0;
                }
            } else slowFrames = 0;
        }
        if (last) time += (now-last)/1000 * view.speed;
        last = now;
        try {
            draw(time, quality);
            fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            canvas.style.visibility = 'visible';
        } catch (error) {
            cancelAnimationFrame(frame);
            frame = 0;
            draw = null;
            fallback(error);
        }
    }
    async function update() {
        cancelAnimationFrame(frame);
        frame = last = 0;
        if (motion.matches) fallback();
        if (!visible || document.hidden || motion.matches || loading) return;
        if (!draw) {
            loading = true;
            try {
                gl = canvas.getContext('webgl2', { alpha:false, depth:false, stencil:false, antialias:false });
                if (!gl || gl.isContextLost()) return;
                const images = await Promise.all([readImage('sky'), readImage('gas')]);
                draw = renderer(gl, ...images);
            } catch (error) {
                fallback(error);
                return;
            } finally { loading = false; }
        }
        frame = requestAnimationFrame(tick);
    }
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        draw = fence = null;
        fallback();
    });
    canvas.addEventListener('webglcontextrestored', update);
    document.addEventListener('visibilitychange', update);
    motion.addEventListener('change', update);
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
    }).observe(canvas.parentElement);
})();

// Real-hair recolor for option D (Live Mirror).
// MediaPipe Hair Segmenter -> soft hair mask -> luminance-preserving dye in a fullscreen
// shader that draws the camera / demo photo itself. No strand geometry.
import * as THREE from 'three';
import { FilesetResolver, ImageSegmenter } from './vendor/mediapipe/vision_bundle.mjs';

export async function createHairSegmenter(base = './vendor/mediapipe/', mode = 'IMAGE') {
  const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
  const seg = await ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: base + 'hair_segmenter.tflite' },
    runningMode: mode,
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
  let lastTs = -1;
  const pick = (r) => {
    const ms = r.confidenceMasks || [];
    // hair_segmenter: index 0 background, 1 hair
    const m = ms.length > 1 ? ms[1] : ms[0];
    return m || null;
  };
  return {
    image(src) { return pick(seg.segment(src)); },
    video(src, ts) { if (ts <= lastTs) ts = lastTs + 0.01; lastTs = ts; return pick(seg.segmentForVideo(src, ts)); },
  };
}

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float; varying vec2 vUv;
uniform sampler2D tSrc, tMask;
uniform sampler2D tStyle;       // chosen style: photographed hair cutout, RGBA (rgb = hair, a = alpha)
uniform sampler2D tPlate;       // fill for the visitor's own hair (background / skin / clothes zones)
uniform sampler2D tAux;         // r = own hair to hide (dilated), g = face protection
uniform vec4 uCrop;            // xy offset, zw scale (object-fit: cover)
uniform vec3 uColA, uColB;
uniform float uMix, uMode;     // uMode 0 blend, 1 ombre
uniform float uStrength;       // dye amount
uniform float uGloss;
uniform float uTop, uBot;      // hair vertical extent, image-top-origin fractions
uniform vec2 uTexel;
uniform float uHasMask;
uniform float uMirror;         // 1 = mirror horizontally (selfie)
uniform float uHasStyle;       // 1 = a style cutout is selected
uniform float uStyleFade;      // fades the style out toward full profile
uniform mat3 uT2S;             // target source pixel (top-left origin) -> style pixel (top-left origin)
uniform vec2 uSrcSize;         // target source size in pixels
uniform vec2 uStyleSize;       // style image size in pixels
uniform vec3 uStyleGain;       // light / white-balance match (target cheek vs style cheek)
uniform float uSplit;          // before/after divider, display x 0..1; <0 off
uniform vec3 uTfFrame;         // d4 target face frame: origin x, y (source px), fw
uniform vec2 uTfAx, uTfAy;     // d4 target face axes
uniform vec3 uSfFrame;         // d4 style face frame: origin x, y (style px), fw
uniform vec2 uSfAx, uSfAy;     // d4 style face axes
uniform vec2 uSideK;           // d4 per-side horizontal scale (left, right) anchoring style edges to the face oval
uniform float uDv;             // d4 vertical slide (pitch)
uniform float uPerSide;        // d4 1 = per-side warp, 0 = legacy affine uT2S
uniform vec3 uKeepTop;         // d4 x = v where keep-own-hair fades in (upper), y = fully kept above, z = enable

vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10; return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)), d/(q.x+e), q.x);} 
vec3 hsv2rgb(vec3 c){ vec4 K=vec4(1.,2./3.,1./3.,3.); vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www); return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);} 
float luma(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
float blurMask(vec2 uv){
  float m=0.; float w=0.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ float ww=exp(-float(i*i+j*j)/4.0); m+=texture2D(tMask, uv+vec2(float(i),float(j))*uTexel*1.5).r*ww; w+=ww; }
  return m/w;
}
// light pixels (skin, pale baby-hair wisps over skin) only count as hair when the mask is confident,
// so light shades like rose no longer leave a pink haze along the hairline / forehead.
float softMaskL(float m, float ls){
  float light = smoothstep(0.20, 0.48, ls);
  float lo = 0.22 + 0.62 * light;
  float hi = 0.72 + 0.26 * light;
  return smoothstep(lo, hi, m);
}
// luminance-preserving dye (v4): hue -> dye; saturation moves toward the dye but light,
// thin see-through strands at the hairline take less pigment (no bright coloured rim);
// lightness = source lightness + partial move toward the dye lightness.
vec3 dye(vec3 src, vec3 target){
  vec3 hs = rgb2hsv(src); vec3 ht = rgb2hsv(target);
  float ls = luma(src); float lt = luma(target);
  float take = 1.0 - 0.7 * smoothstep(0.16, 0.5, ls);
  float newS = mix(hs.y, ht.y, 0.85 * take);
  vec3 d = hsv2rgb(vec3(ht.x, newS, hs.z));
  float Ld = luma(d);
  d *= ls / max(Ld, 1e-3);
  float lift = clamp((lt - ls) * 0.6, -0.3, 0.6);
  d = d + lift * (0.35 + 0.65 * d);
  return clamp(d, 0., 1.);
}
void main(){
  vec2 dv = vUv;
  if (uMirror > 0.5) dv.x = 1.0 - dv.x;
  vec2 suv = uCrop.xy + dv * uCrop.zw;   // source uv, y up (textures are flipY)
  // outside the source frame (landscape "contain"): stay transparent so the stage background shows
  if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec3 src = texture2D(tSrc, suv).rgb;
  float imgY = 1.0 - suv.y;              // 0 at top of image
  float ls0 = luma(src);
  float hm = uHasMask * softMaskL(blurMask(suv), ls0);

  // ---- style overlay ----
  vec3 base = src;
  float styleA = 0.0;
  vec3 styleC = src;
  if (uHasStyle > 0.5) {
    vec4 aux = texture2D(tAux, suv);
    vec3 plate = texture2D(tPlate, suv).rgb;
    vec2 sp = vec2(suv.x, imgY) * uSrcSize;          // source pixel, top-left origin
    vec3 q = uT2S * vec3(sp, 1.0);
    vec2 stPx = q.xy / q.z;
    vec2 td = sp - uTfFrame.xy;
    float tu = dot(td, uTfAx) / uTfFrame.z;
    float tv = dot(td, uTfAy) / uTfFrame.z;
    if (uPerSide > 0.5) {
      float t = smoothstep(-0.06, 0.06, tu);
      float k = mix(uSideK.x, uSideK.y, t);
      float us = tu * k;
      float vs = tv + uDv;
      stPx = uSfFrame.xy + (us * uSfAx + vs * uSfAy) * uSfFrame.z;
    }
    vec2 stUv = vec2(stPx.x / uStyleSize.x, 1.0 - stPx.y / uStyleSize.y);
    float inb = step(0.0, stUv.x) * step(stUv.x, 1.0) * step(0.0, stUv.y) * step(stUv.y, 1.0);
    vec4 st = texture2D(tStyle, clamp(stUv, 0.0, 1.0));
    styleA = st.a * inb * (1.0 - aux.g) * uStyleFade;
    styleC = clamp(st.rgb * uStyleGain, 0.0, 1.0);
    // d4: on the upper head, keep the visitor's own hair wherever the chosen style doesn't cover it,
    // so the fill plate (skin/background) never shows as a pale rim at the forehead.
    float hide = aux.r;
    if (uKeepTop.z > 0.5) {
      float upper = (1.0 - smoothstep(uKeepTop.y, uKeepTop.x, tv));   // 1 above y, 0 below x; centre only (not the sides)
      hide *= mix(1.0, smoothstep(0.0, 0.67, styleA), upper);
    }
    hide = mix(1.0, hide, uStyleFade);   // d4: as the style fades out on a strong turn, the visitor's own hair comes back
    base = mix(src, plate, hide);
  }
  vec3 comp = mix(base, styleC, styleA);

  // hair that can be dyed: own hair when no style; the style cutout when one is chosen
  float dyeMask = uHasStyle > 0.5 ? styleA : hm;

  float vy = clamp((imgY - uTop) / max(uBot - uTop, 1e-3), 0.0, 1.0); // 0 crown .. 1 tips
  vec3 target = uColA;
  if (uMix > 0.0) {
    float w = uMode < 0.5 ? uMix : smoothstep(uMix - 0.3, uMix + 0.3, vy);
    target = mix(uColA, uColB, w);
  }
  vec3 dyed = dye(comp, target);
  // gloss / serum: boost existing highlights inside the hair (no added grain)
  // only the already-lit mid strands get the sheen; thin light hairline strands are left alone
  float lc = luma(comp);
  float hi = smoothstep(0.10, 0.28, lc) * (1.0 - smoothstep(0.30, 0.48, lc));
  // dyed result only when a shade is chosen; gloss can also be applied to the natural hair
  vec3 look = mix(comp, dyed, step(0.001, uStrength));
  look = mix(look, look * 1.35 + vec3(0.03, 0.025, 0.02), uGloss * hi);
  float amt = max(step(0.001, uStrength), step(0.001, uGloss));
  vec3 outc = mix(comp, look, dyeMask * amt * (uStrength > 0.001 ? uStrength : 1.0));
  if (uSplit >= 0.0 && vUv.x < uSplit) outc = src;
  gl_FragColor = vec4(outc, 1.0);
}`;

export function createRealHairLayer() {
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = 256; maskCanvas.height = 256;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  let mtex = new THREE.CanvasTexture(maskCanvas);
  mtex.colorSpace = THREE.NoColorSpace; mtex.minFilter = THREE.LinearFilter; mtex.magFilter = THREE.LinearFilter;
  const uniforms = {
    tSrc: { value: null }, tMask: { value: mtex },
    uCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
    uColA: { value: new THREE.Color('#7a4426') }, uColB: { value: new THREE.Color('#7a4426') },
    uMix: { value: 0 }, uMode: { value: 0 },
    uStrength: { value: 0 }, uGloss: { value: 0 },
    uTop: { value: 0 }, uBot: { value: 1 },
    uTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
    uHasMask: { value: 0 }, uMirror: { value: 1 }, uSplit: { value: -1 },
    tStyle: { value: null }, tPlate: { value: null }, tAux: { value: null },
    uHasStyle: { value: 0 }, uStyleFade: { value: 1 },
    uT2S: { value: new THREE.Matrix3() },
    uSrcSize: { value: new THREE.Vector2(1, 1) }, uStyleSize: { value: new THREE.Vector2(1, 1) },
    uStyleGain: { value: new THREE.Vector3(1, 1, 1) },
    uTfFrame: { value: new THREE.Vector3(0, 0, 1) }, uTfAx: { value: new THREE.Vector2(1, 0) }, uTfAy: { value: new THREE.Vector2(0, 1) },
    uSfFrame: { value: new THREE.Vector3(0, 0, 1) }, uSfAx: { value: new THREE.Vector2(1, 0) }, uSfAy: { value: new THREE.Vector2(0, 1) },
    uSideK: { value: new THREE.Vector2(1, 1) }, uDv: { value: 0 }, uPerSide: { value: 1 },
    uKeepTop: { value: new THREE.Vector3(-0.30, -0.45, 1) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, transparent: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  let smooth = null, mw = 0, mh = 0;
  let extent = { top: 0, bot: 1 };
  return {
    mesh, uniforms,
    setSource(tex) { uniforms.tSrc.value = tex; },
    // confidence mask from MediaPipe (float 0..1, top-left origin). Temporally smoothed.
    updateMask(mpMask, snap = false) {
      const w = mpMask.width, h = mpMask.height;
      const d = mpMask.getAsFloat32Array();
      if (!smooth || mw !== w || mh !== h) {
        smooth = new Float32Array(d.length); smooth.set(d); mw = w; mh = h;
        maskCanvas.width = w; maskCanvas.height = h;
        // a CanvasTexture keeps its original GPU size; recreate it when the mask size changes
        mtex.dispose();
        mtex = new THREE.CanvasTexture(maskCanvas);
        mtex.colorSpace = THREE.NoColorSpace; mtex.minFilter = THREE.LinearFilter; mtex.magFilter = THREE.LinearFilter;
        uniforms.tMask.value = mtex;
        uniforms.uTexel.value.set(1 / w, 1 / h);
      }
      else {
        const k = snap ? 1 : 0.55;
        for (let i = 0; i < d.length; i++) smooth[i] += (d[i] - smooth[i]) * k;
      }
      const id = mctx.createImageData(w, h);
      let top = h, bot = 0;
      for (let y = 0; y < h; y++) {
        let rowHit = false;
        for (let x = 0; x < w; x++) {
          const i = y * w + x; const v = smooth[i];
          const b = Math.round(v * 255);
          id.data[i * 4] = b; id.data[i * 4 + 1] = b; id.data[i * 4 + 2] = b; id.data[i * 4 + 3] = 255;
          if (!rowHit && v > 0.5 && (x & 1) === 0) rowHit = true;
        }
        if (rowHit) { if (y < top) top = y; if (y > bot) bot = y; }
      }
      mctx.putImageData(id, 0, 0);
      mtex.needsUpdate = true;
      if (bot > top) { extent = { top: top / h, bot: bot / h }; uniforms.uTop.value = extent.top; uniforms.uBot.value = extent.bot; }
      uniforms.uHasMask.value = 1;
    },
    clearMask() { uniforms.uHasMask.value = 0; smooth = null; },
    getMask() { return smooth ? { data: smooth, w: mw, h: mh } : null; },
  };
}

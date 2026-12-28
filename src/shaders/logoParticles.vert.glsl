attribute vec3 aScatter;
attribute vec4 aPart;   // x: partId (0=leftSticks, 1=rightButterfly, 2=arc), y: revealParam (0..1), z: sparkleWeight, w: sizeScale
attribute vec3 aRandom; // per-particle random seeds

uniform float uTime;
uniform float uPixelRatio;
uniform float uBaseSize;
uniform float uAlphaMult;
uniform float uGlowBoost;
uniform float uShimmerSpeed;

// Logo 3-stage sequence uniforms
uniform float uSticksProgress;    // Stage 1: two leftmost sticks assemble from tiny noisy particles
uniform float uSticksScatter;     // Spread of starting small particles
uniform float uSticksSizeMult;    // Size multiplier for stick particles
uniform float uRightProgress;     // Stage 2: right butterfly part of logo.glb flies in from the side
uniform vec3 uButterflyFlyOffset; // Launch offset (side/right) from which the logo's butterfly wing flies in
uniform float uArcProgress;       // Stage 3: top arc reveals strictly left -> right
uniform float uArcFeather;        // Softness width of left-to-right arc wave
uniform float uLogoScale;

// Organic 3D Simplex / Curl Noise & Chaos controls
uniform float uNoiseScale;
uniform float uNoiseStrength;
uniform float uNoiseSpeed;
uniform float uIdleDrift;
uniform float uSparkleIntensity;

// Interactive 3D pointer
uniform vec3 uMouse3D;
uniform float uMouseActive;
uniform float uMouseRadius;
uniform float uMouseStrength;

// Shared color palette
uniform vec3 uColorPrimary;
uniform vec3 uColorSecondary;
uniform vec3 uColorAccent;
uniform vec3 uColorBody;

varying vec3 vColor;
varying float vAlpha;

const float PI = 3.14159265359;

// --- Ashima 3D Simplex Noise (organic fluid chaos on GPU) ---
vec4 permute(vec4 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}
vec4 taylorInvSqrt(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod(i, 289.0);
  vec4 p = permute(
    permute(
      permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0)
    )
    + i.x + vec4(0.0, i1.x, i2.x, 1.0)
  );

  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// Fast 3D noise-field vector (divergence-free-feel multi-axis simplex flow)
vec3 noiseFlow3D(vec3 p) {
  float nx = snoise(p);
  float ny = snoise(p + vec3(31.41, 17.32, 47.19));
  float nz = snoise(p + vec3(71.83, 53.17, 19.43));
  return vec3(nx, ny, nz);
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  float partId = aPart.x;
  float revealParam = aPart.y;
  float sparkleWeight = aPart.z;
  float sizeScale = aPart.w;

  vec3 targetPos = position * uLogoScale;
  vec3 pos = targetPos;
  float alpha = 0.0;
  float energy = 0.0;
  float sizeMod = 1.0;

  float nTime = uTime * uNoiseSpeed;
  vec3 noiseCoord = targetPos * uNoiseScale + vec3(nTime, -nTime * 0.7, nTime * 0.45);
  vec3 flow = noiseFlow3D(noiseCoord);
  vec3 fineFlow = noiseFlow3D(targetPos * (uNoiseScale * 2.1) - vec3(nTime * 1.3));

  if (partId < 0.5) {
    // --- STAGE 1: Two Leftmost Sticks gradually assembling out of chaotic tiny sparkles ---
    float stagger = 0.52;
    float localP = clamp((uSticksProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);
    float chaos = 1.0 - ease;
    float flight = sin(ease * PI);

    vec3 scatterVec = aScatter * uSticksScatter * uLogoScale;
    vec3 noiseChaos = (flow * 1.15 + fineFlow * 0.45) * uNoiseStrength * (chaos * 0.85 + flight * 0.55);

    pos = targetPos + scatterVec * chaos + noiseChaos;
    pos.xy += rot2(flight * 1.15 * (aRandom.x - 0.5)) * (aScatter.xy * 0.25 * flight);

    float appear = smoothstep(0.0, 0.22, localP);
    alpha = appear * mix(0.35, 0.90, ease);
    // Start as tiny twinkling dust motes and crystallize into lush glittering strokes
    sizeMod = uSticksSizeMult * mix(0.35, 1.0, ease);
    energy = flight;
  } else if (partId < 1.5) {
    // --- STAGE 2: Right Butterfly Part of logo.glb flying in from the side through 3D noise ---
    float stagger = 0.44;
    float localR = clamp((uRightProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localR * localR * localR * (localR * (localR * 6.0 - 15.0) + 10.0);
    float chaos = 1.0 - ease;
    float flight = sin(ease * PI);

    // Curved swoop in from the side (uButterflyFlyOffset) with graceful vertical arc
    vec3 flyOffset = uButterflyFlyOffset * chaos * uLogoScale;
    flyOffset.y += sin(ease * PI) * 0.65 * uLogoScale;
    flyOffset.z += sin(ease * PI) * 0.85 * uLogoScale;

    // Gentle living wing-flutter undulation while swooping in from the side
    float wingSpan = max(0.0, position.x + 0.3);
    float flutter = sin(uTime * 5.2 - wingSpan * 1.6) * 0.22 * wingSpan * flight;
    flyOffset.z += flutter;

    // Organic 3D simplex/curl noise trail streaming behind the flying butterfly wing
    vec3 noiseChaos = (flow * 1.25 + fineFlow * 0.5) * uNoiseStrength * (chaos * 0.75 + flight * 0.85);
    vec3 dispersed = aScatter * (chaos * 0.9 + flight * 0.35) * uLogoScale;

    pos = targetPos + flyOffset + dispersed + noiseChaos;

    // Subtle organic breathing wing-shimmer even after landing
    pos.z += sin(uTime * 1.4 - wingSpan * 1.1) * 0.045 * wingSpan * ease * uLogoScale;

    float appear = smoothstep(0.0, 0.16, localR);
    alpha = appear * mix(0.38, 0.92, ease);
    sizeMod = mix(0.45, 1.0, ease) + flight * 0.22;
    energy = flight * 1.1;
  } else {
    // --- STAGE 3: Top Arc revealing strictly Left -> Right through wispy 3D noise ---
    float feather = max(0.02, uArcFeather);
    float sweep = mix(-feather, 1.0 + feather, uArcProgress);
    // Strictly increasing edgeLo < edgeHi for valid GLSL smoothstep
    float arcReveal = 1.0 - smoothstep(sweep - feather, sweep + feather, revealParam);
    float ease = arcReveal * arcReveal * (3.0 - 2.0 * arcReveal);
    float chaos = 1.0 - ease;
    float leadGlow = sin(ease * PI);

    vec3 noiseChaos = (flow * 0.9 + fineFlow * 0.4) * uNoiseStrength * (chaos * 0.7 + leadGlow * 0.55);
    vec3 wispyDrift = aScatter * chaos * 0.65 * uLogoScale;

    pos = targetPos + wispyDrift + noiseChaos;

    alpha = ease * 0.92;
    sizeMod = mix(0.4, 1.05, ease) + leadGlow * 0.42;
    energy = leadGlow * 1.15;
  }

  // Soft living stardust float when settled (keeps logo airy, organic & edge-free)
  pos += flow * uIdleDrift * uLogoScale;

  // Interactive 3D Cursor Repulsion
  if (uMouseActive > 0.001 && uMouseStrength > 0.001 && alpha > 0.01) {
    vec3 toParticle = pos - uMouse3D;
    float distSq = dot(toParticle, toParticle);
    float radius = max(0.1, uMouseRadius);
    float radiusSq = radius * radius;
    if (distSq < radiusSq && distSq > 0.0001) {
      float dist = sqrt(distSq);
      float strength = (1.0 - dist / radius);
      strength = strength * strength * uMouseActive * uMouseStrength;
      vec3 dir = toParticle / dist;
      vec3 swirlTangent = normalize(vec3(-dir.y, dir.x, dir.z * 0.4));
      pos += (dir * 0.72 + swirlTangent * 0.48) * strength;
    }
  }

  // Soft glittering gold stardust coloring (NO hard wireframe edge highlight!)
  float gradFactor = clamp((position.x + 2.6) / 5.2 + flow.x * 0.12, 0.0, 1.0);
  vec3 baseCol = mix(uColorPrimary, uColorSecondary, gradFactor);

  // Twinkling diamond-dust sparkles organically scattered across the whole logo
  float sparkleFlash = pow(
    0.5 + 0.5 * sin(uTime * (uShimmerSpeed * (0.7 + aRandom.x * 0.9)) + aRandom.y * 42.0 + position.x * 2.5),
    3.0
  );
  float glint = clamp(sparkleWeight * (0.45 + 0.85 * sparkleFlash) * uSparkleIntensity, 0.0, 1.0);
  baseCol = mix(baseCol, uColorAccent, glint);

  // Subtle white-gold flash at the sweeping arc leading edge
  if (partId > 1.5) {
    baseCol = mix(baseCol, uColorAccent, energy * 0.42);
  }

  vColor = baseCol * (1.0 + energy * uGlowBoost + glint * 0.48);

  float twinkle = 0.68 + 0.32 * sin(uTime * (2.0 + aRandom.x * 2.8) + aRandom.z * 31.4);
  vAlpha = clamp(alpha * twinkle * (0.74 + glint * 0.38) * uAlphaMult, 0.0, 1.5);

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depth = max(1.2, -mvPosition.z);
  float pointSize = uBaseSize * sizeScale * sizeMod * (1.0 + energy * 0.32 + glint * 0.25) * uPixelRatio * (18.0 / depth);
  gl_PointSize = alpha < 0.004 ? 0.0 : clamp(pointSize, 1.1, 46.0);
}

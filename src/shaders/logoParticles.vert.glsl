attribute vec3 aScatter;
attribute vec3 aDisperse;
attribute vec4 aPart;   // x: partId (0=leftSticks, 1=rightButterfly, 2=arc), y: revealParam (0..1), z: sparkleWeight, w: sizeScale
attribute vec3 aRandom; // per-particle random seeds

uniform float uTime;
uniform float uPixelRatio;
uniform float uBaseSize;
uniform float uAlphaMult;
uniform float uGlowBoost;
uniform float uShimmerSpeed;

// Logo sequence & disperse uniforms
uniform float uSticksProgress;    // Stage 1a: two leftmost sticks poured as a grouped sand stream
uniform float uSticksScatter;     // Stream length / spread for left sticks
uniform float uSticksSizeMult;    // Size multiplier for stick particles
uniform float uRightProgress;     // Stage 2: right butterfly part of logo.glb glides in as a stream from the side
uniform vec3 uButterflyFlyOffset; // Launch offset from which the logo's butterfly stream flies in
uniform float uArcProgress;       // Stage 1b: top arc synced with left sticks
uniform float uArcFeather;        // Softness width
uniform float uArcFlyFromX;       // Optional horizontal offset for arc
uniform float uDisperse;          // 0.0 = assembled logo, 1.0 = dispersed swirling stardust cloud
uniform float uDustDim;           // Softly dims dispersed stardust behind the 3D ring (0..1)
uniform float uDustKeepRatio;     // Fraction of particles kept as ambient dust behind ring (0..1)
uniform float uLogoScale;

// Coherent 3D Simplex Noise, Flight Dust Drift & Subtle Settled Micro-Noise
uniform float uNoiseScale;
uniform float uNoiseStrength;
uniform float uNoiseSpeed;
uniform float uIdleDrift;
uniform float uSettleNoise;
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

// --- Ashima 3D Simplex Noise ---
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
  float settled = 0.0; // 0 = flying/forming, 1 = landed inside the logo

  float nTime = uTime * uNoiseSpeed;

  if (partId < 0.5) {
    // --- STAGE 1: Two Leftmost Sticks flowing in as a cohesive magic-sand ribbon ---
    float stagger = 0.54;
    float localP = clamp((uSticksProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);
    settled = ease;

    float inFlight = 1.0 - ease;
    float flightPeak = sin(ease * PI);

    vec3 streamOffset = aScatter * uSticksScatter * uLogoScale * inFlight;
    streamOffset.x += sin(inFlight * PI) * 0.42 * uLogoScale;
    streamOffset.z += sin(inFlight * PI) * 0.32 * uLogoScale;

    pos = targetPos + streamOffset;

    vec3 streamFlow = noiseFlow3D(pos * uNoiseScale + vec3(nTime, -nTime * 0.6, nTime * 0.35));
    vec3 grainNoise = noiseFlow3D(targetPos * (uNoiseScale * 2.4) + vec3(nTime * 0.8));

    pos += streamFlow * (uNoiseStrength * 0.55) * (inFlight * 0.65 + flightPeak * 0.45);
    pos += (streamFlow * 0.7 + grainNoise * 0.45) * (uIdleDrift * 4.2) * inFlight * uLogoScale;

    float appear = smoothstep(0.0, 0.22, localP);
    alpha = appear * mix(0.38, 0.92, ease);
    sizeMod = uSticksSizeMult * mix(0.38, 1.0, ease);
    energy = flightPeak;
  } else if (partId < 1.5) {
    // --- STAGE 2: Right Butterfly Part pouring in from the right side as a grouped stream ---
    float stagger = 0.46;
    float localR = clamp((uRightProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localR * localR * localR * (localR * (localR * 6.0 - 15.0) + 10.0);
    settled = ease;

    float inFlight = 1.0 - ease;
    float flightPeak = sin(ease * PI);

    vec3 flyOffset = uButterflyFlyOffset * inFlight * uLogoScale;
    flyOffset.y += sin(inFlight * PI) * 0.55 * uLogoScale;
    flyOffset.z += sin(inFlight * PI) * 0.55 * uLogoScale;

    vec3 ribbonShape = aScatter * inFlight * uLogoScale;

    float wingSpan = max(0.0, position.x + 0.3);
    flyOffset.z += sin(uTime * 2.1 - wingSpan * 1.3) * 0.14 * wingSpan * flightPeak;

    pos = targetPos + flyOffset + ribbonShape;

    vec3 streamFlow = noiseFlow3D(pos * uNoiseScale + vec3(nTime, -nTime * 0.6, nTime * 0.35));
    vec3 grainNoise = noiseFlow3D(targetPos * (uNoiseScale * 2.4) + vec3(nTime * 0.8));

    pos += streamFlow * (uNoiseStrength * 0.6) * (inFlight * 0.6 + flightPeak * 0.55);
    pos += (streamFlow * 0.7 + grainNoise * 0.45) * (uIdleDrift * 4.2) * inFlight * uLogoScale;

    float appear = smoothstep(0.0, 0.18, localR);
    alpha = appear * mix(0.42, 0.92, ease);
    sizeMod = mix(0.45, 1.0, ease) + flightPeak * 0.16;
    energy = flightPeak;
  } else {
    // --- STAGE 1b: Top Arc (part of the letter V) flowing simultaneously from the same upper-left side ---
    float stagger = 0.54;
    float localA = clamp((uArcProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localA * localA * localA * (localA * (localA * 6.0 - 15.0) + 10.0);
    settled = ease;

    float inFlight = 1.0 - ease;
    float flightPeak = sin(ease * PI);

    // Same cohesive upper-left diagonal ribbon trajectory as the two left sticks (+ optional X offset)
    vec3 streamOffset = aScatter * uSticksScatter * uLogoScale * inFlight;
    streamOffset.x += uArcFlyFromX * uLogoScale * inFlight + sin(inFlight * PI) * 0.42 * uLogoScale;
    streamOffset.z += sin(inFlight * PI) * 0.32 * uLogoScale;

    pos = targetPos + streamOffset;

    vec3 streamFlow = noiseFlow3D(pos * uNoiseScale + vec3(nTime, -nTime * 0.6, nTime * 0.35));
    vec3 grainNoise = noiseFlow3D(targetPos * (uNoiseScale * 2.4) + vec3(nTime * 0.8));

    pos += streamFlow * (uNoiseStrength * 0.55) * (inFlight * 0.65 + flightPeak * 0.45);
    pos += (streamFlow * 0.7 + grainNoise * 0.45) * (uIdleDrift * 4.2) * inFlight * uLogoScale;

    float appear = smoothstep(0.0, 0.22, localA);
    alpha = appear * mix(0.38, 0.92, ease);
    sizeMod = uSticksSizeMult * mix(0.38, 1.0, ease);
    energy = flightPeak;
  }

  // Whisper-subtle living shimmer noise once settled in place (fades out during disperse)
  if (uSettleNoise > 0.0001 && settled > 0.01 && uDisperse < 0.99) {
    vec3 calmFlow = noiseFlow3D(targetPos * (uNoiseScale * 1.25) + vec3(uTime * 0.22, -uTime * 0.16, uTime * 0.12));
    pos += calmFlow * uSettleNoise * settled * (1.0 - uDisperse) * uLogoScale;
  }

  // Optional Disperse: smoothly lifts logo sparkles into a swirling cosmic stardust cloud
  if (uDisperse > 0.001) {
    float dStagger = 0.42;
    float localD = clamp((uDisperse - aRandom.x * dStagger) / (1.0 - dStagger), 0.0, 1.0);
    float dEase = localD * localD * localD * (localD * (localD * 6.0 - 15.0) + 10.0);
    float dFlight = sin(dEase * PI);

    vec3 cloudPos = aDisperse;
    float cloudSpin = uTime * 0.09 * (0.6 + aRandom.y * 0.75);
    cloudPos.xz = rot2(cloudSpin) * cloudPos.xz;

    vec3 disperseFlow = noiseFlow3D(pos * (uNoiseScale * 0.7) + vec3(nTime * 1.2, -nTime * 0.8, nTime * 0.5));
    cloudPos += disperseFlow * 0.48;

    pos = mix(pos, cloudPos, dEase);
    pos.xz = rot2(dFlight * (1.05 + aRandom.y * 0.65)) * pos.xz;
    pos += disperseFlow * (0.55 + uIdleDrift * 3.0) * dFlight * uLogoScale;

    // Thin out excess background dust smoothly on mobile (keeps ambiance at ~1/4 GPU cost)
    float keepMask = 1.0 - smoothstep(uDustKeepRatio - 0.06, uDustKeepRatio + 0.02, aRandom.z);
    float dustVis = mix(1.0, keepMask, smoothstep(0.35, 0.9, uDisperse));
    alpha = mix(alpha, 0.44 * uDustDim * dustVis, dEase);
    sizeMod = mix(sizeMod, 0.85, dEase) + dFlight * 0.22;
    energy = max(energy, dFlight * 0.9);
  }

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

  // Soft glittering gold stardust coloring
  float gradFactor = clamp((position.x + 2.6) / 5.2, 0.0, 1.0);
  vec3 baseCol = mix(uColorPrimary, uColorSecondary, gradFactor);

  float calmShimmer = uShimmerSpeed * 0.35;
  float sparkleFlash = pow(
    0.5 + 0.5 * sin(uTime * (calmShimmer * (0.65 + aRandom.x * 0.75)) + aRandom.y * 42.0 + position.x * 2.0),
    3.0
  );
  float glint = clamp(sparkleWeight * (0.45 + 0.8 * sparkleFlash) * uSparkleIntensity, 0.0, 1.0);
  baseCol = mix(baseCol, uColorAccent, glint);

  if (partId > 1.5) {
    baseCol = mix(baseCol, uColorAccent, energy * 0.35);
  }

  vColor = baseCol * (1.0 + energy * uGlowBoost * 0.7 + glint * 0.42);

  float twinkle = 0.78 + 0.22 * sin(uTime * (0.8 + aRandom.x * 1.0) + aRandom.z * 31.4);
  vAlpha = clamp(alpha * twinkle * (0.76 + glint * 0.35) * uAlphaMult, 0.0, 1.5);

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depth = max(1.2, -mvPosition.z);
  float pointSize = uBaseSize * sizeScale * sizeMod * (1.0 + energy * 0.22 + glint * 0.22) * uPixelRatio * (18.0 / depth);
  gl_PointSize = alpha < 0.004 ? 0.0 : clamp(pointSize, 1.1, 46.0);
}

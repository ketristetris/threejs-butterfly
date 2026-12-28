attribute vec3 aScatter;
attribute vec4 aPart;   // x: partId (0=leftSticks, 1=rightPart, 2=arc), y: revealParam (0..1), z: edgeWeight, w: sizeScale
attribute vec3 aRandom; // per-particle random seeds

uniform float uTime;
uniform float uPixelRatio;
uniform float uBaseSize;
uniform float uAlphaMult;
uniform float uGlowBoost;
uniform float uShimmerSpeed;

// Logo 3-stage sequence uniforms
uniform float uSticksProgress;  // Stage 1: two leftmost sticks assemble from small particles
uniform float uSticksScatter;   // How wide the small particles start
uniform float uSticksSizeMult;  // Size multiplier for stick particles
uniform float uRightProgress;   // Stage 2: right butterfly-wing part of logo.glb reveals
uniform float uArcProgress;     // Stage 3: top arc reveals strictly left -> right
uniform float uArcFeather;      // Softness width of the left-to-right arc wave
uniform float uLogoScale;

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

vec3 swirlTurbulence(vec3 p, float t) {
  float a = sin(p.y * 0.9 + t * 0.95) * cos(p.z * 0.8 - t * 0.7);
  float b = sin(p.z * 0.9 + t * 0.85) * cos(p.x * 0.8 + t * 0.65);
  float c = sin(p.x * 0.9 - t * 0.75) * cos(p.y * 0.8 + t * 0.9);
  return vec3(a, b, c);
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  float partId = aPart.x;
  float revealParam = aPart.y;
  float edgeWeight = aPart.z;
  float sizeScale = aPart.w;

  vec3 targetPos = position * uLogoScale;
  vec3 pos = targetPos;
  float alpha = 0.0;
  float energy = 0.0;
  float sizeMod = 1.0;

  if (partId < 0.5) {
    // --- STAGE 1: Two Leftmost Sticks gradually forming from small particles ---
    float stagger = 0.46;
    float localP = clamp((uSticksProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);

    vec3 startOffset = aScatter * uSticksScatter * uLogoScale;
    // Gentle drift of floating tiny particles before they converge
    startOffset.xy = rot2(sin(uTime * 0.45 + aRandom.x * 6.2831) * 0.22) * startOffset.xy;
    startOffset += swirlTurbulence(targetPos * 0.75 + aRandom * 4.0, uTime * 0.8) * 0.35;

    float flight = sin(ease * PI);
    pos = targetPos + startOffset * (1.0 - ease);
    pos.xy += rot2(flight * 0.9) * (aScatter.xy * 0.22 * flight);

    // Gradually fade in tiny particles first, then brighten cleanly as they lock into the two sticks
    float appear = smoothstep(0.0, 0.24, localP);
    alpha = appear * mix(0.45, 0.92, ease);
    // Start visibly small and crystallize to full crisp scale
    sizeMod = uSticksSizeMult * mix(0.42, 1.0, ease);
    energy = flight;
  } else if (partId < 1.5) {
    // --- STAGE 2: Right Butterfly-Wing Part of logo.glb ---
    float stagger = 0.42;
    float localR = clamp((uRightProgress - revealParam * stagger) / (1.0 - stagger), 0.0, 1.0);
    float ease = localR * localR * localR * (localR * (localR * 6.0 - 15.0) + 10.0);

    float flight = sin(ease * PI);
    vec3 offset = aScatter * (1.0 - ease) * 0.85 * uLogoScale;
    offset += swirlTurbulence(targetPos * 0.8 + aRandom * 3.0, uTime * 1.1) * flight * 0.38;
    pos = targetPos + offset;

    alpha = smoothstep(0.0, 0.22, localR) * mix(0.4, 0.92, ease);
    sizeMod = mix(0.55, 1.0, ease);
    energy = flight;
  } else {
    // --- STAGE 3: Top Arc revealing strictly Left -> Right ---
    float feather = max(0.02, uArcFeather);
    float sweep = mix(-feather, 1.0 + feather, uArcProgress);
    // Strictly increasing edgeLo < edgeHi for valid GLSL smoothstep
    float arcReveal = 1.0 - smoothstep(sweep - feather, sweep + feather, revealParam);
    float ease = arcReveal * arcReveal * (3.0 - 2.0 * arcReveal);

    float leadGlow = sin(ease * PI);
    vec3 microSettle = aScatter * (1.0 - ease) * 0.42 * uLogoScale;
    pos = targetPos + microSettle;

    alpha = ease * 0.95;
    sizeMod = mix(0.5, 1.15, ease) + leadGlow * 0.45;
    energy = leadGlow * 1.15;
  }

  // Subtle living breathing micro-shimmer on settled logo
  pos.z += sin(uTime * 1.1 + targetPos.x * 1.2 + aRandom.y * 6.2831) * 0.018 * uLogoScale;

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

  // Color & gleaming golden/metallic sheen matching the main scene palette
  float gradFactor = clamp((position.x + 2.6) / 5.2, 0.0, 1.0);
  vec3 baseCol = mix(uColorPrimary, uColorSecondary, gradFactor);
  float shimmer = 0.5 + 0.5 * sin(uTime * uShimmerSpeed + position.x * 2.2 - position.y * 1.6 + aRandom.z * 6.2831);
  baseCol = mix(baseCol, uColorAccent, edgeWeight * (0.62 + 0.38 * shimmer));
  if (partId > 1.5) {
    // Extra bright champagne highlight on the sweeping arc
    baseCol = mix(baseCol, uColorAccent, 0.25 + energy * 0.45);
  }

  vColor = baseCol * (1.0 + energy * uGlowBoost + edgeWeight * 0.28);

  float twinkle = 0.78 + 0.22 * sin(uTime * (2.0 + aRandom.x * 2.6) + aRandom.y * 31.4);
  vAlpha = clamp(alpha * twinkle * (0.82 + edgeWeight * 0.3) * uAlphaMult, 0.0, 1.5);

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depth = max(1.2, -mvPosition.z);
  float pointSize = uBaseSize * sizeScale * sizeMod * (1.0 + energy * 0.35) * uPixelRatio * (18.0 / depth);
  // Zero size if completely hidden so GPU skips fragment rasterization
  gl_PointSize = alpha < 0.004 ? 0.0 : clamp(pointSize, 1.1, 46.0);
}

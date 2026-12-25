attribute vec3 aScatter;
attribute vec3 aSphere;
attribute vec3 aColorMix; // x: gradient, y: accent glow, z: role (0=body, 0.5=dust, 1=wing)
attribute vec4 aMeta;     // x: wingSide (-1/0/+1), y: wingDistNorm, z: staggerDelay, w: size

uniform float uTime;
uniform float uAssemble;    // 0.0 = dispersed nebula, 1.0 = assembled shape
uniform float uSphereMorph; // 0.0 = butterfly, 1.0 = chrysalis sphere
uniform float uPixelRatio;
uniform float uBaseSize;
uniform float uFlapSpeed;
uniform float uFlapAmp;
uniform vec3 uMouse3D;
uniform float uMouseActive;

uniform vec3 uColorPrimary;
uniform vec3 uColorSecondary;
uniform vec3 uColorAccent;
uniform vec3 uColorBody;

varying vec3 vColor;
varying float vAlpha;

const float PI = 3.14159265359;

// Fast analytical 3D trigonometric curl-like turbulence (zero texture fetches)
vec3 swirlTurbulence(vec3 p, float t) {
  float a = sin(p.y * 0.85 + t * 0.9) * cos(p.z * 0.75 - t * 0.7);
  float b = sin(p.z * 0.85 + t * 0.8) * cos(p.x * 0.75 + t * 0.6);
  float c = sin(p.x * 0.85 - t * 0.7) * cos(p.y * 0.75 + t * 0.85);
  return vec3(a, b, c);
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  float wingSide = aMeta.x;
  float wingDist = aMeta.y;
  float delay = aMeta.z;
  float sizeScale = aMeta.w;
  float role = aColorMix.z;

  // Staggered per-particle assembly progress (body & inner wing lead, wingtips trail in)
  float staggerSpan = 0.38;
  float localP = clamp((uAssemble - delay * staggerSpan) / (1.0 - staggerSpan), 0.0, 1.0);
  // Quintic smoothstep for silky deceleration into final silhouette
  float ease = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);

  // Staggered morph between butterfly and chrysalis sphere
  float localS = clamp((uSphereMorph - delay * 0.25) / 0.75, 0.0, 1.0);
  float sphereEase = localS * localS * (3.0 - 2.0 * localS);

  // --- 1. Target Butterfly Position with Organic Living Wing Flap ---
  vec3 butterflyPos = position;
  float flapWeight = ease * (1.0 - sphereEase);

  if (abs(wingSide) > 0.5) {
    float hingeX = wingSide * 0.08;
    float localX = butterflyPos.x - hingeX;

    // Natural wingbeat: flexible wingtip lag + subtle hindwing phase delay
    float hindLag = step(butterflyPos.y, -0.05) * 0.26;
    float phase = uTime * uFlapSpeed - wingDist * 0.44 - hindLag;
    float beat = sin(phase) * 0.76 + sin(phase * 2.0 - 0.55) * 0.11 + 0.16;
    float angle = beat * uFlapAmp * flapWeight * wingSide;

    float c = cos(angle);
    float s = sin(angle);
    butterflyPos.x = hingeX + (localX * c - butterflyPos.z * s);
    butterflyPos.z = localX * s + butterflyPos.z * c;
  }

  // Gentle vertical hover bobbing synchronized with wingbeat (skip ambient dust)
  float isDust = 1.0 - abs(role - 0.5) * 2.0; // 1.0 for dust, 0.0 for body/wings
  float hoverY = -cos(uTime * uFlapSpeed) * 0.13 * flapWeight * (1.0 - isDust);
  butterflyPos.y += hoverY;

  // Ambient stardust gently orbits around the butterfly even when assembled
  if (isDust > 0.5) {
    float orbitAng = uTime * (0.09 + delay * 0.08) + delay * 6.2831;
    butterflyPos.xz = rot2(orbitAng * 0.35) * butterflyPos.xz;
    butterflyPos.y += sin(uTime * 0.65 + delay * 12.0) * 0.28;
  }

  // --- 2. Secondary Target: Gently Rotating Luminous Chrysalis Sphere ---
  vec3 spherePos = aSphere;
  spherePos.xz = rot2(uTime * 0.22) * spherePos.xz;
  spherePos.xy = rot2(sin(uTime * 0.18) * 0.12) * spherePos.xy;
  // Subtle breathing pulse on the sphere
  spherePos *= 1.0 + sin(uTime * 1.4 + spherePos.y * 1.6) * 0.035;

  // Blend active target shape (butterfly <-> sphere)
  vec3 targetPos = mix(butterflyPos, spherePos, sphereEase);

  // Add subtle swirl arc while morphing between butterfly and sphere
  float shapeTransit = sin(sphereEase * PI);
  targetPos += swirlTurbulence(targetPos * 0.8 + delay * 3.0, uTime) * shapeTransit * 0.75;

  // --- 3. Dispersed Cosmic Nebula Cloud (slowly drifting) ---
  vec3 cloudPos = aScatter;
  float cloudSpin = uTime * 0.11 * (0.6 + delay * 0.8);
  cloudPos.xz = rot2(cloudSpin) * cloudPos.xz;
  cloudPos += swirlTurbulence(cloudPos * 0.35, uTime * 0.55) * 0.45;

  // --- 4. Curved Swirling Flight Path from Nebula -> Target Shape ---
  vec3 pos = mix(cloudPos, targetPos, ease);

  // Peak energy mid-flight (0 at start & end, 1 in the middle)
  float flight = sin(ease * PI);
  float vortexTwist = flight * (1.45 + delay * 0.9) * (1.0 - isDust * 0.6);
  pos.xz = rot2(vortexTwist) * pos.xz;
  pos += swirlTurbulence(pos * 0.55 + vec3(delay * 5.0), uTime * 1.1) * flight * 1.15;

  // --- 5. Interactive 3D Cursor Repulsion & Tangential Swirl ---
  if (uMouseActive > 0.001) {
    vec3 toParticle = pos - uMouse3D;
    float distSq = dot(toParticle, toParticle);
    float radius = 1.55;
    float radiusSq = radius * radius;
    if (distSq < radiusSq && distSq > 0.0001) {
      float dist = sqrt(distSq);
      float strength = (1.0 - dist / radius);
      strength = strength * strength * uMouseActive;
      vec3 dir = toParticle / dist;
      vec3 swirlTangent = normalize(vec3(-dir.y, dir.x, dir.z * 0.4));
      pos += (dir * 0.72 + swirlTangent * 0.48) * strength;
    }
  }

  // --- 6. Iridescent Palette & Dynamic Luminance ---
  vec3 wingColor = mix(uColorPrimary, uColorSecondary, aColorMix.x);
  // Subtle iridescent angle shimmer along the wings
  float shimmer = 0.5 + 0.5 * sin(uTime * 1.8 + wingDist * 5.0 - butterflyPos.y * 2.5 + delay * 6.0);
  wingColor = mix(wingColor, uColorAccent, aColorMix.y * (0.62 + 0.38 * shimmer));

  // Choose base color by anatomical role
  vec3 baseColor = mix(uColorBody, wingColor, smoothstep(0.1, 0.9, role));
  if (isDust > 0.5) {
    baseColor = mix(uColorPrimary, uColorAccent, aColorMix.x);
  }

  // Brighter energy flash as particles stream in mid-flight
  vColor = baseColor * (1.0 + flight * 0.42 + aColorMix.y * 0.25);

  // Alpha balancing: slightly softer in dispersed nebula, razor-crisp once assembled
  float twinkle = 0.72 + 0.28 * sin(uTime * (2.2 + delay * 2.5) + delay * 31.4);
  float baseAlpha = mix(0.42, 0.88, ease);
  if (isDust > 0.5) {
    baseAlpha = mix(0.32, 0.42, ease) * twinkle;
  } else {
    baseAlpha *= (0.82 + 0.18 * twinkle) * (0.78 + aColorMix.y * 0.35);
  }
  vAlpha = baseAlpha;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Perspective-attenuated point size with subtle flight stretch glow
  float depth = max(1.2, -mvPosition.z);
  float pointSize = uBaseSize * sizeScale * (1.0 + flight * 0.35) * uPixelRatio * (18.0 / depth);
  gl_PointSize = clamp(pointSize, 1.2, 42.0);
}

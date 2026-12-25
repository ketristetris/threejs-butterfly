attribute vec3 aScatter;
attribute vec3 aRing;
attribute vec4 aColorMix; // x: gradient, y: butterflyAccent, z: role (0=body,0.5=dust,1=wing), w: ringAccent
attribute vec4 aMeta;     // x: wingSide (-1/0/+1), y: wingDistNorm, z: staggerDelay, w: size

uniform float uTime;
uniform float uAssemble;      // 0.0 = dispersed nebula, 1.0 = assembled shape
uniform float uRingMorph;     // 0.0 = butterfly, 1.0 = sculpted 3D ring
uniform float uPixelRatio;
uniform float uBaseSize;
uniform float uAlphaMult;
uniform float uGlowBoost;

// Butterfly dynamics
uniform float uFlapSpeed;
uniform float uFlapAmp;
uniform float uHoverAmp;
uniform float uTipLag;

// Ring dynamics
uniform float uRingSpinSpeed;
uniform float uRingTiltX;
uniform float uRingTiltZ;
uniform float uRingScale;
uniform float uRingWobble;

// Morph flight energy
uniform float uSwirlStrength;
uniform float uTurbulence;
uniform float uShimmerSpeed;

// Interactive 3D pointer
uniform vec3 uMouse3D;
uniform float uMouseActive;
uniform float uMouseRadius;
uniform float uMouseStrength;

// Palette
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

  // Staggered assembly from nebula cloud into butterfly
  float staggerSpan = 0.38;
  float localP = clamp((uAssemble - delay * staggerSpan) / (1.0 - staggerSpan), 0.0, 1.0);
  float ease = localP * localP * localP * (localP * (localP * 6.0 - 15.0) + 10.0);

  // Staggered transformation from butterfly into sculpted 3D ring
  float ringDelay = (1.0 - delay) * 0.34;
  float localR = clamp((uRingMorph - ringDelay) / (1.0 - 0.34), 0.0, 1.0);
  float ringEase = localR * localR * localR * (localR * (localR * 6.0 - 15.0) + 10.0);

  float isDust = 1.0 - abs(role - 0.5) * 2.0;

  // --- 1. Target Butterfly Position with Organic Living Wing Flap ---
  vec3 butterflyPos = position;
  float flapWeight = ease * (1.0 - ringEase);

  if (abs(wingSide) > 0.5) {
    float hingeX = wingSide * 0.08;
    float localX = butterflyPos.x - hingeX;

    float hindLag = step(butterflyPos.y, -0.05) * 0.26;
    float phase = uTime * uFlapSpeed - wingDist * uTipLag - hindLag;
    float beat = sin(phase) * 0.76 + sin(phase * 2.0 - 0.55) * 0.11 + 0.16;
    float angle = beat * uFlapAmp * flapWeight * wingSide;

    float c = cos(angle);
    float s = sin(angle);
    butterflyPos.x = hingeX + (localX * c - butterflyPos.z * s);
    butterflyPos.z = localX * s + butterflyPos.z * c;
  }

  float hoverY = -cos(uTime * uFlapSpeed) * uHoverAmp * flapWeight * (1.0 - isDust);
  butterflyPos.y += hoverY;

  if (isDust > 0.5) {
    float orbitAng = uTime * (0.09 + delay * 0.08) + delay * 6.2831;
    butterflyPos.xz = rot2(orbitAng * 0.35) * butterflyPos.xz;
    butterflyPos.y += sin(uTime * 0.65 + delay * 12.0) * 0.28;
  }

  // --- 2. Target Sculpted 3D Ring ---
  vec3 ringPos = aRing * (isDust > 0.5 ? 1.0 : uRingScale);
  float ringSpin = uTime * (isDust > 0.5 ? uRingSpinSpeed * 0.36 : uRingSpinSpeed);
  ringPos.xz = rot2(ringSpin) * ringPos.xz;

  float tiltX = uRingTiltX + sin(uTime * 0.45) * uRingWobble;
  float tiltZ = uRingTiltZ + cos(uTime * 0.38) * (uRingWobble * 0.72);
  ringPos.yz = rot2(tiltX) * ringPos.yz;
  ringPos.xy = rot2(tiltZ) * ringPos.xy;
  ringPos.y += sin(uTime * 0.9) * (uHoverAmp * 0.7) * (1.0 - isDust);

  // Blend butterfly -> ring along a graceful orbital vortex stream
  vec3 targetPos = mix(butterflyPos, ringPos, ringEase);
  float ringTransit = sin(ringEase * PI);
  if (ringTransit > 0.001) {
    float morphSwirl = ringTransit * (uSwirlStrength * 1.07 + delay * 0.75) * (1.0 - isDust * 0.6);
    targetPos.xz = rot2(morphSwirl) * targetPos.xz;
    targetPos += swirlTurbulence(targetPos * 0.72 + vec3(delay * 3.5), uTime * 1.15) * ringTransit * (uTurbulence * 0.6);
  }

  // --- 3. Dispersed Cosmic Nebula Cloud ---
  vec3 cloudPos = aScatter;
  float cloudSpin = uTime * 0.11 * (0.6 + delay * 0.8);
  cloudPos.xz = rot2(cloudSpin) * cloudPos.xz;
  cloudPos += swirlTurbulence(cloudPos * 0.35, uTime * 0.55) * (0.39 * uTurbulence);

  // --- 4. Curved Swirling Flight Path from Nebula -> Active Target ---
  vec3 pos = mix(cloudPos, targetPos, ease);

  float flight = sin(ease * PI);
  float vortexTwist = flight * (uSwirlStrength + delay * 0.9) * (1.0 - isDust * 0.6);
  pos.xz = rot2(vortexTwist) * pos.xz;
  pos += swirlTurbulence(pos * 0.55 + vec3(delay * 5.0), uTime * 1.1) * flight * uTurbulence;

  // --- 5. Interactive 3D Cursor Repulsion & Tangential Swirl ---
  if (uMouseActive > 0.001 && uMouseStrength > 0.001) {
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

  // --- 6. Iridescent Palette & Dynamic Specular Sheen ---
  float activeAccent = mix(aColorMix.y, aColorMix.w, ringEase);
  float ringAngle = atan(aRing.z, aRing.x);
  float gradFactor = mix(aColorMix.x, 0.5 + 0.5 * sin(ringAngle * 2.0 + uTime * 0.9), ringEase);

  vec3 mainColor = mix(uColorPrimary, uColorSecondary, gradFactor);

  float butterflyShimmer = 0.5 + 0.5 * sin(uTime * uShimmerSpeed + wingDist * 5.0 - butterflyPos.y * 2.5 + delay * 6.0);
  float ringGlint = pow(0.5 + 0.5 * sin(ringAngle * 3.0 + uTime * (uShimmerSpeed * 1.33)), 2.5);
  float shimmer = mix(butterflyShimmer, ringGlint, ringEase);

  mainColor = mix(mainColor, uColorAccent, activeAccent * (0.62 + 0.38 * shimmer));

  float bodyMix = smoothstep(0.1, 0.9, role);
  vec3 baseColor = mix(mix(uColorBody, mainColor, ringEase), mainColor, bodyMix);
  if (isDust > 0.5) {
    baseColor = mix(uColorPrimary, uColorAccent, aColorMix.x);
  }

  float energyBoost = max(flight, ringTransit);
  vColor = baseColor * (1.0 + energyBoost * uGlowBoost + activeAccent * 0.28);

  float twinkle = 0.72 + 0.28 * sin(uTime * (2.2 + delay * 2.5) + delay * 31.4);
  float baseAlpha = mix(0.42, 0.88, ease);
  if (isDust > 0.5) {
    baseAlpha = mix(0.32, 0.40, ease) * twinkle;
  } else {
    baseAlpha *= (0.82 + 0.18 * twinkle) * (0.78 + activeAccent * 0.35);
  }
  vAlpha = clamp(baseAlpha * uAlphaMult, 0.0, 1.5);

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float depth = max(1.2, -mvPosition.z);
  float pointSize = uBaseSize * sizeScale * (1.0 + energyBoost * 0.35) * uPixelRatio * (18.0 / depth);
  gl_PointSize = clamp(pointSize, 1.2, 48.0);
}

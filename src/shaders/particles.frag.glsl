precision mediump float;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 centered = gl_PointCoord - vec2(0.5);
  float distSq = dot(centered, centered);

  // Early discard outside unit circle saves fragment fillrate
  if (distSq > 0.25) discard;

  float dist = sqrt(distSq) * 2.0; // 0 at center -> 1 at edge

  // Crisp luminous hot core + silky exponential atmospheric halo
  float core = smoothstep(0.45, 0.0, dist);
  float halo = pow(1.0 - dist, 2.35);
  float intensity = halo * 0.75 + core * 0.55;

  // Slight white-hot tint right at the center of each glowing particle
  vec3 finalColor = vColor + vec3(0.35) * core * core;

  gl_FragColor = vec4(finalColor, intensity * vAlpha);
}

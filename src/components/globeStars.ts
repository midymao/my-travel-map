import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';

export function createGlobeStars() {
  // A repeatable sky keeps the same constellations on every visit.
  let seed = 87231;
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }

  const positions: number[] = [];
  const properties: number[] = [];
  const turn = Math.PI * 2;
  function addPoint(angle: number, y: number, brightness: number, size = 0) {
    const radius = Math.sqrt(1 - y * y);
    positions.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
    properties.push(brightness, random(), size);
  }
  for (let i = 0; i < 11000; i++) {
    addPoint(random() * turn, random() * 2 - 1, Math.pow(random(), 5) * 0.88);
  }
  // Space the brightest stars apart across the sky.
  for (let i = 0; i < 128; i++) {
    addPoint(i * 2.39996323, (i + 0.5) / 64 - 1, 1.1 + random() * 0.65);
  }
  // Use the same curved dust lane for diffuse clouds and pinpoints.
  for (let i = 0; i < 30000; i++) {
    const angle = random() * turn;
    const lane = 0.028 * Math.sin(5 * angle) + 0.011 * Math.sin(19 * angle);
    const density = 0.65 + 0.2 * Math.cos(9 * angle) + 0.15 * Math.sin(27 * angle);
    const offset = (random() + random() + random() - 1.5) * (0.10 + 0.12 * density);
    if (Math.abs(offset) < 0.017 && random() < 0.88) continue;
    const y = lane + offset;
    if (i < 3500) {
      addPoint(angle, y, 0.048 * density, 0.028 + random() * 0.118);
    } else {
      addPoint(angle, y, Math.pow(random(), 3) * 0.55 * density);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('star', new Float32BufferAttribute(properties, 3));
  geometry.rotateZ(0.71);
  geometry.rotateY(0.42);

  const material = new ShaderMaterial({
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    uniforms: { pixelRatio: { value: 1 }, viewportHeight: { value: 1 } },
    vertexShader: `
      attribute vec3 star;
      uniform float pixelRatio;
      uniform float viewportHeight;
      varying vec3 appearance;
      varying float edge;
      void main() {
        // Directions rotate with the camera, but never follow its translation.
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
        float size = star.x > 1.0 ? 17.0 * star.x : 2.2 + 3.8 * star.x;
        gl_PointSize = star.z > 0.0 ? star.z * viewportHeight : max(2.0, size * pixelRatio);
        appearance = star;
        edge = 1.0 - smoothstep(0.68, 1.0, abs(clip.y / max(clip.w, 0.001)));
      }
    `,
    fragmentShader: `
      varying vec3 appearance;
      varying float edge;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(p, p);
        float light = appearance.x;
        if (appearance.z > 0.0) {
          vec3 dust = mix(vec3(0.42, 0.59, 0.95), vec3(0.96, 0.78, 0.69), appearance.y);
          gl_FragColor = vec4(dust, light * exp(-5.0 * r2) * edge);
          return;
        }
        if (light > 1.0) {
          vec3 color = mix(vec3(0.56, 0.76, 1.0), vec3(1.0, 0.85, 0.65), appearance.y);
          float glow = 0.16 * exp(-5.0 * r2) + 0.42 * exp(-42.0 * r2);
          float core = 1.25 * exp(-155.0 * r2);
          gl_FragColor = vec4(mix(color, vec3(1.0), min(core, 1.0)), (glow + core) * edge);
          return;
        }
        float core = exp(-r2 * (4.5 + 6.0 * light));
        float halo = light * light * 0.14 * exp(-3.0 * r2);
        vec3 tint = mix(vec3(0.68, 0.81, 1.0), vec3(1.0, 0.91, 0.79), appearance.y);
        gl_FragColor = vec4(tint, (core * (0.25 + 0.65 * light) + halo) * edge);
      }
    `,
  });
  const stars = new Points(geometry, material);
  stars.frustumCulled = false;
  stars.renderOrder = -200;
  stars.raycast = () => {};
  stars.onBeforeRender = renderer => {
    material.uniforms.pixelRatio.value = renderer.getPixelRatio();
    material.uniforms.viewportHeight.value = renderer.domElement.height;
  };
  return stars;
}

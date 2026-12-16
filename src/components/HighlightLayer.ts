import { Color, Float32BufferAttribute, Group, InstancedBufferAttribute, Mesh, MeshBasicMaterial, ShaderMaterial, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import ConicPolygonGeometry from 'three-conic-polygon-geometry';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { highlightCountryCode, uniqueBoundarySegments } from './globeHighlights';
import type { HighlightFeature } from './globeHighlights';

type CountryMap = Map<number, { code: string }>;

// One pair of weights per country, shared by fills and both sides of a border.
// Index zero denotes an unowned edge or an inactive region.
const regionShader = `
  uniform vec2 regionState[REGION_COUNT];
  uniform float liftScale;
  varying float emphasis;
`;
const fillVertex = `${regionShader}
  attribute float highlightRegion;
  void main() {
    vec2 state = regionState[int(highlightRegion)];
    emphasis = max(state.x, state.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position * (1.0 + state.x * liftScale), 1.0);
  }
`;
const fillFragment = `
  uniform vec3 tint;
  uniform vec3 activeTint;
  uniform float detail;
  varying float emphasis;
  void main() {
    float alpha = mix(0.62, 0.36, detail) + 0.10 * emphasis;
    gl_FragColor = vec4(mix(tint, activeTint, emphasis), alpha);
    #include <colorspace_fragment>
  }
`;

function surfacePoint(p: number[]) {
  const lat = p[1] * Math.PI / 180, lng = p[0] * Math.PI / 180;
  return new Vector3(Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng));
}

export class HighlightLayer extends Group {
  readonly geometry = new LineSegmentsGeometry();
  readonly materials: LineMaterial[] = [];
  readonly uniqueSegmentCount: number;
  private readonly state: Float32Array;
  private readonly reduceMotion: boolean;
  private hovered = 0;
  private selected = 0;
  private transitionFrame = 0;
  private readonly pickers = new Map<HighlightFeature, Mesh>();
  private readonly pickMaterial = new MeshBasicMaterial({ visible: false });
  private readonly regionIds = new Map<string, number>();
  private fill?: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly detail = { value: 0 };
  constructor(features: HighlightFeature[], countries: CountryMap, reduceMotion = false) {
    super();
    this.reduceMotion = reduceMotion;
    for (const feature of features) {
      const code = highlightCountryCode(feature, countries);
      if (code && !this.regionIds.has(code)) this.regionIds.set(code, this.regionIds.size + 1);
    }
    this.state = new Float32Array((this.regionIds.size + 1) * 2);
    // Three sorts transparent groups before individual meshes. All imagery
    // layers use group order zero, including newly restored cached tiles.
    this.renderOrder = 1;
    this.buildFills(features, countries);
    const segments = uniqueBoundarySegments(features, countries);
    this.uniqueSegmentCount = segments.length;
    const positions: number[] = [];
    const edgeRegions: number[] = [];
    // Subdivide long arcs so screen-space strokes follow the sphere rather than
    // taking a chord through it. Geometry is built once, never during camera moves.
    for (const segment of segments) {
      const [left, right] = Array.from(segment.owners, code => this.regionIds.get(code) ?? 0);
      const a = surfacePoint(segment.start), b = surfacePoint(segment.end);
      const angle = a.angleTo(b);
      const steps = Math.max(1, Math.ceil(angle / (0.5 * Math.PI / 180)));
      let previous = a.clone().multiplyScalar(100.46);
      for (let i = 1; i <= steps; i++) {
        const next = a.clone().lerp(b, i / steps).normalize().multiplyScalar(100.46);
        positions.push(previous.x, previous.y, previous.z, next.x, next.y, next.z);
        edgeRegions.push(left ?? 0, right ?? 0);
        previous = next;
      }
    }
    this.geometry.setPositions(positions);
    this.geometry.setAttribute('edgeRegions', new InstancedBufferAttribute(new Float32Array(edgeRegions), 2));

    // A dark casing stays legible on sand and snow. The fine, cool core
    // separates the same edge from forest and sea.
    const passes = [
      { width: 2.45, opacity: 0.58, color: '#183640', active: '#254e5d' },
      { width: 1.05, opacity: 0.80, color: '#98cbd6', active: '#d8f1f4' },
    ];
    passes.forEach((pass, index) => {
      const material = new LineMaterial({
        color: pass.color, linewidth: pass.width, opacity: pass.opacity,
        transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
      });
      material.defines.REGION_COUNT = this.regionIds.size + 1;
      material.uniforms.regionState = { value: this.state };
      material.uniforms.liftScale = { value: reduceMotion ? 0 : 0.002 };
      material.uniforms.activeTint = { value: new Color(pass.active) };
      material.vertexShader = `${regionShader}\nattribute vec2 edgeRegions;\n${material.vertexShader}`
        .replace('void main() {', `void main() {
          vec2 state = max(regionState[int(edgeRegions.x)], regionState[int(edgeRegions.y)]);
          emphasis = max(state.x, state.y);
          float radiusScale = 1.0 + state.x * liftScale;`)
        .replace('vec4( instanceStart, 1.0 )', 'vec4( instanceStart * radiusScale, 1.0 )')
        .replace('vec4( instanceEnd, 1.0 )', 'vec4( instanceEnd * radiusScale, 1.0 )')
        .replace('offset *= linewidth;', 'offset *= linewidth * (1.0 + 0.18 * emphasis);');
      material.fragmentShader = `uniform vec3 activeTint; varying float emphasis;\n${material.fragmentShader}`
        .replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );', `
          alpha *= 1.0 - smoothstep(0.66, 1.0, abs(vUv.x));
          gl_FragColor = vec4(mix(diffuseColor.rgb, activeTint, emphasis), alpha);`);
      const line = new LineSegments2(this.geometry, material);
      line.renderOrder = 20 + index;
      line.frustumCulled = false;
      line.raycast = () => {}; // Never intercept country or province picking.
      this.materials.push(material);
      this.add(line);
    });
  }

  private buildFills(features: HighlightFeature[], countries: CountryMap) {
    const featureGeometries: BufferGeometry[] = [];
    for (const feature of features) {
      const shape = feature.geometry;
      if (!shape?.coordinates) continue;
      const coordinates = shape.coordinates;
      const polygons = shape.type === 'Polygon'
        ? [coordinates as number[][][]] : coordinates as number[][][][];
      const parts = polygons.map(rings => {
        const geometry = new ConicPolygonGeometry(rings, 0, 100.4, false, true, false, 5);
        geometry.deleteAttribute('normal');
        geometry.deleteAttribute('uv');
        return geometry;
      });
      if (!parts.length) continue;
      const geometry = mergeGeometries(parts);
      parts.forEach(part => part.dispose());
      if (!geometry) continue;
      const code = highlightCountryCode(feature, countries);
      const region = code ? this.regionIds.get(code) ?? 0 : 0;
      geometry.setAttribute('highlightRegion',
        new Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(region), 1));
      featureGeometries.push(geometry);
      // The mesh remains available to Raycaster, while its invisible material
      // keeps it out of the render list entirely.
      this.pickers.set(feature, new Mesh(geometry, this.pickMaterial));
    }
    if (!featureGeometries.length) return;
    const geometry = mergeGeometries(featureGeometries);
    if (!geometry) return;
    const material = new ShaderMaterial({
      defines: { REGION_COUNT: this.regionIds.size + 1 },
      uniforms: {
        tint: { value: new Color('#397f99') },
        activeTint: { value: new Color('#69b5c6') },
        regionState: { value: this.state },
        liftScale: { value: this.reduceMotion ? 0 : 0.002 }, detail: this.detail,
      },
      vertexShader: fillVertex, fragmentShader: fillFragment,
      transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
    });
    this.fill = new Mesh(geometry, material);
    this.fill.raycast = () => {};
    this.add(this.fill);
  }

  pickerFor(feature: HighlightFeature) {
    return this.pickers.get(feature);
  }

  setSelection(code: string | null) {
    const id = code ? this.regionIds.get(code) ?? 0 : 0;
    if (this.selected === id) return;
    this.selected = id;
    this.transition();
  }

  setZoom(altitude: number) {
    const t = Math.max(0, Math.min(1, (2.4 - altitude) / 1.8));
    this.detail.value = t * t * (3 - 2 * t);
    this.materials[0].linewidth = 2.45 + 0.6 * this.detail.value;
    this.materials[1].linewidth = 1.05 + 0.35 * this.detail.value;
  }

  setHover(code: string | null) {
    const id = code ? this.regionIds.get(code) ?? 0 : 0;
    if (this.hovered === id) return;
    this.hovered = id;
    this.transition();
  }

  private transition() {
    if (this.transitionFrame) cancelAnimationFrame(this.transitionFrame);
    const target = new Float32Array(this.state.length);
    if (this.hovered) target[this.hovered * 2] = 1;
    if (this.selected) target[this.selected * 2 + 1] = 1;
    if (this.reduceMotion) {
      this.state.set(target);
      return;
    }
    const from = this.state.slice();
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / 200));
      const blend = t * t * (3 - 2 * t);
      for (let i = 0; i < target.length; i++) {
        this.state[i] = from[i] + (target[i] - from[i]) * blend;
      }
      this.transitionFrame = t < 1 ? requestAnimationFrame(tick) : 0;
    };
    this.transitionFrame = requestAnimationFrame(tick);
  }

  dispose() {
    if (this.transitionFrame) cancelAnimationFrame(this.transitionFrame);
    this.geometry.dispose();
    this.materials.forEach(material => material.dispose());
    this.fill?.geometry.dispose();
    this.fill?.material.dispose();
    this.pickers.forEach(mesh => { mesh.geometry.dispose(); mesh.removeFromParent(); });
    this.pickers.clear();
    this.pickMaterial.dispose();
    this.removeFromParent();
  }
}

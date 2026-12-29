import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three';

export interface TileAddress { x: number; y: number; level: number }
export interface CountryView { lat: number; lng: number; altitude: number }
export const tileKey = ({ x, y, level }: TileAddress) => `${level}/${y}/${x}`;

function point(lat: number, lng: number, radius: number) {
  const a = lat * Math.PI / 180, b = lng * Math.PI / 180;
  return new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)).multiplyScalar(radius);
}
const latitude = (y: number, size: number) => y === 0 ? 90 : y === size ? -90
  : Math.atan(Math.sinh(Math.PI * (1 - 2 * y / size))) * 180 / Math.PI;

export const detailRadius = 100.06;
export const detailScale = (coarse: boolean) => coarse ? 16 : 32;
export const detailCutoff = 1.35;
const levelFor = (altitude: number, coarse: boolean) =>
  Math.min(17, Math.max(0, Math.ceil(Math.log2(detailScale(coarse) / altitude))));

// A bounded neighbourhood for the flight, independent of the outgoing
// camera's asymmetric view offset. No full frustum scan on the input frame.
export function destinationTiles(view: CountryView, coarse: boolean): TileAddress[] {
  if (view.altitude >= detailCutoff) return [];
  const level = levelFor(100 * (1 + view.altitude) / detailRadius - 1, coarse);
  const size = 2 ** level;
  const cx = (view.lng + 180) / 360 * size;
  const lat = Math.max(-85.05112878, Math.min(85.05112878, view.lat)) * Math.PI / 180;
  const cy = (1 - Math.asinh(Math.tan(lat)) / Math.PI) * size / 2;
  const tiles: TileAddress[] = [];
  for (let y = Math.max(0, Math.floor(cy) - 2); y <= Math.min(size - 1, Math.floor(cy) + 2); y++) {
    for (let x = Math.floor(cx) - 2; x <= Math.floor(cx) + 2; x++) tiles.push({ x, y, level });
  }
  const distance = (tile: TileAddress) => (tile.x + .5 - cx) ** 2 + (tile.y + .5 - cy) ** 2;
  return tiles.sort((a, b) => distance(a) - distance(b)).slice(0, coarse ? 8 : 12)
    .map(tile => ({ ...tile, x: (tile.x + size) % size }));
}

/** Same level thresholds, Mercator hull and search limits as the tile renderer.
 * A small field-of-view margin covers rounding and the end of camera easing. */
export function countryTilePlan(view: CountryView, template: PerspectiveCamera, coarse: boolean): TileAddress[] {
  if (view.altitude >= detailCutoff) return [];
  const radius = detailRadius;
  const camera = template.clone();
  camera.position.copy(point(view.lat, view.lng, 100 * (1 + view.altitude)));
  camera.lookAt(0, 0, 0);
  camera.fov = Math.min(120, camera.fov + 3);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const altitude = camera.position.length() / radius - 1;
  const level = levelFor(altitude, coarse);
  const size = 2 ** level, width = 360 / size;
  const result: TileAddress[] = [];
  const latRange = altitude * 90;
  const lngRange = latRange / Math.cos(view.lat * Math.PI / 180);
  for (let y = 0; y < size; y++) {
    const north = latitude(y, size), south = latitude(y + 1, size), lat = (north + south) / 2;
    if (level > 7 && (south > view.lat + latRange || north < view.lat - latRange)) continue;
    for (let x = 0; x < size; x++) {
      const west = -180 + x * width, east = west + width, lng = (west + east) / 2;
      if (level > 7 && Math.abs((lng - view.lng + 540) % 360 - 180) > lngRange + width / 2) continue;
      const center = point(lat, lng, radius);
      if (level <= 7 && center.distanceTo(camera.position) > (camera.position.length() - radius) * 3) continue;
      if ([[lat, lng], [north, west], [north, east], [south, west], [south, east]]
        .some(([a, b]) => frustum.containsPoint(point(a, b, radius)))) result.push({ x, y, level });
    }
  }
  return result;
}

export function overviewTilePlan(level: number): TileAddress[] {
  return Array.from({ length: 4 ** level }, (_, i) => ({ x: i % 2 ** level, y: Math.floor(i / 2 ** level), level }));
}

import SlippyMapGlobe from 'three-slippy-map-globe';
import type { TextureLoader } from 'three';

// Local extensions to the upstream tile renderer.
export default class CachedSlippyMapGlobe extends SlippyMapGlobe {
  textureLoader?: Pick<TextureLoader, 'load'>;
  residentTiles?: Map<object, boolean>;
  residentTileLimit?: number;
}

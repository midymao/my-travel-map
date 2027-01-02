import { mapJSON, mapResource } from "./mapResources";
import { loadPhoto } from "./cityPhotos";
import Globe from "globe.gl";
import { setupPhotoTilt } from "./photoTilt.mjs";
import type { PlaceImage } from "../data/placeImages";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { CountryView } from "./countryTilePlan";
import { PerspectiveCamera, type Texture, ImageLoader, TextureLoader, TOUCH, Quaternion, Vector3 } from "three";
import { SurfaceTiles } from "./SurfaceTiles";
import { TileImageCache, waitForPreloadIdle } from "./TileImageCache";
import { TilePriority } from "./TilePriority";
import { countryTilePlan, overviewTilePlan, destinationTiles, detailRadius, detailCutoff, detailScale, type TileAddress } from "./countryTilePlan";
import { createSurfaceMaterial } from "./earthSurface";
import { useGlobeSpherePicking } from "./globePicking";
import { HighlightLayer, type PreparedFill } from "./HighlightLayer";
import { createGlobeStars } from "./globeStars";
import { type HighlightFeature, buildHighlightPolygons, clickableCountryCode, isProvinceHighlight } from "./globeHighlights";
import { feature } from "topojson-client";
import { geoCentroid, geoBounds, geoContains } from "d3-geo";

// One imagery source at every zoom level; the local globe remains underneath
// as a fallback while individual tiles are loading.
let tileHost = "server.arcgisonline.com";
const TILE_URL = (x: number, y: number, level: number) =>
  `https://${tileHost}/ArcGIS/rest/services/World_Imagery/MapServer/tile/${level}/${y}/${x}`;

interface City {
  id: string; title: string; lat: number; lng: number; href: string; image: PlaceImage | null;
}
interface Country {
  code: string; numeric: number | null; name: string; english: string;
  cities: City[]; view?: CountryView; drawBoundary?: boolean;
}
const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
const root = document.querySelector<HTMLElement>("[data-globe-root]");
const countryTooltip = root?.querySelector<HTMLElement>("[role=tooltip]");
let tooltipButton: HTMLButtonElement | null = null;
function hideCountryTooltip() {
  if (countryTooltip) countryTooltip.hidden = true;
  tooltipButton = null;
}
const countryDrawer = root?.querySelector<HTMLElement>("[data-country-drawer]");
const drawerToggle = root?.querySelector<HTMLButtonElement>("[data-country-drawer-toggle]");
const drawerNavigation = root?.querySelector<HTMLElement>("#globe-country-navigation");
const grip = drawerNavigation?.querySelector<HTMLButtonElement>(".sheet-grip");
let pull: {id:number; start:number; distance:number} | undefined;
function releaseSheet() {
  pull = undefined;
  drawerNavigation?.removeAttribute("data-pulling");
  drawerNavigation?.style.removeProperty("--pull");
}
grip?.addEventListener("pointerdown", e => {
  if (!e.isPrimary || e.button !== 0) return;
  grip.setPointerCapture(e.pointerId);
  pull = {id:e.pointerId,start:e.clientY,distance:0};
  drawerNavigation?.setAttribute("data-pulling","");
});
grip?.addEventListener("pointermove", e => {
  if (!pull || pull.id !== e.pointerId) return;
  pull.distance = Math.max(0,e.clientY-pull.start);
  drawerNavigation?.style.setProperty("--pull",Math.min(120,pull.distance)*.7+"px");
});
grip?.addEventListener("pointerup", e => {
  if (!pull || pull.id !== e.pointerId) return;
  const close = e.clientY-pull.start >= 36 || Math.abs(e.clientY-pull.start) < 5;
  releaseSheet();
  if (close) setCountryDrawer(false);
});
grip?.addEventListener("lostpointercapture",releaseSheet);
grip?.addEventListener("click", e => { if (!e.detail) setCountryDrawer(false); });
function setCountryDrawer(open: boolean) {
  if (!countryDrawer || !drawerToggle || !drawerNavigation) return;
  if (open && drawerToggle.disabled) return;
  if (!open) {
    releaseSheet();
    hideCountryTooltip();
    if (drawerNavigation.contains(document.activeElement)) drawerToggle.focus({ preventScroll: true });
  }
  const changed=countryDrawer.classList.contains("is-open")!==open;
  countryDrawer.classList.toggle("is-open", open);
  drawerNavigation.inert = !open;
  if(changed && coarse)root?.dispatchEvent(new Event("country-sheet-change"));
  if (open && matchMedia("(pointer:coarse)").matches) {
    const grid = drawerNavigation.querySelector<HTMLElement>(".country-grid");
    const active = grid?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (grid && active) {
      const offset = active.getBoundingClientRect().top - grid.getBoundingClientRect().top;
      if (offset < 0 || offset + active.offsetHeight > grid.clientHeight) {
        grid.scrollTop += offset - (grid.clientHeight - active.offsetHeight) / 2;
      }
    }
  }
  drawerToggle.setAttribute("aria-expanded", String(open));
  drawerToggle.setAttribute("aria-label", open ? "收起国家导航" : "展开国家导航");
}
drawerToggle?.addEventListener("pointerenter", event => {
  if (event.pointerType === "mouse" && !root?.hasAttribute("data-touch-scene")) setCountryDrawer(true);
});
drawerToggle?.addEventListener("click", event => {
  // Hover already opens the drawer for a mouse; taps and keyboard clicks toggle it.
  const mouseClick = !root?.hasAttribute("data-touch-scene") && event.detail > 0 && matchMedia("(hover: hover) and (pointer: fine)").matches;
  setCountryDrawer(mouseClick || drawerToggle.getAttribute("aria-expanded") !== "true");
});
document.addEventListener("pointerdown", event => {
  if (event.target instanceof Node && !countryDrawer?.contains(event.target)) setCountryDrawer(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") setCountryDrawer(false);
});
function showCountryTooltip(button: HTMLButtonElement) {
  if (coarse || !countryTooltip || !button.dataset.countryName) return;
  tooltipButton = button;
  countryTooltip.textContent = button.dataset.countryName;
  countryTooltip.hidden = false;
  const anchor = button.getBoundingClientRect(), box = countryTooltip.getBoundingClientRect();
  const width = document.documentElement.clientWidth, height = window.innerHeight;
  let left = anchor.right + 12, top = anchor.top + (anchor.height - box.height) / 2;
  if (left + box.width > width - 12) {
    left = anchor.left - box.width - 12;
    if (left < 12) { left = Math.max(12, Math.min(anchor.left, width - box.width - 12)); top = anchor.bottom + 8; }
  }
  if (top + box.height > height - 12) top = anchor.top - box.height - 8;
  countryTooltip.style.left = `${Math.max(12, left)}px`;
  countryTooltip.style.top = `${Math.max(12, Math.min(top, height - box.height - 12))}px`;
}
root?.querySelectorAll<HTMLButtonElement>("[data-country-btn]").forEach(button => {
  button.addEventListener("pointerenter", () => showCountryTooltip(button));
  button.addEventListener("pointerleave", () => { if (tooltipButton === button && document.activeElement !== button) hideCountryTooltip(); });
  button.addEventListener("focus", () => showCountryTooltip(button));
  button.addEventListener("blur", () => { if (tooltipButton === button) hideCountryTooltip(); });
  button.addEventListener("keydown", event => {
    if (event.key === "Escape" && countryTooltip && !countryTooltip.hidden) {
      hideCountryTooltip(); event.stopPropagation();
    }
  });
});
window.addEventListener("resize", hideCountryTooltip, { passive: true });
window.addEventListener("scroll", hideCountryTooltip, { passive: true, capture: true });
const loadingPage = document.querySelector<HTMLElement>(".home-loading[data-home-loading]");
const loadingTitle = document.querySelector("[data-load-title]");
const loadingDetail = document.querySelector("[data-load-detail]");

const homeContent = document.querySelector<HTMLElement>("[data-home-content]");
const coarse = window.matchMedia("(pointer: coarse)").matches;
if (loadingPage && !loadingPage.hidden && homeContent) homeContent.inert = true;
function loadStage(detail: string) {
  if (!loadingPage || loadingPage.hidden) return;
  if (loadingDetail && !loadingPage.querySelector("[data-resource]")) loadingDetail.textContent = detail;
}
function paintLoading() {
  return new Promise<void>(resolve => {
    const finish = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(finish, 100);
    requestAnimationFrame(() => setTimeout(finish, 0));
  });
}
function revealHome() {
  document.dispatchEvent(new Event("home-ready"));
  const moveFocus = loadingPage?.contains(document.activeElement);
  loadingPage?.setAttribute("hidden", "");
  delete document.documentElement.dataset.homeLoadingActive;
  homeContent?.removeAttribute("inert");
  document.querySelector<HTMLElement>(".site-header")?.removeAttribute("inert");
  if (moveFocus) {
    document.querySelector<HTMLElement>(".site-header a")?.focus({ preventScroll: true });
  }
}

async function init(root: HTMLElement, prepareEntry: () => Promise<unknown>) {
  const el = root.querySelector<HTMLElement>("[data-globe-canvas]")!;
  const mapMode = root.querySelector<HTMLButtonElement>("[data-map-mode]");
  const mapControlRow = root.querySelector<HTMLElement>(".map-control-row");
  let zoomFeedbackTimer: ReturnType<typeof setTimeout> | undefined;
  const zoomDragDeadZone = 6;
  let zoomDrag: { pointerId: number; startX: number; targetRate: number; rate: number; active: boolean } | undefined;
  let lastZoomDragTime = 0;
  let suppressMapClick = false;
  function advanceZoomDrag(now: number) {
    if (!zoomDrag?.targetRate) return;
    const elapsedSeconds = Math.min(50, Math.max(0, now - lastZoomDragTime)) / 1000;
    lastZoomDragTime = now;
    zoomDrag.rate += (zoomDrag.targetRate - zoomDrag.rate) * -Math.expm1(-elapsedSeconds / 0.14);
    if (elapsedSeconds > 0) zoomBy(zoomDrag.rate * elapsedSeconds, "drag");
  }
  function pauseZoomDrag() {
    if (zooming && zoomInput === "drag") {
      stopZoom();
      deferDetails(100);
    }
  }
  function endZoomDrag() {
    const pointerId = zoomDrag?.pointerId;
    zoomDrag = undefined;
    if (pointerId !== undefined) pauseZoomDrag();
    mapControlRow?.removeAttribute("data-zoom-dragging");
    mapControlRow?.style.removeProperty("--map-highlight-offset");
    if (pointerId !== undefined && mapMode?.hasPointerCapture(pointerId)) {
      mapMode.releasePointerCapture(pointerId);
    }
  }
  function clearZoomFeedback() {
    clearTimeout(zoomFeedbackTimer);
    mapControlRow?.removeAttribute("data-zoom-feedback");
  }
  let demonstratedMap = false;
  function setMapInteractive(active: boolean) {
    if (!mapMode) return;
    if (active) wakeOverview();
    root.toggleAttribute("data-map-interactive", active);
    mapMode.setAttribute("aria-pressed", String(active));
    if (!active) {
      endZoomDrag();
      clearZoomFeedback();
    }
    if (active && !demonstratedMap && !reduceMotion && performance.now() >= flightUntil) {
      demonstratedMap = true;
      finishIntro();
      const { lat, lng, altitude } = world.pointOfView();
      const duration = 560;
      flightUntil = performance.now() + duration;
      deferDetails(duration + 100);
      world.pointOfView({ lat, lng: lng + 7, altitude }, duration);
    }
  }
  mapMode?.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || zoomDrag) return;
    suppressMapClick = false;
    if (!root.hasAttribute("data-map-interactive")) return;
    zoomDrag = { pointerId: event.pointerId, startX: event.clientX, targetRate: 0, rate: 0, active: false };
    mapMode.setPointerCapture(event.pointerId);
  });
  mapMode?.addEventListener("pointermove", event => {
    if (!zoomDrag || event.pointerId !== zoomDrag.pointerId || !mapControlRow) return;
    const offset = event.clientX - zoomDrag.startX;
    if (!zoomDrag.active) {
      if (Math.abs(offset) < zoomDragDeadZone) return;
      zoomDrag.active = true;
      suppressMapClick = true;
      clearZoomFeedback();
      mapControlRow.setAttribute("data-zoom-dragging", "");
    }
    const buttonWidth = mapMode.offsetWidth;
    if (buttonWidth <= zoomDragDeadZone) return;
    const highlightOffset = Math.max(-buttonWidth, Math.min(buttonWidth, offset));
    mapControlRow.style.setProperty("--map-highlight-offset", `${highlightOffset}px`);
    const strength = Math.max(0, Math.abs(highlightOffset) - zoomDragDeadZone) / (buttonWidth - zoomDragDeadZone);
    const targetRate = -Math.sign(highlightOffset) * strength ** 1.35 * 0.9;
    if (!targetRate || targetRate * zoomDrag.targetRate < 0) {
      zoomDrag.rate = 0;
      pauseZoomDrag();
    }
    if (targetRate && zoomDrag.targetRate * targetRate <= 0) {
      lastZoomDragTime = performance.now();
    }
    zoomDrag.targetRate = targetRate;
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    mapMode?.addEventListener(type, event => {
      if (event.pointerId === zoomDrag?.pointerId) endZoomDrag();
    });
  }
  window.addEventListener("blur", endZoomDrag);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) endZoomDrag();
  });
  mapMode?.addEventListener("click", event => {
    if (suppressMapClick && event.detail > 0) {
      suppressMapClick = false;
      return;
    }
    setMapInteractive(!root.hasAttribute("data-map-interactive"));
  });
  root.querySelectorAll<HTMLButtonElement>("[data-map-zoom]").forEach(button => {
    button.addEventListener("click", () => {
      if (root.hasAttribute("data-map-interactive")) {
        if (mapControlRow) {
          clearTimeout(zoomFeedbackTimer);
          mapControlRow.dataset.zoomFeedback = button.dataset.mapZoom;
          zoomFeedbackTimer = setTimeout(clearZoomFeedback, 235);
        }
        zoomBy(button.dataset.mapZoom === "in" ? -zoomStep : zoomStep, "button");
      }
    });
  });
  const loadingEl = root.querySelector("[data-globe-loading]");
  const countries: Country[] = JSON.parse(root.dataset.countries ?? "[]");
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const FLY_MS = reduceMotion ? 0 : 1800;

  // 先创建渲染器，按真实 GPU 上限选择贴图尺寸。
  // The camera owns the intro. Scaling just the sphere would leave the
  // independently rendered borders floating in space on the first frame.
  function createWorld(recovering: boolean) {
    return new Globe(el, {
      animateIn: false,
      ...(recovering ? { rendererConfig: { antialias: false } } : {}),
    }).width(el.clientWidth).height(el.clientHeight)
      .backgroundColor("rgba(0,0,0,0)");
  }
  let world: ReturnType<typeof createWorld>;
  try {
    world = createWorld(false);
  } catch (error) {
    console.warn("[globe] Retrying renderer creation", error);
    el.replaceChildren();
    await new Promise(resolve => setTimeout(resolve, 450));
    try {
      world = createWorld(true);
    } catch (cause) {
      throw new Error("WebGL", { cause });
    }
  }
  // No default globe frames behind the loading screen during asset fetches.
  world.pauseAnimation();
  const renderer = world.renderer();
  const globeCamera = world.camera();
  if (!(globeCamera instanceof PerspectiveCamera)) throw new Error("Expected a perspective camera");
  const perspective = globeCamera;
  const textureLimit = Math.min(
    renderer.capabilities.maxTextureSize,
    coarse || connection?.saveData ? 4096 : 8192,
  );
  const loader = new TextureLoader();
  async function loadDayTexture() {
    const source = textureLimit <= 4096 ? "/textures/earth-day-4k.webp" : "/textures/earth-day-8k.jpg";
    const texture: Texture<HTMLImageElement | HTMLCanvasElement> = await mapResource(
      "地球纹理", source, url => loader.loadAsync(url)
    );
    const image = texture.image;
    const scale = Math.min(1, textureLimit / Math.max(image.width, image.height));
    if (scale < 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("无法调整地球贴图尺寸");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      texture.image = canvas;
      texture.needsUpdate = true;
    }
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  }
  let baseComplete = 0;
  const baseReady = <T,>(promise: Promise<T>) => promise.then(result => {
    baseComplete++;
    loadStage(`Loading the map and boundaries · ${baseComplete} / 3 ready`);
    return result;
  });
  // Build the boundaries while the full-resolution texture is downloading.
  const countriesReady = baseReady(mapJSON("世界地图", "/data/home-countries.json"));
  const provincesReady = baseReady(mapJSON("省份边界", "/data/china-provinces.geo.json").then(data => data.features));
  // Country outlines plus selected Chinese provinces; China has no national outline.
  const countryByNumeric = new Map<number, Country>();
  countries.forEach((c) => {
    if (c.numeric) countryByNumeric.set(c.numeric, c);
  });
  function isArea(f: GeoJSON.Feature): f is GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, NonNullable<GeoJSON.GeoJsonProperties>> {
    return f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon";
  }
  async function prepareHighlights() {
    const [topo, provinces] = await Promise.all([countriesReady, provincesReady]);
    const boundaries: Topology<{ countries: GeometryCollection }> = topo;
    const allFeatures = feature(boundaries, boundaries.objects.countries).features;
    // Match before filtering because islands can share a country's numeric ID.
    const prepared = new Map<HighlightFeature, PreparedFill[]>();
    for (const fill of (topo.fills ?? []) as PreparedFill[]) {
      const country = allFeatures[fill.country];
      if (!country || !isArea(country)) continue;
      const parts = prepared.get(country) ?? [];
      parts[fill.part] = fill;
      prepared.set(country, parts);
    }
    const visited = allFeatures.filter(isArea).filter(f => countryByNumeric.has(Number(f.id)));
    const polygons = buildHighlightPolygons(visited, countryByNumeric, provinces);
    return {
      visitedFeatures: visited,
      highlightPolygons: polygons,
      highlights: new HighlightLayer(polygons, countryByNumeric, reduceMotion, prepared),
    };
  }
  const [dayTexture, { visitedFeatures, highlightPolygons, highlights }] = await Promise.all([
    baseReady(loadDayTexture()), prepareHighlights(),
  ]);
  const material = createSurfaceMaterial(dayTexture);

  let selectedCode: string | null = null;
  let tilesOn = false;
  const china = visitedFeatures.find(f => Number(f.id) === 156);
  const hasAtlas = () => !!root.closest("[data-atlas]");
  world.scene().add(highlights);
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;

  world
    .globeMaterial(material)
    .globeCurvatureResolution(1)
    .atmosphereColor("#6aa8ff")
    .atmosphereAltitude(0.18)
    .customLayerData(highlightPolygons.filter(f => highlights.pickerFor(f)))
    .customThreeObject(f => highlights.pickerFor(f)!)
    .customLayerLabel(
      (f: HighlightFeature) =>
        (!isProvinceHighlight(f) && countryByNumeric.get(Number(f.id))?.name) || f.properties?.name || "",
    )
    .onCustomLayerHover((feature) => {
      if (coarse) return;
      const code = feature ? clickableCountryCode(feature, countryByNumeric) ?? null : null;
      highlights.setHover(code);
    })
    .onCustomLayerClick((f) => {
      if (hasAtlas() && isProvinceHighlight(f)) return showCountry("CN");
      const code = clickableCountryCode(f, countryByNumeric);
      if (code && code !== selectedCode) showCountry(code);
    })
    .onGlobeClick(({lat,lng}) => {
      if (hasAtlas() && china && geoContains(china,[lng,lat])) showCountry("CN");
    });

  // Selection updates existing materials and buffers without rebuilding boundaries.
  function applyPolygonStyle() {
    highlights.setSelection(selectedCode);
  }
  applyPolygonStyle();

  // 渲染质量
  const displayRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(displayRatio);
  let viewportWidth = el.clientWidth;
  let viewportHeight = el.clientHeight;
  let frameSeconds = 1 / 60;
  let previousRender = 0;
  let stalledFrames = 0;
  let restingOverview = false;
  let firstFrameAfterPause = false;
  // One resize at most per burst. Keep full resolution on fast devices.
  let restoreTimer: ReturnType<typeof setTimeout>;
  function beginMotion() {
    clearTimeout(restoreTimer);
    if (renderer.getPixelRatio() !== displayRatio || frameSeconds <= 1 / 40) return;
    const scale = Math.sqrt(.02 / frameSeconds);
    renderer.setPixelRatio(Math.max(.6, displayRatio * Math.max(.65, scale)));
  }
  function restoreResolution() {
    if (renderer.getPixelRatio() === displayRatio) return;
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(() => {
      if (restingOverview || root.hasAttribute("data-atlas-covered")) return;
      if (advanceFlight || zooming || interacting || mouseCoasting) return restoreResolution();
      renderer.setPixelRatio(displayRatio);
    }, 300);
  }
  root.dataset.textureWidth = String(dayTexture.image.width);

  // Stable overview coverage stays under the detail engine throughout flights.
  const regionalAltitude = 0.22;
  const overviewMaxDistance = 420;
  const regionalZoomFactor = 0.78;
  const minCountryAltitude = regionalAltitude / regionalZoomFactor;
  let zoomFloor = regionalAltitude;
  let zooming = false;
  let interacting = false;
  let mouseCoasting = false;
  let detailAfter = 0;
  let flightUntil = 0;
  let advanceFlight: ((now: number) => void) | undefined;
  let settleTimer: ReturnType<typeof setTimeout>;
  const cameraBusy = () => !!advanceFlight || interacting || zooming || mouseCoasting ||
    performance.now() < detailAfter || restingOverview || root.hasAttribute("data-atlas-covered");
  const imageCache = new TileImageCache(coarse ? 48 * 1024 * 1024 : 96 * 1024 * 1024);
  const priorities = new TilePriority();
  const tileImageLoader = new ImageLoader();
  function loadTileImage(url: string) {
    const match = url.match(/\/tile\/(\d+)\/(\d+)\/(\d+)/);
    if (!match) return Promise.reject(new Error("Invalid imagery tile URL"));
    const tile = { level: Number(match[1]), y: Number(match[2]), x: Number(match[3]) };
    return imageCache.decode(tile, url, async blob => {
      const localUrl = URL.createObjectURL(blob);
      try { return await tileImageLoader.loadAsync(localUrl); }
      finally { URL.revokeObjectURL(localUrl); }
    });
  }
  let recordTileWork: ((name: "瓦片视野更新" | "纹理上传", startTime: number) => void) | undefined;
  const surfaceOptions = {
    day: dayTexture,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    reduceMotion,
    canUpload: () => !cameraBusy(),
    rank: (tile: TileAddress) => priorities.rank(tile),
    loadImage: loadTileImage,
    uploadTexture: (texture: Texture) => {
      const started = recordTileWork ? performance.now() : 0;
      renderer.initTexture(texture);
      recordTileWork?.("纹理上传", started);
    },
    uploadBudget: coarse ? 1 : 2,
  };
  const overviewLevel = coarse ? 3 : 4;
  const overview = new SurfaceTiles(100.05,
    { ...surfaceOptions, order: -100 },
    { minLevel: overviewLevel, maxLevel: overviewLevel },
  );
  overview.curvatureResolution = 1;
  const satellite = new SurfaceTiles(detailRadius,
    { ...surfaceOptions, order: -70, uploadBudget: 1, detailTile: true }, { maxLevel: 17 });
  satellite.residentTiles = new Map();
  satellite.residentTileLimit = coarse ? 512 : 2048;
  satellite.curvatureResolution = 0.75;
  satellite.thresholds = Array.from({ length: 24 }, (_, i) => detailScale(coarse) / 2 ** i);
  satellite.visible = false;
  world.scene().add(satellite);
  overview.visible = false;
  const globeScene = world.scene();
  globeScene.add(overview, createGlobeStars());
  // The inset sphere stays inside the faceted, opaque base globe.
  const occluderRadius = world.getGlobeRadius() - 0.1;
  const eyePosition = new Vector3();
  globeScene.onBeforeRender = (_renderer, _scene, camera) => {
    camera.getWorldPosition(eyePosition);
    highlights.updateBorders(camera, viewportHeight);
    overview.updateHorizonVisibility(eyePosition, occluderRadius);
    satellite?.updateHorizonVisibility(eyePosition, occluderRadius);
  };
  let tileSourceReady = false;
  let entered = false;
  let introComplete = false;
  let introTimer: ReturnType<typeof setTimeout>;
  let priorityTiles: TileAddress[] = [];
  const backgroundAbort = new AbortController();
  const pauseBackground = () =>
    !introComplete || cameraBusy() || performance.now() < detailAfter + 650 || document.hidden;
  imageCache.configure({ paused: pauseBackground, score: tile => priorities.rank(tile) }, coarse ? 4 : 6);
  let tileTimer: ReturnType<typeof setTimeout> | undefined;
  let lastTileUpdate = 0;
  function deferDetails(ms: number) {
    detailAfter = performance.now() + ms;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      lastTileUpdate = 0;
      updateTiles();
    }, ms + 50);
  }
  function updateTiles() {
    if (tileTimer !== undefined) return;
    // A trailing timer cannot be starved by continuous control events.
    tileTimer = setTimeout(() => {
      tileTimer = undefined;
      lastTileUpdate = performance.now();
      if (!tileSourceReady || !entered || !introComplete) return;
      const moving = cameraBusy();
      root.dataset.tileMotion = moving ? "moving" : "settled";
      if (moving) return;
      const started = recordTileWork ? performance.now() : 0;
      priorities.update(world.camera(), [], priorityTiles.length > 0);
      priorityTiles = [];
      overview.visible = true;
      if (!tilesOn) overview.tileUrl = TILE_URL;
      overview.updatePov(world.camera());
      overview.resumeUploads();
      tilesOn = true;
      root.dataset.surface = "satellite";
      root.dataset.overviewTiles = String(overview.loadedTileCount);
      root.dataset.detailTiles = String(satellite?.loadedTileCount ?? 0);
      const needsDetail = altNow() < detailCutoff;
      if (needsDetail) {
        satellite.visible = true;
        if (!satellite.tileUrl) satellite.tileUrl = TILE_URL;
        satellite.updatePov(world.camera());
        satellite.resumeUploads();
      } else {
        // Hiding the detail layer must not destroy a previously visited view.
        satellite.visible = false;
      }
      root.dataset.tileLevel = String(needsDetail ? satellite!.level : overviewLevel);
      root.dataset.cachedTiles = String(satellite.residentTileCount);
      recordTileWork?.("瓦片视野更新", started);
    }, Math.max(0, 150 - (performance.now() - lastTileUpdate)));
  }

  // 旋转：带惯性，自转缓慢
  const controls = world.controls();
  const canvas = renderer.domElement;
  let mousePointer: number | undefined;
  let mouseDragging = false;
  let mouseMovedAt = -Infinity;
  const dragDecay = -60 * Math.log(0.65);
  const coastDecay = 9.5;
  // Reuse the installed OrbitControls angular queue for the release tail.
  const pendingRotation = (controls as typeof controls & {
    _sphericalDelta: { theta: number; phi: number };
  })._sphericalDelta;
  const syncPicking = () => world.enablePointerInteraction(!advanceFlight && !mouseDragging && !mouseCoasting && !zooming);
  function stopMouseCoast() {
    if (!mouseCoasting) return;
    mouseCoasting = false;
    pendingRotation.theta = pendingRotation.phi = 0;
    syncPicking();
  }

  canvas.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button === 0) mousePointer = event.pointerId;
  }, { capture: true });
  canvas.addEventListener("pointermove", event => {
    if (!interacting || event.pointerId !== mousePointer || !(event.buttons & 1)) return;
    mouseMovedAt = performance.now();
    if (!mouseDragging) {
      mouseDragging = true;
      syncPicking();
    }
  }, { capture: true });
  const releaseMouse = (event: PointerEvent) => {
    if (event.pointerId !== mousePointer) return;
    mousePointer = undefined;
    if (event.type === "pointercancel") mouseMovedAt = -Infinity;
  };
  canvas.addEventListener("pointerup", releaseMouse);
  canvas.addEventListener("pointercancel", releaseMouse, { capture: true });

  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.autoRotate = false;
  controls.enabled = false;
  controls.autoRotateSpeed = 0.35;
  // Wheel and pinch share the same camera easing and zoom limit below.
  controls.enableZoom = false;
  const overviewPan = controls.enablePan;
  controls.touches.TWO = TOUCH.DOLLY_ROTATE;
  controls.minDistance = 100 * (1 + regionalAltitude);
  controls.maxDistance = 520; // Allow the original distant opening pose.
  controls.addEventListener("start", () => {
    finishIntro();
    interruptFlight();
    stopZoom();
    stopMouseCoast();
    interacting = true;
    deferDetails(200);
    clearTimeout(resumeTimer);
    controls.autoRotate = false;
  });
  controls.addEventListener("end", () => {
    interacting = false;
    if (mouseDragging) {
      mouseDragging = false;
      const pendingAngle = Math.hypot(pendingRotation.theta, pendingRotation.phi);
      if (!reduceMotion && performance.now() - mouseMovedAt < 85 && pendingAngle > 0.001) {
        // Slower decay at the same initial angular speed, with a shorter
        // maximum glide when the camera is close to the surface.
        const maxAngle = Math.min(0.40, 0.24 * (altNow() + 0.35));
        const scale = Math.min(dragDecay / coastDecay, maxAngle / pendingAngle);
        pendingRotation.theta *= scale;
        pendingRotation.phi *= scale;
        mouseCoasting = true;
      } else {
        pendingRotation.theta = pendingRotation.phi = 0;
      }
      syncPicking();
    }
    deferDetails(250);
    clearTimeout(resumeTimer);
    if (!reduceMotion && !selectedCode)
      resumeTimer = setTimeout(() => (controls.autoRotate = true), 4000);
  });

  // Ease multiplicative zoom in log space so large and small scales feel alike.
  const altNow = () => world.camera().position.length() / 100 - 1;
  controls.addEventListener("change", () => {
    const altitude = altNow();
    highlights.setZoom(altitude);
    if (!cameraBusy()) updateTiles();
    controls.autoRotateSpeed =
      0.35 * Math.min(1, Math.max(0.12, altitude / 2.4));
  });

  let targetLogAltitude = 0;
  let lastZoomTime = 0;
  const wheelResponse = 15.5;
  const maxWheelLead = 0.65;
  const wheelNotch = 120;
  const zoomStep = wheelNotch * 0.0027;
  type ZoomInput = "wheel" | "pinch" | "button" | "drag";
  let zoomInput: ZoomInput = "wheel";
  let wheelVelocity = 0;
  let wheelTail = 0;
  let lastZoomStepAt = -Infinity;
  function stopZoom() {
    if (!zooming) return;
    zooming = false;
    wheelVelocity = 0;
    wheelTail = 0;
    restoreResolution();
    syncPicking();
  }
  function interruptFlight() {
    if (!advanceFlight && performance.now() >= flightUntil) return;
    advanceFlight = undefined;
    syncPicking();
    restoreResolution();
    flightUntil = 0;
    world.pointOfView(world.pointOfView(), 0);
    deferDetails(100);
  }
  function tickZoom(now: number) {
    const elapsed = Math.max(1, Math.min(50, now - lastZoomTime)) / 1000;
    lastZoomTime = now;
    const current = Math.log(altNow());
    const offset = current - targetLogAltitude;
    let next: number;
    if (zoomInput === "wheel" || zoomInput === "button") {
      // Keep velocity between wheel events so a burst reads as one movement.
      const decay = Math.exp(-wheelResponse * elapsed);
      const drift = wheelVelocity + wheelResponse * offset;
      next = targetLogAltitude + (offset + drift * elapsed) * decay;
      wheelVelocity = (wheelVelocity - wheelResponse * drift * elapsed) * decay;
    } else {
      next = targetLogAltitude + offset * Math.exp(-elapsed / 0.053);
    }
    const atLimit = targetLogAltitude === Math.log(zoomFloor)
      || targetLogAltitude === Math.log(overviewMaxDistance / 100 - 1);
    const done = Math.abs(next - targetLogAltitude) < 0.00035
      && (zoomInput !== "drag" || !zoomDrag?.targetRate || atLimit);
    world.camera().position.setLength(100 * (1 + Math.exp(done ? targetLogAltitude : next)));
    if (done) {
      stopZoom();
      deferDetails(100);
      if (!interacting && !selectedCode) {
        clearTimeout(resumeTimer);
        resumeTimer = setTimeout(() => (controls.autoRotate = true), 4000);
      }
    }
  }
  // Let OrbitControls collect pointer deltas, but apply mouse rotation and
  // zoom once, immediately before Globe.gl draws the frame.
  const updateOrbit = controls.update.bind(controls);
  controls.update = (deltaTime?: number) => {
    if (deltaTime === undefined) return mouseDragging || mouseCoasting ? false : updateOrbit();
    // OrbitControls otherwise treats the entire time spent in the atlas as rotation.
    if (firstFrameAfterPause) {
      firstFrameAfterPause = false;
      deltaTime = Math.min(deltaTime, 1 / 60);
    }
    const now = performance.now();
    if (previousRender && !document.hidden) {
      stalledFrames = now-previousRender > 120 ? Math.min(3,stalledFrames+1) : 0;
    }
    previousRender = now;
    if (!advanceFlight && deltaTime > 0) {
      frameSeconds += (Math.min(deltaTime, 0.2) - frameSeconds) * 0.15;
    }
    advanceFlight?.(now);
    if (zoomDrag?.targetRate) advanceZoomDrag(now);
    if (zooming) tickZoom(now);
    if (!mouseDragging && !mouseCoasting) return updateOrbit(deltaTime);

    // Use the same decay per second at every refresh rate.
    const damping = controls.dampingFactor;
    const decay = mouseCoasting ? coastDecay : dragDecay;
    controls.dampingFactor = reduceMotion ? 1 : 1 - Math.exp(-decay * Math.min(deltaTime, 0.05));
    try {
      return updateOrbit(deltaTime);
    } finally {
      controls.dampingFactor = damping;
      if (mouseCoasting && Math.hypot(pendingRotation.theta, pendingRotation.phi) < 0.001) {
        stopMouseCoast();
        deferDetails(100);
      }
    }
  };
  function zoomBy(logDelta: number, input: ZoomInput) {
    if (!entered || logDelta === 0) return;
    finishIntro();
    // A zoom button can interrupt the return before the canvas is unlocked.
    if (coarse && !selectedCode && advanceFlight && el.inert) {
      frameGlobe(0);
      el.inert = false;
    }
    interruptFlight();
    const current = Math.log(altNow());
    const continuing = zooming && input === zoomInput && logDelta * (targetLogAltitude - current) > 0;
    const previousTarget = continuing ? targetLogAltitude - wheelTail : current;
    const floor = Math.log(zoomFloor);
    const ceiling = Math.log(overviewMaxDistance / 100 - 1);
    const stepped = input === "wheel" || input === "button";
    const clampTarget = (value: number) => {
      const paced = stepped
        ? current + Math.max(-maxWheelLead, Math.min(maxWheelLead, value - current))
        : value;
      return Math.min(ceiling, Math.max(floor, paced));
    };
    const baseTarget = clampTarget(previousTarget + logDelta);
    const now = performance.now();
    const burst = continuing && now - lastZoomStepAt < 120;
    const tail = stepped && !reduceMotion
      ? Math.sign(logDelta) * Math.min(0.18, Math.abs(logDelta) * (burst ? 0.66 : 0.34))
      : 0;
    const nextTarget = baseTarget + tail;
    // Same-direction ticks can extend the glide, never pull the target back.
    const keepLead = continuing && stepped && (targetLogAltitude - nextTarget) * logDelta > 0;
    const target = clampTarget(keepLead ? targetLogAltitude : nextTarget);
    if (stepped) lastZoomStepAt = now;
    wheelTail = target - baseTarget;
    if (Math.abs(target - (zooming ? targetLogAltitude : current)) < 1e-8) return;
    stopMouseCoast();
    const remaining = target - current;
    // A reversal responds immediately, and the final step cannot overshoot a zoom limit.
    if (input !== zoomInput || wheelVelocity * remaining <= 0) wheelVelocity = 0;
    else wheelVelocity = Math.sign(remaining) * Math.min(Math.abs(wheelVelocity), wheelResponse * Math.abs(remaining));
    zoomInput = input;
    targetLogAltitude = target;
    stopRotation();
    if (!zooming) {
      lastZoomTime = now;
      if (reduceMotion) {
        world.camera().position.setLength(100 * (1 + Math.exp(targetLogAltitude)));
        deferDetails(100);
      } else {
        beginMotion();
        zooming = true;
        syncPicking();
        root.dataset.tileMotion = "moving";
      }
    }
  }
  el.addEventListener(
    "wheel",
    (e) => {
      if (framing) return;
      e.stopPropagation();
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      let d = e.deltaY;
      if (e.deltaMode === 1) d *= 33;
      else if (e.deltaMode === 2) d *= wheelNotch;
      d = Math.max(-wheelNotch, Math.min(wheelNotch, d));
      zoomBy((d / wheelNotch) * zoomStep, "wheel");
    },
    { capture: true, passive: false },
  );

  let pinchDistance = 0;
  const fingerDistance = (event: TouchEvent) =>
    Math.hypot(event.touches[0].clientX - event.touches[1].clientX,
      event.touches[0].clientY - event.touches[1].clientY);
  canvas.addEventListener("touchstart", event => {
    pinchDistance = !framing && event.touches.length === 2 ? fingerDistance(event) : 0;
    if (pinchDistance && event.cancelable) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener("touchmove", event => {
    if (event.touches.length !== 2 || !pinchDistance) return;
    const distance = fingerDistance(event);
    if (distance < 1) return;
    if (event.cancelable) event.preventDefault();
    zoomBy(Math.log(pinchDistance / distance), "pinch");
    pinchDistance = distance;
  }, { passive: false });
  const endPinch = () => { pinchDistance = 0; };
  canvas.addEventListener("touchend", endPinch, { passive: true });
  canvas.addEventListener("touchcancel", endPinch, { passive: true });

  let flightSampleFrame = 0;
  function sampleFlight(ms: number) {
    if (!import.meta.env.DEV || !ms) return;
    cancelAnimationFrame(flightSampleFrame);
    const deltas: number[] = [];
    const end = performance.now() + ms;
    let previous = performance.now();
    const sample = (now: number) => {
      deltas.push(now - previous);
      previous = now;
      if (now < end) flightSampleFrame = requestAnimationFrame(sample);
      else {
        deltas.sort((a, b) => a - b);
        root.dataset.flightP95Ms = String(Math.round(deltas[Math.floor(deltas.length * 0.95)] ?? 0));
        root.dataset.flightMaxMs = String(Math.round(deltas.at(-1) ?? 0));
        root.dataset.flightFrames = String(deltas.length);
      }
    };
    flightSampleFrame = requestAnimationFrame(sample);
  }
  const exhibit = root.querySelector<HTMLElement>(".country-exhibit")!;
  const story = exhibit.querySelector<HTMLElement>(".story")!;
  const photo = story.querySelector<HTMLAnchorElement>("a")!;
  const route = exhibit.querySelector(".route path")!;
  const arrival: Animation[] = [];
  let desktopArrival: Animation | undefined;
  function stopArrival() {
    for (const animation of arrival) animation.cancel();
    arrival.length = 0;
    exhibit.inert = !sceneActive();
  }
  function arrivePostcard(ms: number) {
    stopArrival();
    if (!ms || reduceMotion || !touchScene() || exhibit.hidden) return;
    // Use the flight's clock for both ends of the line. Individual transforms
    // leave the print's drift, tilt and swipe transforms independent.
    const timing: KeyframeAnimationOptions = {
      delay:ms*.54, duration:ms*.46, easing:"cubic-bezier(.22,.75,.24,1)", fill:"backwards"
    };
    exhibit.inert = true;
    const reveal = exhibit.animate([{opacity:0},{opacity:1}],{...timing,duration:ms*.14});
    const card = story.animate([
      {opacity:0,translate:"0 18px",scale:".91",rotate:"2.5deg"},
      {opacity:1,translate:"0 0",scale:"1",rotate:"0deg"}
    ],timing);
    const line = route.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{
      ...timing, easing:"cubic-bezier(.35,.1,.25,1)"
    });
    arrival.push(reveal,card,line);
    reveal.onfinish = () => { if (arrival.includes(reveal)) exhibit.inert = false; };
  }
  const passes = root.querySelector<HTMLElement>("[data-orbit-passes]")!;
  const flybys = passes.querySelector<HTMLElement>(".flybys")!;
  // Randomize the first sighting without bunching flybys or restarting on city changes.
  const sightings = [
    {name:"station", seconds:21}, {name:"rocket", seconds:1.92},
    {name:"orbiter", seconds:14.4}, {name:"meteor", seconds:3.12},
  ];
  function schedulePasses() {
    const queue = [...sightings];
    let start = 4;
    while (queue.length) {
      const [pass] = queue.splice(Math.floor(Math.random() * queue.length),1);
      passes.style.setProperty(`--${pass.name}-start`, `${start}s`);
      start += pass.seconds + 64;
    }
  }
  let sceneCountry: (typeof countries)[number] | undefined;
  const desktop = matchMedia("(min-width: 960px) and (pointer: fine)");
  const portrait = matchMedia("(orientation:portrait)");
  const phonePortrait = matchMedia("(pointer:coarse) and (max-width:600px) and (orientation:portrait)");
  const overviewAltitude = () => phonePortrait.matches ? 1.84 : 2.4;
  const touchScene = () => !!selectedCode && (coarse || !desktop.matches);
  const sceneActive = () => !!selectedCode && !(selectedCode === "CN" && hasAtlas())
    && (touchScene() || (desktop.matches && !coarse));
  let verticalFrame = false;
  let framing = 0;
  let currentStop = "";
  const markers = new Map<string, HTMLButtonElement>();
  // Aim west of the subject so it sits between the cropped edge and the horizon.
  function sceneView(country: Country) {
    if (country.code === "AU") return verticalFrame
      ? {lat:-5, lng:134, altitude:.86}
      : {lat:-25, lng:113, altitude:.76};
    if (verticalFrame) {
      if (country.code === "RU") return {lat:77, lng:65, altitude:1.14};
      const view = viewFor(country);
      const anchor = ["VA","FJ"].includes(country.code) ? country.cities[0] : view;
      // Aim north of the visited region so it clears the header and lower limb.
      const altitude = Math.min(.78, Math.max(.47, view.altitude));
      return {lat: Math.min(81, anchor.lat + 17 + 7 * (altitude - .47)), lng:anchor.lng, altitude};
    }
    if (country.code === "RU") return {lat:58, lng:19, altitude:1.04};
    const view = viewFor(country);
    const center = country.code === "FJ" || country.code === "VA" ? country.cities[0] : view;
    const altitude = country.code === "CN" ? .96 : Math.min(.68, Math.max(.42, view.altitude));
    const rad = Math.PI / 180;
    const bearing = (altitude * 20 + 10) * rad;
    const latitude = center.lat * rad;
    return {
      lat: Math.asin(Math.min(1,Math.max(-1,Math.sin(latitude)/Math.cos(bearing)))) / rad,
      lng: center.lng - Math.asin(Math.min(1,Math.sin(bearing)/Math.cos(latitude))) / rad,
      altitude,
    };
  }
  function frameGlobe(amount: number, updatePaths = true) {
    if (framing === 1 && amount !== 1) passes.removeAttribute("data-left-framed");
    if (amount === 1 && framing !== 1) schedulePasses();
    framing = amount;
    const cam = perspective;
    const w = viewportWidth, h = viewportHeight;
    const lift = phonePortrait.matches && !reduceMotion ? h * .035 : 0;
    if (!amount) {
      if (lift) cam.setViewOffset(w, h, 0, lift, w, h);
      else cam.clearViewOffset();
      return;
    }
    // Track the apparent limb throughout the dolly to avoid a late sideways rebound.
    const distance = Math.max(1.01, cam.position.length() / world.getGlobeRadius());
    const radius = h / (2 * Math.tan(cam.fov * Math.PI / 360) * Math.sqrt(distance ** 2 - 1));
    if (verticalFrame) {
      // Leave space for the title and the larger 4:3 print on short phones.
      const limb = phonePortrait.matches
        ? Math.min(h * .38, h - Math.min(w * .88, h * .85 - 214) * .75 - 183)
        : h * .38;
      const radiusLimit = phonePortrait.matches ? limb * 1.05 : h * .61;
      const span = 1 + amount * Math.max(0, radius / radiusLimit - 1);
      cam.setViewOffset(w,h,w*(1-span)/2,
        ((h/2-limb)*span+radius)*amount+h*(1-span)/2+lift*(1-amount),w*span,h*span);
      if (amount === 1 && updatePaths) {
        passes.toggleAttribute("data-left-framed",true);
        flybys.hidden = false;
        passes.style.setProperty("--station-track",`path("M-60 0 Q${w*.46} ${limb*.86} ${w+60} ${limb*.72}")`);
        passes.style.setProperty("--meteor-track",`path("M${w+50} -20 L-180 ${limb+65}")`);
        flybys.style.setProperty("--orbit",`path("M-32 ${limb*.73} Q${w/2} ${limb*1.45} ${w+32} ${limb*.73}")`);
        flybys.style.setProperty("--ascent",`path("M${w*.85} ${h*.68} Q${w*.86} ${limb} ${w*.34} -100")`);
      }
      return;
    }
    // Widen the projection on tall windows without letting the globe cover the print.
    const span = 1 + amount * Math.max(0, radius / (w * .54) - 1);
    cam.setViewOffset(w, h, (w * .09 * span + radius) * amount + w * (1 - span) / 2,
      h * (1 - span) / 2, w * span, h * span);
    if (amount === 1 && updatePaths) {
      passes.toggleAttribute("data-left-framed", true);
      passes.style.setProperty("--meteor-track",
        `path("M${w*1.03} 0 Q${w*.43} ${h*.09} ${-w*.22} ${h*.91}")`);
      // Use the projected horizon to keep the spacecraft in the sky on resize.
      const limb = w * .41;
      passes.style.setProperty("--station-track",
        `path("M${Math.min(limb + w*.05,w*.46)} -64 Q${limb*.82} ${h*.47} -76 ${h*.94}")`);
      const gap = Math.min(w * .04, w * .49 - limb);
      flybys.hidden = gap < 32;
      if (flybys.hidden) return;
      const orbit = radius / span + gap;
      const edge = limb - radius / span + Math.sqrt(Math.max(0, orbit ** 2 - (h / 2 + 32) ** 2));
      flybys.style.setProperty("--orbit", `path("M${edge} -32 A${orbit} ${orbit} 0 0 1 ${edge} ${h+32}")`);
      flybys.style.setProperty("--ascent", `path("M${limb+gap} ${h+32} Q${limb+gap} ${h*.36} ${limb+gap-w*.06} -32")`);
    }
  }
  let routeFrame = 0;
  const projectedStop = new Vector3();
  const stopPoints: { id: string; surface: Vector3; x: number; y: number }[] = [];
  type Anchor = { point:Vector3; dx:number; dy:number };
  let routeAnchor: Anchor | undefined;
  function positionStops(animate = false) {
    cancelAnimationFrame(routeFrame);
    if (!sceneActive() || !sceneCountry || exhibit.hidden) return;
    const cam = perspective;
    cam.updateMatrixWorld();
    const w = viewportWidth, h = viewportHeight;
    // Finish all layout reads before moving the markers.
    const top = story.offsetTop;
    const endX = verticalFrame ? w / 2 + photo.offsetWidth * .39 : story.offsetLeft + photo.offsetLeft + 6;
    const endY = top + photo.offsetTop + (verticalFrame ? 7 : (photo.offsetHeight - story.offsetHeight) / 2);
    const points = stopPoints;
    for (const point of points) {
      projectedStop.copy(point.surface).project(cam);
      point.x = (1 + projectedStop.x) * w / 2;
      point.y = (1 - projectedStop.y) * h / 2;
    }
    // Separate close touch targets along the line joining their projected positions.
    if (touchScene() && framing > .97) {
      for (let pass = 0; pass < 6; pass++) {
        for (let i = 0; i < points.length; i++) {
          const a = points[i];
          for (let j = i+1; j < points.length; j++) {
            const b = points[j];
            const dx = b.x-a.x, dy = b.y-a.y;
            const distance = Math.hypot(dx,dy);
            if (distance >= 33) continue;
            const push = (33-distance)/2;
            const sx = distance ? dx*push/distance : push;
            const sy = distance ? dy*push/distance : 0;
            a.x -= sx; a.y -= sy; b.x += sx; b.y += sy;
          }
        }
      }
    }
    function drawRoute(x:number,y:number) {
      if (verticalFrame) {
        const elbowY = Math.min(h*.39,top-18);
        route.setAttribute("d",`M${x} ${y} V${elbowY} L${endX} ${top-8} V${endY}`);
      } else {
        const elbow = Math.max(x + 14, endX - w * .085);
        route.setAttribute("d", `M${x} ${y} H${elbow} L${endX - 20} ${endY} H${endX}`);
      }
    }
    for (const {id,x,y,surface} of points) {
      const marker = markers.get(id)!;
      marker.style.translate = `${x}px ${y}px`;
      if (id === currentStop) {
        const projected = projectedStop.copy(surface).project(cam);
        const target = {point:surface,dx:x-(1+projected.x)*w/2,dy:y-(1-projected.y)*h/2};
        const from = routeAnchor;
        if (!animate || !from) {
          routeAnchor = target;
          drawRoute(x,y);
          continue;
        }
        // Project the arc on the sphere and blend any offsets used to separate nearby pins.
        const start = performance.now();
        const point = new Vector3();
        const radius = surface.length();
        const step = (now:number) => {
          const t = Math.max(0,Math.min(1,(now-start)/245));
          const k = t*t*(3-2*t);
          point.lerpVectors(from.point,surface,k).setLength(radius);
          projected.copy(point).project(cam);
          const dx = from.dx+(target.dx-from.dx)*k;
          const dy = from.dy+(target.dy-from.dy)*k;
          routeAnchor = {point,dx,dy};
          drawRoute((1+projected.x)*w/2+dx,(1-projected.y)*h/2+dy);
          if (t<1) routeFrame = requestAnimationFrame(step);
        };
        routeFrame = requestAnimationFrame(step);
      }
    }
  }
  // Keep the hit area stationary while the print tilts inside it.
  const print = photo.querySelector<HTMLElement>(".print")!;
  const tilt = setupPhotoTilt(root.querySelector(".tilt-control"), photo);
  photo.addEventListener("pointermove", event => {
    if (reduceMotion || event.pointerType !== "mouse") return;
    const x = event.offsetX / photo.clientWidth;
    const y = event.offsetY / photo.clientHeight;
    print.style.setProperty("--pitch", (0.5 - y) * 7 + "deg");
    print.style.setProperty("--yaw", (x - 0.5) * 9 + "deg");
    print.style.setProperty("--light-x", x * 100 + "%");
    print.style.setProperty("--light-y", y * 100 + "%");
  });

  let sceneRequest = 0;
  let swipe: {id:number;x:number;y:number;start:number;width:number;next?:string;locked?:boolean;fraction:number} | undefined;
  let swipeAnimation: Animation | undefined;
  let departing: HTMLElement | undefined;
  // Reuse one decode for intent, first display and repeat visits.
  const sceneImageLimit = coarse ? 6 : 10;
  const sceneImages = new Map<string, ReturnType<typeof loadPhoto>>();
  function scenePhoto(city: City, foreground = false) {
    const source = city.image!.src;
    const existing = sceneImages.get(source);
    if (existing) {
      if (foreground) existing.image.fetchPriority = "high";
      sceneImages.delete(source);
      sceneImages.set(source, existing);
      return existing;
    }
    const entry = loadPhoto(source, foreground);
    sceneImages.set(source, entry);
    void entry.done.then(() => {
      if (!entry.ready && sceneImages.get(source) === entry) sceneImages.delete(source);
    });
    if (sceneImages.size > sceneImageLimit) sceneImages.delete(sceneImages.keys().next().value!);
    return entry;
  }
  const firstStop=(country: Country)=>country.cities.find(city=>city.id==="sydney")??country.cities[0];
  // Reserve a short head start for the active photo. Preserve the map's
  // independent suspension while the drawer or atlas covers the globe.
  let photoHold = 0;
  function syncTileRequests() {
    imageCache.setSuspended(!!photoHold || root.hasAttribute("data-atlas-covered") || countrySheetOpen());
  }
  function prioritisePhoto(done?: Promise<void>) {
    clearTimeout(photoHold);
    photoHold = 0;
    if (done) {
      const release = () => {
        if (photoHold === timer) prioritisePhoto();
      };
      const timer = photoHold = window.setTimeout(release, 850);
      void done.then(release);
    }
    syncTileRequests();
  }
  async function warmNeighbours(request: number, direction: number) {
    // Follow the swipe direction first. Stop when a newer selection takes over.
    const list = sceneCountry?.cities ?? [];
    const index = list.findIndex(city => city.id === currentStop);
    // Never evict the current photo by warming more neighbors than the cache holds.
    const limit = Math.min(list.length, sceneImageLimit);
    for (let step = 1; step < limit; step++) {
      if (request !== sceneRequest || document.hidden || backgroundAbort.signal.aborted) return;
      const offset = Math.ceil(step / 2) * (step % 2 ? 1 : -1) * (direction > 0 ? -1 : 1);
      const next = list[(index + offset + list.length) % list.length];
      if (next.image) await scenePhoto(next).done;
    }
  }
  let intentTimer=0;
  root.querySelectorAll<HTMLButtonElement>("[data-country-btn]").forEach(button=>{
    const warm = (foreground = false) => {
      const country=countries.find(c=>c.code===button.dataset.countryBtn);
      const city=country && firstStop(country);
      if (city?.image && !connection?.saveData) scenePhoto(city, foreground);
    };
    button.addEventListener("pointerenter",e=>{
      if(e.pointerType==="mouse")intentTimer=window.setTimeout(warm,100);
    });
    button.addEventListener("pointerleave",()=>clearTimeout(intentTimer));
    button.addEventListener("focus", () => warm());
    button.addEventListener("pointerdown", () => warm(true));
  });
  function lockSwipe(dx: number, dy: number) {
    if (!swipe) return false;
    if (swipe.locked) return true;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return false;
    if (Math.abs(dy) > Math.abs(dx) * 1.15) {
      suppressTap = true;
      clearSwipe();
      return false;
    }
    swipe.locked = true;
    suppressTap = true;
    swipeAnimation?.cancel();
    departing?.remove();
    return true;
  }
  function adjacentStop(dx: number) {
    const list = sceneCountry?.cities ?? [];
    const i = list.findIndex(city => city.id === currentStop);
    return list[(i + (dx < 0 ? 1 : -1) + list.length) % list.length];
  }
  let suppressTap = false;
  const stops = story.querySelector<HTMLElement>(".stops")!;
  function trackStop(id:string, fraction:number) {
    const list = sceneCountry?.cities ?? [];
    const a = list.findIndex(city => city.id === currentStop);
    const b = list.findIndex(city => city.id === id);
    const progress = Math.min(1,Math.abs(fraction)*3.5);
    const reach = Math.abs(a-b) === 1 ? (b-a)*Math.sin(progress*Math.PI)*6 : 0;
    stops.toggleAttribute("data-tracking",true);
    for (const [index,button] of Array.from(stops.children).entries()) {
      const weight = index === a ? 1-progress : index === b ? progress : 0;
      const shift = index === a ? reach : index === b ? -reach : 0;
      const style = (button as HTMLElement).style;
      style.setProperty("--shine",String(.34+.66*weight));
      style.setProperty("--length",String(.46+.54*weight+Math.abs(shift)/16));
      style.setProperty("--reach",shift+"px");
    }
  }
  function clearSwipe() {
    if (stops.hasAttribute("data-tracking")) {
      stops.removeAttribute("data-tracking");
      for (const button of stops.querySelectorAll("button")) {
        for (const key of ["--shine","--length","--reach"]) button.style.removeProperty(key);
      }
    }
    swipe = undefined;
    photo.removeAttribute("data-drag");
    for (const key of ["--preview","--slide","--roll","--reveal"]) photo.style.removeProperty(key);
  }
  photo.addEventListener("dragstart", e => e.preventDefault());
  photo.addEventListener("pointerdown", e => {
    suppressTap = false;
    if (!currentStop || !touchScene() || (sceneCountry?.cities.length ?? 0) < 2 || !e.isPrimary || e.button !== 0) return;
    swipe = {id:e.pointerId,x:e.clientX,y:e.clientY,start:e.timeStamp,width:photo.clientWidth,fraction:0};
    photo.setPointerCapture(e.pointerId);
  });
  // Decide before native scrolling takes over, then keep the axis until release.
  photo.addEventListener("touchmove", e => {
    if (!swipe) return;
    if (e.touches.length !== 1) { clearSwipe(); return; }
    const finger = e.touches[0];
    if (lockSwipe(finger.clientX - swipe.x, finger.clientY - swipe.y) && e.cancelable) e.preventDefault();
  }, {passive:false});
  photo.addEventListener("pointermove", e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x;
    if (!lockSwipe(dx,e.clientY - swipe.y)) return;
    const next = adjacentStop(dx);
    if (swipe.next !== next.id) {
      swipe.next = next.id;
      photo.style.removeProperty("--preview");
      if (next.image) {
        const drag = swipe;
        const target = scenePhoto(next,true);
        const reveal = () => {
          if (target.ready && swipe === drag && drag.next === next.id)
            photo.style.setProperty("--preview",`url("${target.image.src}")`);
        };
        if (target.ready) reveal();
        else void target.done.then(reveal);
      }
    }
    if (reduceMotion) return;
    const fraction = Math.max(-1,Math.min(1,dx / swipe.width));
    swipe.fraction = fraction;
    trackStop(next.id,fraction);
    photo.toggleAttribute("data-drag",true);
    photo.style.setProperty("--slide",fraction * 83 + "%");
    photo.style.setProperty("--roll",fraction * 6 + "deg");
    photo.style.setProperty("--reveal",String(Math.min(1,Math.abs(fraction)*4)));
  });
  photo.addEventListener("pointerup", e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    // A quick flick can end before the browser delivers its first pointermove.
    const {x,y,start,next,width,locked,fraction} = swipe;
    const delta = e.clientX - x;
    const distance = Math.abs(delta);
    const horizontal = locked || distance > Math.abs(e.clientY - y);
    const threshold = Math.min(48, Math.max(30, width * .12));
    const commit = horizontal && (distance >= threshold ||
      (distance >= 16 && distance / Math.max(1,e.timeStamp-start) >= .25));
    if (commit) {
      suppressTap = true;
      swipeAnimation?.cancel();
    }
    const from = `translateX(${fraction*83}%) rotate(${fraction*6}deg)`;
    const destination = commit ? adjacentStop(delta) : undefined;
    const nextImage = destination?.image && sceneImages.get(destination.image.src);
    if (nextImage?.ready && !reduceMotion && print.childElementCount) {
      departing?.remove();
      const outgoing = print.cloneNode(false) as HTMLElement;
      departing = outgoing;
      outgoing.append(...print.childNodes);
      outgoing.setAttribute("aria-hidden","true");
      outgoing.style.animation = "none";
      // Keep the outgoing print at its own dimensions across portrait/landscape changes.
      outgoing.style.width = print.offsetWidth + "px";
      outgoing.style.height = print.offsetHeight + "px";
      outgoing.style.margin = "auto";
      photo.append(outgoing);
      const exit = outgoing.animate([
        {transform:from,opacity:1},
        {transform:`translateX(${Math.sign(delta)*122}%) rotate(${Math.sign(delta)*8}deg)`,opacity:0}
      ],{duration:245,easing:"cubic-bezier(.18,.7,.26,1)",fill:"forwards"});
      exit.onfinish = () => {
        outgoing.remove();
        if (departing === outgoing) departing = undefined;
      };
    }
    clearSwipe();
    if (destination) selectStop(destination, Math.sign(delta));
    else if (next && !reduceMotion) swipeAnimation = print.animate([{transform:from},{transform:"rotate(-1deg)"}],{duration:180,easing:"ease-out"});
  });
  photo.addEventListener("pointercancel", clearSwipe);
  photo.addEventListener("click", e => {
    if (suppressTap && e.detail) e.preventDefault();
    suppressTap = false;
  });
  function selectStop(city: City, swipeDirection = 0) {
    const request = ++sceneRequest;
    if (currentStop === city.id && print.dataset.state !== "error") {
      photo.removeAttribute("aria-busy");
      prioritisePhoto();
      return;
    }
    const entry = city.image && scenePhoto(city, true);
    if (entry && !entry.ready) {
      photo.setAttribute("aria-busy", "true");
      prioritisePhoto(entry.done);
      void entry.done.then(() => {
        if (request === sceneRequest) showStop(city, swipeDirection, request, entry);
      });
      return;
    }
    prioritisePhoto();
    showStop(city, swipeDirection, request, entry);
  }

  // Commit the caption, link, pin, aspect ratio and image in the same frame.
  function showStop(city: City, swipeDirection: number, request: number, entry?: ReturnType<typeof scenePhoto> | null) {
    photo.removeAttribute("aria-busy");
    const animateStop = !!currentStop && touchScene() && !reduceMotion && framing === 1;
    currentStop = city.id;
    print.style.visibility = "";
    const english = city.id.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
    story.querySelector("strong")!.textContent = english;
    story.querySelector(".caption span")!.textContent = city.title;
    if (animateStop) story.querySelector(".caption")!.animate([
      {opacity:.35,transform:`translateX(${-swipeDirection*6}px)`},
      {opacity:1,transform:"translateX(0)"}
    ],{duration:245,easing:"ease-out"});
    photo.href = city.href;
    photo.setAttribute("aria-label", "进入" + city.title);
    exhibit.querySelectorAll<HTMLButtonElement>("button").forEach(button =>
      button.setAttribute("aria-pressed", String(button.dataset.stop === city.id)));
    if (!city.image || !entry) {
      delete print.dataset.state;
      print.replaceChildren();
      positionStops();
      return;
    }
    const image=entry.image;
    const ratio = String(city.image.ratio);
    photo.style.setProperty("--photo-ratio",ratio);
    story.toggleAttribute("data-portrait",city.image.ratio < 1);
    image.alt = city.image.alt;
    image.style.objectPosition = city.image.position;
    image.fetchPriority = "high";
    if (swipeDirection && !reduceMotion) {
      swipeAnimation = print.animate([
        {transform:"scale(.96) rotate(0deg)"},
        {transform:"scale(1) rotate(-1deg)"}
      ],{duration:245,easing:"cubic-bezier(.2,.75,.2,1)"});
    }
    if (!entry.ready) {
      print.dataset.state = "error";
      print.textContent = "照片加载失败，点击查看城市";
    } else {
      const waiting = !print.childElementCount;
      delete print.dataset.state;
      print.replaceChildren(image);
      if (waiting && !reduceMotion) image.animate([{opacity:.6},{opacity:1}],{duration:140,easing:"ease-out"});
      void warmNeighbours(request,swipeDirection);
    }
    positionStops(animateStop);
    if (!touchScene() && !reduceMotion && framing === 1) route.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:400});
  }
  function populateScene(country: Country) {
    cancelAnimationFrame(routeFrame);
    routeAnchor = undefined;
    clearSwipe();
    departing?.remove();
    swipeAnimation?.cancel();
    sceneCountry = country;
    ++sceneRequest;
    currentStop = "";
    photo.removeAttribute("aria-busy");
    photo.removeAttribute("href");
    photo.removeAttribute("aria-label");
    photo.style.removeProperty("--photo-ratio");
    story.removeAttribute("data-portrait");
    story.querySelector(".caption strong")!.textContent = "";
    story.querySelector(".caption span")!.textContent = "";
    delete print.dataset.state;
    print.style.visibility = "hidden";
    markers.clear();
    stopPoints.length = 0;
    exhibit.querySelector(".markers")!.replaceChildren();
    exhibit.querySelector(".stops")!.replaceChildren();
    print.replaceChildren();
    route.removeAttribute("d");
    exhibit.hidden = !country.cities.length;
    if (exhibit.hidden) return;
    story.toggleAttribute("data-single", country.cities.length === 1);
    story.toggleAttribute("data-same-name", country.cities.length === 1 && country.name === country.cities[0].title);
    story.setAttribute("aria-label", country.name + "旅行照片");
    const title = story.querySelector(".country-title")!;
    title.toggleAttribute("data-long", country.english.length > 15);
    title.querySelector("b")!.textContent = country.english;
    title.querySelector("span")!.textContent = country.name;
    for (const city of country.cities) {
      const { x, y, z } = world.getCoords(city.lat, city.lng, .004);
      stopPoints.push({ id: city.id, surface: new Vector3(x, y, z), x: 0, y: 0 });
      for (const selector of [".markers", ".stops"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.title = city.title;
        button.dataset.stop = city.id;
        button.setAttribute("aria-label",city.title);
        const warm = () => {
          if (city.image && !connection?.saveData) scenePhoto(city,true);
        };
        button.addEventListener("pointerenter",warm);
        button.addEventListener("focus",warm);
        button.onclick = () => selectStop(city);
        exhibit.querySelector(selector)!.append(button);
        if (selector === ".markers") markers.set(city.id, button);
      }
    }
    const first=firstStop(country);
    selectStop(first);
  }
  function flyTo(pov: { lat?: number; lng?: number; altitude?: number }, ms = FLY_MS) {
    const fromFrame = framing;
    const targetFrame = sceneActive() && (!touchScene() || sceneCountry?.cities.length) ? 1 : 0;
    if (targetFrame) verticalFrame = touchScene() && portrait.matches;
    if (targetFrame && sceneCountry) pov = sceneView(sceneCountry);
    if (fromFrame && pov.lat === undefined) {
      const {lat,lng} = world.pointOfView();
      pov = {...pov,lat,lng};
    }
    // Lock camera gestures, but allow Globe.gl to pick desktop countries after landing.
    controls.enableRotate = !targetFrame;
    controls.enablePan = !targetFrame && overviewPan;
    el.inert = !!(targetFrame || fromFrame);
    const inertAfterFlight = !!targetFrame && touchScene();
    if (entered) finishIntro();
    stopZoom();
    stopMouseCoast();
    zoomFloor = selectedCode && pov.altitude !== undefined
      ? Math.max(regionalAltitude, pov.altitude * regionalZoomFactor)
      : regionalAltitude;
    interruptFlight();
    const started = performance.now();
    flightUntil = started + ms;
    deferDetails(ms + 180);
    sampleFlight(ms);
    arrivePostcard(ms);
    if (!ms || pov.lat === undefined || pov.lng === undefined || pov.altitude === undefined) {
      world.pointOfView(pov, ms);
      if (!ms && (targetFrame || fromFrame)) frameGlobe(targetFrame);
      if (!ms) {
        el.inert = inertAfterFlight;
        if (targetFrame && phonePortrait.matches) world.camera().lookAt(0,0,0);
        positionStops();
      }
    } else {
      // Follow the shorter great-circle arc, including across the date line.
      // Choose once per flight to avoid reallocating buffers on every frame.
      beginMotion();
      const position = world.camera().position;
      const origin = position.clone().normalize();
      const startRadius = position.length();
      const end = world.getCoords(pov.lat, pov.lng, pov.altitude);
      const destination = new Vector3(end.x, end.y, end.z);
      const endRadius = destination.length();
      const rotation = new Quaternion().setFromUnitVectors(origin, destination.normalize());
      const partial = new Quaternion();
      const lift = Math.min(115, 60 * origin.angleTo(destination), overviewMaxDistance - Math.max(startRadius, endRadius));
      pendingRotation.theta = pendingRotation.phi = 0;
      advanceFlight = now => {
        const t = Math.min(1, (now - started) / ms);
        const progress = t * t * (3 - 2 * t);
        const radius = startRadius + (endRadius - startRadius) * progress
          + lift * 4 * progress * (1 - progress);
        partial.identity().slerp(rotation, progress);
        position.copy(origin).applyQuaternion(partial).multiplyScalar(radius);
        if (targetFrame || fromFrame) {
          frameGlobe(fromFrame + (targetFrame - fromFrame) * progress, t === 1);
          if (targetFrame && t > .48) {
            world.camera().lookAt(0,0,0);
            positionStops();
          }
          if (t === 1) el.inert = inertAfterFlight;
        }
        if (t === 1) {
          advanceFlight = undefined;
          syncPicking();
          restoreResolution();
          if (now >= detailAfter) deferDetails(100);
          // Present the final camera pose before pausing behind the sheet.
          if (countrySheetOpen()) requestAnimationFrame(() => {
            if (countrySheetOpen() && !advanceFlight) syncGlobeVisibility();
          });
        }
      };
      syncPicking();
    }
    updateTiles();
    return pov;
  }

  // ---- 国家 / 城市的飞行与界面 ----
  const countryViews = new Map<string, CountryView>();
  function viewFor(c: Country) {
    if (!countryViews.has(c.code)) countryViews.set(c.code, calculateView(c));
    return countryViews.get(c.code)!;
  }
  function calculateView(c: Country) {
    if (c.view) return { ...c.view, altitude: Math.max(minCountryAltitude, c.view.altitude) };
    const f = visitedFeatures.find((x) => Number(x.id) === c.numeric);
    if (!f) {
      const lat = c.cities.reduce((s, x) => s + x.lat, 0) / c.cities.length;
      const lng = c.cities.reduce((s, x) => s + x.lng, 0) / c.cities.length;
      return { lat, lng, altitude: 0.6 };
    }
    const [lng, lat] = geoCentroid(f);
    const [[w, s], [e, n]] = geoBounds(f);
    let dLng = e - w;
    if (dLng < 0) dLng += 360; // 跨越 180° 经线（如斐济）
    dLng = Math.min(dLng, 90);
    const size = Math.max(dLng * Math.cos((lat * Math.PI) / 180), n - s);
    return { lat, lng, altitude: Math.min(1.8, Math.max(minCountryAltitude, size / 38)) };
  }

  function stopRotation() {
    clearTimeout(resumeTimer);
    controls.autoRotate = false;
  }
  function syncChips() {
    desktopArrival?.cancel();
    desktopArrival = undefined;
    const active = sceneActive();
    const switching = !!sceneCountry && sceneCountry.code !== selectedCode;
    const selected = countries.find((c) => c.code === selectedCode);
    root.toggleAttribute("data-country-scene",active);
    root.toggleAttribute("data-touch-scene",touchScene());
    root.querySelector<HTMLElement>(".map-actions")!.inert = touchScene();
    tilt.show(touchScene() && !!selected?.cities.length);
    if (touchScene()) setMapInteractive(false);
    exhibit.inert = !active;
    if (active && selected) {
      setCountryDrawer(false);
      populateScene(selected);
      if (switching && !touchScene() && !reduceMotion && !exhibit.hidden) {
        desktopArrival = exhibit.animate([{opacity:0,visibility:"hidden"},{opacity:1,visibility:"visible"}],
          {delay:FLY_MS * .64,duration:480,fill:"backwards",easing:"ease-out"});
      }
    } else {
      sceneCountry = undefined;
      cancelAnimationFrame(routeFrame);
      routeAnchor = undefined;
      ++sceneRequest;
      prioritisePhoto();
      delete print.dataset.state;
      photo.removeAttribute("aria-busy");
      print.replaceChildren();
      clearSwipe();
      currentStop = "";
    }
    const label = root.querySelector<HTMLElement>("[data-drawer-country]")!;
    if (selected || !coarse || reduceMotion) label.textContent = selected?.code ?? "";
    if (selected) drawerToggle?.setAttribute("aria-description", `当前国家：${selected.name}`);
    else drawerToggle?.removeAttribute("aria-description");
    const reset = root.querySelector<HTMLButtonElement>("[data-country-reset]")!;
    reset.hidden = !selected || (selected.cities.length > 0 && !active);
    reset.inert = reset.hidden;
    root
      .querySelectorAll<HTMLElement>("[data-country-btn]")
      .forEach((b) => {
        const active = b.dataset.countryBtn === selectedCode;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
  }
  function showCountry(code: string, atlasDuration = coarse ? 1320 : 1450) {
    const c = countries.find((x) => x.code === code);
    if (!c) return;
    const needsScroll = window.scrollY > 1;
    // Hold the last presented WebGL frame in its compositor layer. Reading
    // pixels back from a cleared WebGL drawing buffer can produce a black frame.
    if (code === "CN" && hasAtlas() && !reduceMotion &&
        !selectedCode && !framing && !advanceFlight) {
      setCountryDrawer(false);
      finishIntro();
      stopZoom();
      stopMouseCoast();
      const {lat,lng} = viewFor(c);
      const {x,y,z} = world.getCoords(lat,lng,0);
      const target = new Vector3(x,y,z);
      const camera = perspective;
      const visible = target.dot(camera.position)>target.lengthSq();
      const screenPoint = target.project(camera);
      const clamp = (v:number) => Math.max(-18,Math.min(18,v));
      root.dispatchEvent(new CustomEvent("atlas-enter",{detail:{
        dx:visible ? clamp(-screenPoint.x*50) : 0,
        dy:visible ? clamp(screenPoint.y*50) : 0
      }}));
      return;
    }
    wakeOverview();
    selectedCode = code;
    syncChips();
    applyPolygonStyle();
    stopRotation();
    if (code === "CN" && hasAtlas()) {
      setCountryDrawer(false);
      flyTo({ ...viewFor(c), altitude: .91 }, reduceMotion ? 0 : atlasDuration);
      root.dispatchEvent(new Event("atlas-enter"));
      return;
    }
    root.dispatchEvent(new Event("atlas-cancel"));
    const destination = flyTo(viewFor(c));
    if (advanceFlight && destination.altitude !== undefined) prepareCountry(c, destination.altitude);
    if (needsScroll) root.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  function showOverview(fromAtlas = false, atlasDuration = 1260) {
    if(!fromAtlas)root.dispatchEvent(new Event("atlas-cancel"));
    selectedCode = null;
    priorityTiles = [];
    priorities.update(world.camera(), [], true);
    syncChips();
    applyPolygonStyle();
    if (fromAtlas && !reduceMotion) {
      const {lat,lng} = world.pointOfView();
      flyTo({lat,lng,altitude:overviewAltitude()}, atlasDuration);
    } else flyTo({ altitude: overviewAltitude() });
    clearTimeout(resumeTimer);
    if (!reduceMotion)
      resumeTimer = setTimeout(
        () => (controls.autoRotate = true),
        FLY_MS + 1500,
      );
  }

  function prepareCountry(country: Country, altitude: number) {
    const view = viewFor(country);
    // The camera points beside the subject to leave space for the photo.
    // Match its actual zoom, but fetch the tiles under the country first.
    const anchor = (["FJ","VA"].includes(country.code) && country.cities[0]) || view;
    const pov = {lat:anchor.lat, lng:anchor.lng, altitude};
    const flight = advanceFlight;
    const plan = priorityTiles = destinationTiles(pov, coarse);
    root.dataset.preloadPriority = country.code;
    if (!tileSourceReady || !plan.length) return;
    const camera = world.camera().clone();
    const position = world.getCoords(pov.lat, pov.lng, pov.altitude);
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    priorities.update(camera, plan, true);
    // Fetch compressed images only. Leave decoding, geometry and GPU work
    // to the settled view and share requests with the normal tile loader.
    let next = 0;
    async function fetchCentre() {
      while (next < plan.length && flight === advanceFlight && !document.hidden &&
        !root.hasAttribute("data-atlas-covered") && !backgroundAbort.signal.aborted) {
        const tile = plan[next++];
        if (imageCache.has(tile)) continue;
        try { await imageCache.load(tile, TILE_URL(tile.x, tile.y, tile.level)); }
        catch { return; } // The settled view can retry after a network failure.
      }
    }
    void fetchCentre();
    if (!coarse) void fetchCentre();
  }

  root.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const countryBtn = e.target.closest<HTMLElement>("[data-country-btn]");
    const resetBtn = e.target.closest("[data-reset]");
    if (countryBtn?.dataset.countryBtn) showCountry(countryBtn.dataset.countryBtn);
    else if (resetBtn) showOverview();
  });
  root.addEventListener("atlas-open", e => showCountry("CN",(e as CustomEvent).detail?.duration));
  root.addEventListener("atlas-reset", e => { if (selectedCode) showOverview(true,(e as CustomEvent).detail?.duration); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !selectedCode || e.defaultPrevented || root.inert) return;
    showOverview();
  });

  // 开场：从远处缓缓推近
  const start = { lat: 24, lng: 68 };
  world.pointOfView({ ...start, altitude: reduceMotion ? overviewAltitude() : 4 }, 0);
  root.dataset.surface = "local";
  root.dataset.introState = "waiting";

  const camera = perspective;
  const baseFov = camera.fov;
  const halfFovTangent = Math.tan(baseFov * Math.PI / 360);
  new ResizeObserver(() => {
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (!width || !height) return;
    viewportWidth = width;
    viewportHeight = height;
    wakeOverview();
    world.width(width).height(height);
    // Keep the same viewing angle along the shorter dimension in portrait.
    camera.fov = width < height
      ? Math.atan(halfFovTangent * height / width) * 360 / Math.PI
      : baseFov;
    camera.updateProjectionMatrix();
    if (framing || phonePortrait.matches || camera.view?.enabled) {
      frameGlobe(framing);
      positionStops();
    }
    // A resize clears the paused canvas. Refresh just the retained frame
    // behind the atlas so the reverse flight never starts with an empty globe.
    if (entered && root.hasAttribute("data-atlas-covered")) {
      renderer.render(globeScene, camera);
    }
  }).observe(el);
  desktop.addEventListener("change", () => {
    if (selectedCode) showCountry(selectedCode);
  });
  portrait.addEventListener("change", () => {
    if (touchScene() && sceneCountry) {
      clearSwipe();
      setCountryDrawer(false);
      flyTo(viewFor(sceneCountry), 0);
    }
  });
  let globeInView = true;
  let resumeFrame = 0;
  function wakeOverview() {
    if (!restingOverview) return;
    restingOverview = false;
    syncGlobeVisibility();
  }
  el.addEventListener("pointerdown", wakeOverview, {capture:true});
  el.addEventListener("pointermove", wakeOverview, {passive:true});
  el.addEventListener("wheel", e => {
    if (e.ctrlKey || e.metaKey) wakeOverview();
  }, {capture:true,passive:true});
  desktop.addEventListener("change", wakeOverview);
  function countrySheetOpen() {
    return coarse && !!countryDrawer?.classList.contains("is-open");
  }
  function syncGlobeVisibility() {
    cancelAnimationFrame(resumeFrame);
    const sheetOpen = countrySheetOpen();
    const covered = root.hasAttribute("data-atlas-covered");
    syncTileRequests();
    // The camera flight advances in the globe's render loop.
    if (globeInView && !covered && (!sheetOpen || advanceFlight) && !restingOverview) {
      if (!firstFrameAfterPause) return;
      // resumeAnimation draws synchronously. Let the compositor receive the
      // return tracks before starting WebGL, then stagger tile uploads.
      resumeFrame = requestAnimationFrame(() => {
        previousRender = 0;
        deferDetails(Math.max(220, detailAfter-performance.now()));
        world.resumeAnimation();
        restoreResolution();
        updateTiles();
      });
    }
    else {
      firstFrameAfterPause = true;
      world.pauseAnimation();
      if(!sheetOpen)setMapInteractive(false);
    }
  }
  root.addEventListener("country-sheet-change",syncGlobeVisibility);
  root.addEventListener("atlas-visibility",()=>{
    // Sustained sub-8fps rendering: retain the exact overview until interaction.
    if (root.hasAttribute("data-atlas-covered")) {
      restingOverview = stalledFrames >= 2 && !selectedCode && !advanceFlight &&
        !framing && !zooming && !interacting && !mouseCoasting && introComplete;
    }
    syncGlobeVisibility();
  });
  new IntersectionObserver(([entry]) => {
    globeInView = entry.isIntersecting;
    syncGlobeVisibility();
  }).observe(el);

  function finishIntro(interrupted = true) {
    if (introComplete || !entered) return;
    clearTimeout(introTimer);
    world.pointOfView(interrupted ? world.pointOfView() : { ...start, altitude: overviewAltitude() }, 0);
    introComplete = true;
    controls.maxDistance = overviewMaxDistance;
    controls.autoRotate = !reduceMotion && !selectedCode;
    root.dataset.introState = "complete";
    // A selected destination's flight can keep the background queue paused.
    setTimeout(() => { void startBackground(); }, 500);
    if (!connection?.saveData && !["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) {
      void warmCountries();
    }
  }
  async function warmCountries() {
    // Keep speculative downloads behind user selections and the initial map.
    for (const country of countries) {
      const city = firstStop(country);
      if (!city?.image) continue;
      if (!await waitForPreloadIdle(backgroundAbort.signal, () => document.hidden)) return;
      if (sceneCountry) return;
      await scenePhoto(city).done;
    }
  }
  function enterHome() {
    if (entered) return;
    useGlobeSpherePicking(globeScene, material, world.getGlobeRadius());
    entered = true;
    if(globeInView)world.resumeAnimation();
    tileSourceReady = true;
    controls.enabled = true;
    controls.autoRotate = false;
    if (drawerToggle) drawerToggle.disabled = false;
    if (mapMode) mapMode.disabled = false;
    loadingEl?.remove();
    root.dataset.homeReady = "true";
    revealHome();
    if (import.meta.env.DEV && new URLSearchParams(location.search).has("globe-perf")) {
      void import("./globePerformance").then(({ installGlobePerformance }) => {
        recordTileWork = installGlobePerformance(renderer,
          () => mouseDragging ? "拖动"
            : zooming && zoomInput === "wheel" && performance.now() - lastZoomStepAt < 85 ? "滚轮" : null,
          () => [overview, satellite]);
      });
    }
    // Two frames ensure the cover is gone before the camera starts moving.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (introComplete) return; // A user action already took over the camera.
      const duration = reduceMotion ? 0 : 2200;
      root.dataset.introState = "playing";
      deferDetails(duration + 180);
      world.pointOfView({ ...start, altitude: overviewAltitude() }, duration);
      introTimer = setTimeout(() => finishIntro(false), duration + 200);
    }));
  }
  if (loadingTitle) loadingTitle.textContent = "Preparing the globe";
  loadStage("Preparing the globe…");
  let backgroundStarted = false;
  async function startBackground() {
    if (backgroundStarted || !entered || !introComplete) return;
    // Keep foreground tiles available even when speculative downloads are disabled.
    if (connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) return;
    backgroundStarted = true;
    if (!await waitForPreloadIdle(backgroundAbort.signal, pauseBackground)) return;
    await imageCache.open();
    if (!await waitForPreloadIdle(backgroundAbort.signal, pauseBackground)) return;
    root.dataset.preloadState = "background";
    try {
      const overviewPlan = overviewTilePlan(overviewLevel);
      const plans = [...overviewPlan];
      for (const country of countries) {
        if(country.code==="CN" && hasAtlas())continue;
        if (!await waitForPreloadIdle(backgroundAbort.signal, pauseBackground)) return;
        plans.push(...countryTilePlan(viewFor(country), perspective, coarse));
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const result = await imageCache.preload(plans, ({ x, y, level }) => TILE_URL(x, y, level), progress => {
        root.dataset.preloadedTiles = String(imageCache.size);
        root.dataset.preloadTotal = String(progress.total);
        root.dataset.preloadDone = String(progress.done);
        root.dataset.preloadBytes = String(progress.bytes);
      }, backgroundAbort.signal, coarse ? 1 : 2, { paused: pauseBackground, priority: () => priorityTiles, score: tile => priorities.rank(tile) });
      root.dataset.preloadState = result.complete ? "ready" : "partial";
    } catch (err) {
      root.dataset.preloadState = "partial";
      console.info("[globe] Background imagery preload paused", err);
    }
  }

  loadStage("Preparing maps and city photographs…");
  await prepareEntry();
  // Let ResizeObserver apply the portrait projection before the first draw.
  // A resize after resumeAnimation would clear the newly revealed canvas.
  if (coarse) {
    await paintLoading();
    enterHome();
    return;
  }
  try {
    loadStage("Preparing the map for display…");
    await paintLoading();
    renderer.initTexture(dayTexture);
    loadStage("Finishing the globe lighting…");
    await paintLoading();
    let shaderDeadline: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        renderer.compileAsync(world.scene(), world.camera()),
        new Promise(resolve => { shaderDeadline = setTimeout(resolve, 2000); }),
      ]);
    } catch (err) { console.info("[globe] Shader warmup deferred", err); }
    finally { clearTimeout(shaderDeadline); }
    loadStage("Ready to explore");
  } finally {
    await paintLoading();
    enterHome();
  }
}

export async function startWorld(prepareEntry: () => Promise<unknown>) {
  if (root) await init(root, prepareEntry);
}

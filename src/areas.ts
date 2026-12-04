// Jakarta atlas areas and places handlers.
// Curated places, districts, nearest-place queries, and PMTiles pointer.

import type { Env } from './index.js';
import { ATLAS_VERSION, CITY_BBOX, RAIN_POINTS, distanceKm, loadWeatherPoints, loadAirPoints, jsonResponse } from './index.js';

interface CityArea {
  id: string;
  name: string;
  indonesian: string;
  category: string;
  chapter: string;
  description: string;
  center: [number, number];
  zoom: number;
  pitch?: number;
  bearing?: number;
  tags?: string[];
}

interface CityAreasDoc {
  name: string;
  version: string;
  license: string;
  projection: string;
  areas: CityArea[];
  categories: Record<string, string>;
}

const PMTILES_PATH = "/jakarta-buildings.pmtiles";
const PMTILES_R2_KEY = "buildings/jakarta-v1.pmtiles";

let areasCache: CityAreasDoc | null = null;

async function loadAreas(env: Env, request: Request): Promise<CityAreasDoc | null> {
  if (areasCache) return areasCache;
  const url = new URL("/jakarta-areas.json", request.url);
  const res = await env.ASSETS.fetch(new Request(url.toString(), request));
  if (!res.ok) return null;
  const doc = (await res.json()) as CityAreasDoc;
  if (Array.isArray(doc?.areas) && doc.areas.length > 0) {
    areasCache = doc;
    return areasCache;
  }
  return null;
}

function parseBbox(text: string): [number, number, number, number] | null {
  const values = text.split(",");
  if (values.length !== 4 || values.some((v) => !v.trim())) return null;
  const parts = values.map(Number);
  if (!parts.every(Number.isFinite)) return null;
  const [w, south, e, n] = parts;
  if (w >= e || south >= n || w < -180 || e > 180 || south < -90 || n > 90) return null;
  return parts as [number, number, number, number];
}

function parseCityLngLat(request: Request): { lng: number; lat: number } | Response {
  const url = new URL(request.url);
  const lngText = url.searchParams.get("lng")?.trim();
  const latText = url.searchParams.get("lat")?.trim();
  const lng = lngText ? Number(lngText) : NaN;
  const lat = latText ? Number(latText) : NaN;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return new Response(
      JSON.stringify({
        error: "invalid_coordinates",
        message: "Pass ?lng=&lat= as WGS84 decimals (Jakarta ≈ 106.83, -6.20).",
      }),
      { status: 400, headers: { "content-type": "application/json; charset=utf-8" } },
    );
  }
  if (
    lng < CITY_BBOX.minLon || lng > CITY_BBOX.maxLon ||
    lat < CITY_BBOX.minLat || lat > CITY_BBOX.maxLat
  ) {
    return new Response(
      JSON.stringify({
        error: "out_of_jakarta_bbox",
        message: "Coordinates fall outside the Jakarta bbox used by this atlas.",
        lng,
        lat,
      }),
      { status: 400, headers: { "content-type": "application/json; charset=utf-8" } },
    );
  }
  return { lng, lat };
}



export async function handleAreas(request: Request, env: Env): Promise<Response> {
  const doc = await loadAreas(env, request);
  if (!doc) {
    return jsonResponse({ error: "areas_unavailable" }, { status: 503 });
  }
  const url = new URL(request.url);
  const bboxParam = url.searchParams.get("bbox");
  const category = url.searchParams.get("category");
  let areas = doc.areas;
  if (category) areas = areas.filter((a) => a.category === category);
  if (bboxParam !== null) {
    const parts = parseBbox(bboxParam);
    if (!parts) return jsonResponse({ error: "invalid_bbox", message: "Use west,south,east,north with increasing WGS84 bounds." }, { status: 400 });
    const [w, south, e, n] = parts;
    areas = areas.filter((a) => a.center[0] >= w && a.center[0] <= e && a.center[1] >= south && a.center[1] <= n);
  }
  return jsonResponse({
    tool: "atlas.areas",
    version: ATLAS_VERSION,
    count: areas.length,
    areas,
    categories: doc.categories,
    source: "jakarta-3d-atlas/jakarta-areas.json",
  });
}

export async function handleDistricts(): Promise<Response> {
  const districts = [
    { id: "pusat", nameEn: "Central Jakarta", nameId: "Jakarta Pusat", centroid: [106.8340, -6.1820] },
    { id: "utara", nameEn: "North Jakarta", nameId: "Jakarta Utara", centroid: [106.8650, -6.1300] },
    { id: "barat", nameEn: "West Jakarta", nameId: "Jakarta Barat", centroid: [106.7600, -6.1700] },
    { id: "selatan", nameEn: "South Jakarta", nameId: "Jakarta Selatan", centroid: [106.8100, -6.2700] },
    { id: "timur", nameEn: "East Jakarta", nameId: "Jakarta Timur", centroid: [106.9000, -6.2300] },
  ];
  return jsonResponse({
    tool: "atlas.districts",
    version: ATLAS_VERSION,
    count: districts.length,
    districts,
    source: {
      name: "curated static list in the worker",
      tier: "unverified-reference",
      observedAt: null,
      note: "The five mainland kota administrasi of DKI Jakarta with approximate centroids. Not boundaries; Kepulauan Seribu is outside the atlas bbox.",
    },
  });
}

export async function handleAtThisPoint(request: Request, env: Env): Promise<Response> {
  const parsed = parseCityLngLat(request);
  if (parsed instanceof Response) return parsed;
  const { lng, lat } = parsed;
  const doc = await loadAreas(env, request);
  let nearest: CityArea | null = null;
  let best = Infinity;
  for (const a of doc?.areas ?? []) {
    if (a.category === "city-scale") continue;
    const d = distanceKm(lat, lng, a.center[1], a.center[0]);
    if (d < best) { best = d; nearest = a; }
  }
  const [weather, air] = await Promise.all([loadWeatherPoints(), loadAirPoints()]);
  let sample = -1, sampleKm = Infinity;
  RAIN_POINTS.forEach((p, i) => {
    const d = distanceKm(lat, lng, p.lat, p.lng);
    if (d < sampleKm) { sampleKm = d; sample = i; }
  });
  const point = weather.points[sample];
  const { forecast: _forecast, ...current } = point ?? {};
  return jsonResponse({
    tool: "atlas.at-this-point",
    version: ATLAS_VERSION,
    query: { lng, lat },
    nearestArea: nearest ? { id: nearest.id, name: nearest.name, indonesian: nearest.indonesian, distanceKm: Math.round(best * 10) / 10 } : null,
    nearestModelSample: point ? {
      ...current,
      distanceKm: Math.round(sampleKm * 10) / 10,
      air: air.points[sample] ?? null,
      note: "Weather and air values are model output at the nearest of five sample points, not a measurement at the queried location.",
    } : null,
    fetchedAt: new Date().toISOString(),
  });
}

export async function handleBuildings(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const bboxParam = url.searchParams.get("bbox");
  if (bboxParam !== null && !parseBbox(bboxParam)) return jsonResponse({ error: "invalid_bbox" }, { status: 400 });
  const head = await env.JAKARTA_TILES.head(PMTILES_R2_KEY).catch(() => null);
  return jsonResponse({
    tool: "atlas.buildings",
    version: ATLAS_VERSION,
    bbox: bboxParam,
    pointer: {
      pmtiles: PMTILES_PATH,
      r2Key: PMTILES_R2_KEY,
      sizeMb: head ? head.size / (1024 * 1024) : null,
    },
    note: "Honest pointer: there is no server-side bbox query. Load the PMTiles in MapLibre via the pmtiles:// protocol and filter client-side.",
  });
}
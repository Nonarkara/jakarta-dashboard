// Shared constants for Jakarta atlas handlers.

// Five model sample points, one per mainland kota administrasi. Planning
// locations for weather models, not rain gauges or district averages.
export const RAIN_POINTS = [
  { id: "pusat", name: "Central Jakarta", name_id: "Jakarta Pusat", lat: -6.18, lng: 106.83 },
  { id: "utara", name: "North Jakarta", name_id: "Jakarta Utara", lat: -6.12, lng: 106.88 },
  { id: "barat", name: "West Jakarta", name_id: "Jakarta Barat", lat: -6.17, lng: 106.75 },
  { id: "selatan", name: "South Jakarta", name_id: "Jakarta Selatan", lat: -6.27, lng: 106.81 },
  { id: "timur", name: "East Jakarta", name_id: "Jakarta Timur", lat: -6.23, lng: 106.90 },
];

// Public Earth-observation products. Fixed providers and bounded requests, never a user-supplied proxy URL.
export const GIBS_BASE = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
export const ENV_PRODUCTS = [
  { id: "surface-water", layer: "MODIS_Combined_Flood_3-Day", maxzoom: 9, resolution: "250 m", units: "classification", legend: "MODIS_Flood", tier: "satellite-observation" },
  { id: "aerosol", layer: "MODIS_Terra_Aerosol", maxzoom: 6, resolution: "10 km", units: "AOD (unitless)", legend: "MODIS_VIIRS_AOD", tier: "satellite-observation" },
  { id: "satellite-rain", layer: "IMERG_Precipitation_Rate", maxzoom: 6, resolution: "0.1°", units: "mm/h", legend: "GPM_Precipitation_Rate", tier: "satellite-estimate" },
  { id: "himawari", layer: "Himawari_AHI_Band13_Clean_Infrared", maxzoom: 6, resolution: "2 km", units: "K", legend: "Clean_Longwave_Infrared_Window_Band", tier: "satellite-observation" },
  { id: "true-colour", layer: "VIIRS_NOAA20_CorrectedReflectance_TrueColor", maxzoom: 9, ext: "jpg", resolution: "375 m", units: "visible imagery", legend: null, tier: "satellite-observation" },
  { id: "night-lights", layer: "VIIRS_NOAA20_GapFilled_BRDF_Corrected_DayNightBand_Radiance", maxzoom: 8, resolution: "750 m sensor / 500 m imagery", units: "nW/(cm² sr), log10 visualization", legend: "VIIRS_DayNightBand_At_Sensor_Radiance", tier: "satellite-corrected-gap-filled", documentation: "https://doi.org/10.5067/VIIRS/VJ146A2_NRT.002" },
  { id: "aerosol-viirs", layer: "VIIRS_NOAA20_AOD_Deep_Blue_Land_Ocean", maxzoom: 6, resolution: "6 km retrieval / 2 km imagery", units: "AOD (unitless)", legend: "MODIS_VIIRS_AOD", tier: "satellite-observation", documentation: "https://cmr.earthdata.nasa.gov/search/concepts/C2600305692-LAADS.html" },
  { id: "aerosol-index", layer: "OMPS_NOAA20_NadirMapper_AerosolIndex_380", maxzoom: 6, resolution: "12 × 17 km at nadir", units: "UV aerosol index (unitless)", legend: "OMPS_Aerosol_Index", tier: "satellite-observation", documentation: "https://cmr.earthdata.nasa.gov/search/concepts/C3307847314-OMINRT.html" },
  { id: "night-lights-2016", layer: "VIIRS_Night_Lights", maxzoom: 8, resolution: "500 m imagery", units: "visual annual composite", legend: null, tier: "satellite-historical-composite", documentation: "https://earthobservatory.nasa.gov/features/NightLights" },
  { id: "ndvi", layer: "VIIRS_NOAA20_NDVI_8Day", maxzoom: 8, dateWindow: 60, resolution: "~450 m", units: "NDVI (unitless index)", legend: "MODIS_NDVI", tier: "satellite-observation", documentation: "https://nasa-gibs.github.io/gibs-api-docs/available-visualizations/" },
];

// A coarse wind sample over the same rectangle. These are REQUEST positions only:
// Open-Meteo snaps each one to its own model cell and returns the cell, so the
// response reports the cells the provider actually returned, deduplicated. The
// count can therefore be smaller than this list, and that number is shown rather
// than padded.
export const WIND_SAMPLE_POINTS = [
  { lat: -6.12, lng: 106.72 }, { lat: -6.12, lng: 106.82 }, { lat: -6.12, lng: 106.92 },
  { lat: -6.19, lng: 106.72 }, { lat: -6.19, lng: 106.82 }, { lat: -6.19, lng: 106.92 },
  { lat: -6.26, lng: 106.72 }, { lat: -6.26, lng: 106.82 }, { lat: -6.26, lng: 106.92 },
  { lat: -6.33, lng: 106.77 }, { lat: -6.33, lng: 106.87 },
];
export const WIND_FIELD_MAX_CELLS = 12;

// NASA FIRMS NOAA-20 VIIRS 375 m active fire detections, last 24 h, keyless
// regional CSV. Satellite thermal anomalies, not confirmed fires.
export const FIRMS_URL = "https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_SouthEast_Asia_24h.csv";
export const FIRMS_HEADER = "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight";
export const HAZE_BBOX = { west: 94, south: -9, east: 120, north: 7 }; // Sumatra, Java, Kalimantan

// City centre for storm distance calculations
export const CITY_CENTRE = { lat: -6.1754, lng: 106.8272 }; // Monas

// DKI Jakarta mainland and its immediate edge. Kepulauan Seribu is outside.
export const CITY_BBOX = {
  minLat: -6.40,
  maxLat: -6.08,
  minLon: 106.65,
  maxLon: 107.00,
} as const;
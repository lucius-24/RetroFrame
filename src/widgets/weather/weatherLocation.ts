export interface AutoLocation {
  city: string;
  lat: number;
  lon: number;
  source: "device" | "ip" | "manual";
  savedAt: number;
}

interface IpLocationResponse {
  success: boolean;
  city?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
}

const LOCATION_CACHE_KEY = "retroframe_weather_location_v1";
const AUTO_LOCATION_TTL_MS = 6 * 60 * 60 * 1000;
let autoLocationRequest: Promise<AutoLocation> | null = null;

export function readCachedLocation(): AutoLocation | null {
  try {
    const cached = JSON.parse(
      localStorage.getItem(LOCATION_CACHE_KEY) || "null",
    ) as AutoLocation | null;
    if (!cached || !Number.isFinite(cached.lat) || !Number.isFinite(cached.lon)) return null;
    if (
      cached.source !== "manual" &&
      (!Number.isFinite(cached.savedAt) || Date.now() - cached.savedAt > AUTO_LOCATION_TTL_MS)
    )
      return null;
    return cached;
  } catch {
    return null;
  }
}

export function cacheLocation(location: AutoLocation) {
  try {
    localStorage.setItem(LOCATION_CACHE_KEY, JSON.stringify(location));
  } catch {
    // Storage is optional in embedded/preview runtimes.
  }
}

function locateFromDevice(): Promise<AutoLocation> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          city: "当前位置",
          lat: coords.latitude,
          lon: coords.longitude,
          source: "device",
          savedAt: Date.now(),
        }),
      reject,
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 30 * 60 * 1000 },
    );
  });
}

async function locateFromIp(): Promise<AutoLocation> {
  const response = await fetch("https://ipwho.is/?lang=zh");
  if (!response.ok) throw new Error(`IP location failed: ${response.status}`);
  const data = (await response.json()) as IpLocationResponse;
  if (!data.success || !Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) {
    throw new Error("IP location returned invalid coordinates");
  }
  return {
    city: data.city || data.region || "当前位置",
    lat: data.latitude!,
    lon: data.longitude!,
    source: "ip",
    savedAt: Date.now(),
  };
}

export function getAutoLocation(): Promise<AutoLocation> {
  const cached = readCachedLocation();
  if (cached) return Promise.resolve(cached);
  if (!autoLocationRequest) {
    autoLocationRequest = locateFromDevice()
      .catch(locateFromIp)
      .then((location) => {
        cacheLocation(location);
        return location;
      })
      .finally(() => {
        autoLocationRequest = null;
      });
  }
  return autoLocationRequest;
}

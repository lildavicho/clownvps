import axios from 'axios';

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

// Coordenadas de la tienda - ⚠️ CAMBIA a las coordenadas reales de tu tienda
const STORE_COORDS = {
  lat: parseFloat(process.env.STORE_LAT || '-0.1807'),
  lon: parseFloat(process.env.STORE_LON || '-78.4678')
};

interface ShippingResult {
  distance_km: number;
  cost: number;
  estimated_time: string;
  address?: string;
  within_range: boolean;
}

interface GeocodeResult {
  lat: number;
  lon: number;
}

interface GoogleGeocodeResponse {
  status: string;
  results: Array<{
    geometry: {
      location: {
        lat: number;
        lng: number;
      };
    };
  }>;
}

interface GoogleDistanceMatrixResponse {
  status: string;
  rows: Array<{
    elements: Array<{
      status: string;
      distance: {
        value: number;
        text: string;
      };
      duration: {
        value: number;
        text: string;
      };
    }>;
  }>;
}

// Convertir dirección de texto a coordenadas
async function geocodeAddress(address: string): Promise<GeocodeResult> {
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error('Google Maps API no está configurada. Por favor envía tu ubicación GPS.');
  }

  try {
    const response = await axios.get<GoogleGeocodeResponse>(
      'https://maps.googleapis.com/maps/api/geocode/json',
      {
        params: {
          address: `${address}, Quito, Ecuador`,
          key: GOOGLE_MAPS_API_KEY
        }
      }
    );

    if (response.data.status !== 'OK' || !response.data.results.length) {
      throw new Error('No se pudo encontrar la dirección. Por favor verifica que esté correcta.');
    }

    const location = response.data.results[0].geometry.location;
    return { lat: location.lat, lon: location.lng };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    console.error('Geocoding error:', message);
    throw new Error('No pude encontrar esa dirección. ¿Puedes enviar tu ubicación por GPS? 📍');
  }
}

// Calcular distancia REAL con Google Distance Matrix
async function calculateRealDistance(
  originLat: number,
  originLon: number,
  destLat: number,
  destLon: number
): Promise<number> {
  if (!GOOGLE_MAPS_API_KEY) {
    // Fallback a distancia en línea recta (Haversine)
    return calculateHaversineDistance(originLat, originLon, destLat, destLon);
  }

  try {
    const response = await axios.get<GoogleDistanceMatrixResponse>(
      'https://maps.googleapis.com/maps/api/distancematrix/json',
      {
        params: {
          origins: `${originLat},${originLon}`,
          destinations: `${destLat},${destLon}`,
          key: GOOGLE_MAPS_API_KEY,
          units: 'metric'
        }
      }
    );

    if (response.data.status !== 'OK') {
      throw new Error('No se pudo calcular la distancia');
    }

    const element = response.data.rows[0].elements[0];

    if (element.status !== 'OK') {
      throw new Error('La ubicación está fuera del área de cobertura');
    }

    const distanceInMeters = element.distance.value;
    return distanceInMeters / 1000; // Convertir a km
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    console.error('Distance calculation error:', message);
    // Fallback a Haversine si falla la API
    return calculateHaversineDistance(originLat, originLon, destLat, destLon);
  }
}

// Fórmula de Haversine para distancia en línea recta
function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Radio de la Tierra en km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return deg * (Math.PI / 180);
}

// Calcular costo de envío (acepta coordenadas o dirección de texto)
export async function calculateShipping(
  input: string | { lat: number; lon: number }
): Promise<ShippingResult> {
  let destCoords: GeocodeResult;
  let addressText: string | undefined;

  // Si es texto (dirección), geocodificar
  if (typeof input === 'string') {
    destCoords = await geocodeAddress(input);
    addressText = input;
  } else {
    // Si son coordenadas GPS
    destCoords = { lat: input.lat, lon: input.lon };
  }

  // Calcular distancia real usando Google Distance Matrix (o Haversine como fallback)
  const distance = await calculateRealDistance(
    STORE_COORDS.lat,
    STORE_COORDS.lon,
    destCoords.lat,
    destCoords.lon
  );

  // Validar rango de envío
  if (distance > 20) {
    return {
      distance_km: parseFloat(distance.toFixed(2)),
      cost: 0,
      estimated_time: 'N/A',
      address: addressText,
      within_range: false
    };
  }

  // Calcular costo: $1.75 base (0-1km) + $0.25 por cada km adicional
  const cost = distance <= 1
    ? 1.75
    : 1.75 + ((distance - 1) * 0.25);

  // Estimar tiempo de entrega
  let estimatedTime: string;
  if (distance < 5) {
    estimatedTime = '30-45 minutos';
  } else if (distance < 10) {
    estimatedTime = '45-60 minutos';
  } else {
    estimatedTime = '60-90 minutos';
  }

  return {
    distance_km: parseFloat(distance.toFixed(2)),
    cost: parseFloat(cost.toFixed(2)),
    estimated_time: estimatedTime,
    address: addressText,
    within_range: true
  };
}

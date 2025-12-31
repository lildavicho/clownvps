import axios from 'axios';

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;
const STORE_COORDS = { lat: -0.1807, lon: -78.4678 }; // ⚠️ CAMBIA a las coordenadas de tu tienda

interface ShippingResult {
  distance_km: number;
  cost: number;
  estimated_time: string;
  address?: string;
}

// Convertir dirección de texto a coordenadas
async function geocodeAddress(address: string): Promise<{ lat: number; lon: number }> {
  try {
    const response = await axios.get(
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
  } catch (error: any) {
    console.error('Geocoding error:', error);
    throw new Error('No pude encontrar esa dirección. ¿Puedes enviar tu ubicación por GPS?');
  }
}

// Calcular distancia REAL con Google Distance Matrix
async function calculateRealDistance(
  originLat: number,
  originLon: number,
  destLat: number,
  destLon: number
): Promise<number> {
  try {
    const response = await axios.get(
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
  } catch (error: any) {
    console.error('Distance calculation error:', error);
    throw new Error('No pude calcular la distancia. ¿Puedes verificar la dirección?');
  }
}

// Calcular costo de envío (acepta coordenadas o dirección de texto)
export async function calculateShipping(
  input: string | { lat: number; lon: number }
): Promise<ShippingResult> {
  let destCoords: { lat: number; lon: number };
  let addressText: string | undefined;

  // Si es texto (dirección), geocodificar
  if (typeof input === 'string') {
    destCoords = await geocodeAddress(input);
    addressText = input;
  } else {
    // Si son coordenadas GPS
    destCoords = input;
  }

  // Calcular distancia real usando Google Distance Matrix
  const distance = await calculateRealDistance(
    STORE_COORDS.lat,
    STORE_COORDS.lon,
    destCoords.lat,
    destCoords.lon
  );

  // Validar rango de envío
  if (distance > 20) {
    throw new Error('Lo siento, solo hacemos envíos hasta 20km de distancia 😔');
  }

  // Calcular costo: $1.75 base (0-1km) + $0.25 por cada km adicional
  const cost = distance <= 1
    ? 1.75
    : 1.75 + ((distance - 1) * 0.25);

  // Estimar tiempo de entrega
  const estimatedTime = distance < 5
    ? '30-45 minutos'
    : distance < 10
      ? '45-60 minutos'
      : '60-90 minutos';

  return {
    distance_km: parseFloat(distance.toFixed(2)),
    cost: parseFloat(cost.toFixed(2)),
    estimated_time: estimatedTime,
    address: addressText
  };
}

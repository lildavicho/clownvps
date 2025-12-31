/**
 * Shipping Service
 * Calculates delivery cost based on distance
 */

import { ShippingInfo } from '../types/index.js';

// Store coordinates (Quito, Ecuador - configurable via env)
const STORE_COORDS = {
  lat: parseFloat(process.env.STORE_LAT || '-0.1807'),
  lon: parseFloat(process.env.STORE_LON || '-78.4678'),
};

// Pricing configuration
const BASE_COST = 1.75;  // First km
const COST_PER_KM = 0.25;  // Additional km
const MAX_DISTANCE_KM = 20;

/**
 * Calculate distance between two coordinates using Haversine formula
 */
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 100) / 100; // Round to 2 decimals
}

function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Calculate shipping cost for a given location
 */
export async function calculate(lat: number, lon: number): Promise<ShippingInfo> {
  const distance = calculateDistance(STORE_COORDS.lat, STORE_COORDS.lon, lat, lon);

  console.log(`[Shipping] Distance from store: ${distance}km`);

  if (distance > MAX_DISTANCE_KM) {
    return {
      distance_km: distance,
      cost: 0,
      estimated_time: 'N/A',
      within_range: false,
    };
  }

  // Calculate cost
  // 0-1km = $1.75 base
  // Each additional km = $0.25
  let cost: number;
  if (distance <= 1) {
    cost = BASE_COST;
  } else {
    cost = BASE_COST + ((distance - 1) * COST_PER_KM);
  }

  // Round cost to 2 decimals
  cost = Math.round(cost * 100) / 100;

  // Estimate delivery time based on distance
  let estimatedTime: string;
  if (distance <= 5) {
    estimatedTime = '30-45 minutos';
  } else if (distance <= 10) {
    estimatedTime = '45-60 minutos';
  } else {
    estimatedTime = '60-90 minutos';
  }

  return {
    distance_km: distance,
    cost,
    estimated_time: estimatedTime,
    within_range: true,
  };
}

/**
 * Validate if location is within delivery range
 */
export function isWithinRange(lat: number, lon: number): boolean {
  const distance = calculateDistance(STORE_COORDS.lat, STORE_COORDS.lon, lat, lon);
  return distance <= MAX_DISTANCE_KM;
}

export const shippingService = {
  calculate,
  isWithinRange,
  calculateDistance,
};

export default shippingService;

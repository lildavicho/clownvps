import { z } from "zod";
import { config } from "../config.js";

export type ShippingQuote = {
  distance_km: number;
  cost: number;
  address_estimate: string;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

const coordsSchema = z.object({
  lat: z.number().finite(),
  lon: z.number().finite(),
});

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const calculateShipping = async (lat: number, lon: number): Promise<ShippingQuote> => {
  const parsed = coordsSchema.safeParse({ lat, lon });
  if (!parsed.success) {
    throw new Error("lat/lon inválidos");
  }

  const distanceKm = haversineKm(config.storeLat, config.storeLon, parsed.data.lat, parsed.data.lon);
  const distance_km = round2(distanceKm);

  const MAX_KM = 20;
  if (distanceKm > MAX_KM) {
    throw new Error(`Envío fuera de cobertura (máximo ${MAX_KM}km)`);
  }

  const BASE = 1.75;
  const PER_KM = 0.25;
  const costRaw = distanceKm <= 1 ? BASE : BASE + (distanceKm - 1) * PER_KM;
  const cost = round2(costRaw);

  return {
    distance_km,
    cost,
    address_estimate: `Aprox. ${distance_km}km desde la tienda (coords: ${round2(lat)}, ${round2(lon)}).`,
  };
};


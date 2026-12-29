import axios from "axios";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";

export const fetchCorridors = async () => {
  const { data } = await axios.get(`${API_BASE}/corridors`);
  return data.corridors;
};

export const fetchRiskMap = async (corridor = "NH-3") => {
  const { data } = await axios.get(`${API_BASE}/risk-map`, {
    params: { corridor },
  });
  return data;
};

export const fetchRouteRisk = async ({ origin, destination, corridor = null }) => {
  const { data } = await axios.post(`${API_BASE}/route-risk`, {
    origin,
    destination,
    corridor,
    simulate_monsoon: false,
  });
  return data;
};

export const fetchWeatherXAI = async (lat, lon, locationName) => {
  const { data } = await axios.get(`${API_BASE}/weather-xai`, {
    params: { lat, lon, location_name: locationName },
  });
  return data;
};

export const verifyAdminKey = async (adminKey) => {
  const { data } = await axios.post(
    `${API_BASE}/admin/verify`,
    {},
    { headers: { "X-Admin-Key": adminKey } }
  );
  return data;
};

export const createAlert = async (payload, adminKey) => {
  const { data } = await axios.post(`${API_BASE}/alerts`, payload, {
    headers: { "X-Admin-Key": adminKey },
  });
  return data;
};

export const resolveAlert = async (alertId, adminKey) => {
  const { data } = await axios.patch(
    `${API_BASE}/alerts/${alertId}/resolve`,
    {},
    { headers: { "X-Admin-Key": adminKey } }
  );
  return data;
};

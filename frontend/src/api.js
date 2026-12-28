import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

export const fetchRiskMap = (corridor = "NH-3") =>
  api.get(`/risk-map?corridor=${corridor}`).then((res) => res.data);

export const fetchRouteRisk = (origin = "Shimla", destination = "Manali", simulateMonsoon = false) =>
  api
    .post("/route-risk", {
      origin,
      destination,
      simulate_monsoon: simulateMonsoon,
    })
    .then((res) => res.data);

export const fetchWeatherXAI = () =>
  api.get("/weather-xai").then((res) => res.data);

export const createAlert = (payload) =>
  api.post("/alerts", payload).then((res) => res.data);

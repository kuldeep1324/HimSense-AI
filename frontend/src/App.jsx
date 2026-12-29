import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CloudRain,
  Mountain,
  Navigation,
  Search,
  ShieldAlert,
  LayoutGrid,
  Sparkles,
  CheckCircle2,
  Thermometer,
  Droplets,
  Wind,
  MapPin,
} from "lucide-react";
import { fetchCorridors, fetchRiskMap, fetchRouteRisk, fetchWeatherXAI } from "./api";
import RiskMap from "./components/RiskMap";
import AlertModal from "./components/AlertModal";

const REGIONS = ["Himachal Pradesh", "Uttarakhand", "J&K & Ladakh", "Sikkim / NE"];

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [corridors, setCorridors] = useState([]);
  const [selectedRegion, setSelectedRegion] = useState("Himachal Pradesh");
  const [selectedCorridor, setSelectedCorridor] = useState("NH-3");
  const [fromInput, setFromInput] = useState("Shimla");
  const [toInput, setToInput] = useState("Manali");

  const [routeData, setRouteData] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [weatherXai, setWeatherXai] = useState(null);
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const loadRoute = async ({ origin, destination, corridor }) => {
    setLoading(true);
    setError("");
    try {
      const [riskMap, routeRisk] = await Promise.all([
        fetchRiskMap(corridor || "ALL"),
        fetchRouteRisk({ origin, destination, corridor }),
      ]);
      setMapData(riskMap);
      setRouteData(routeRisk);

      if (routeRisk.segments?.length) {
        const highest = [...routeRisk.segments].sort((a, b) => b.risk_score - a.risk_score)[0];
        setSelectedSegment(highest);
      }

      if (routeRisk.midpoint) {
        const weather = await fetchWeatherXAI(
          routeRisk.midpoint.lat,
          routeRisk.midpoint.lon,
          routeRisk.midpoint.name
        );
        setWeatherXai(weather);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        "Could not connect to FastAPI backend on http://127.0.0.1:8000.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCorridors().then(setCorridors).catch(() => {});
    loadRoute({ origin: "Shimla", destination: "Manali", corridor: "NH-3" });
  }, []);

  const handleSelectRegion = (region) => {
    setSelectedRegion(region);
    const firstInRegion = corridors.find((c) => c.region === region);
    if (firstInRegion) {
      handleSelectHighway(firstInRegion);
    }
  };

  const handleSelectHighway = (hw) => {
    setSelectedRegion(hw.region || selectedRegion);
    setSelectedCorridor(hw.id);
    setFromInput(hw.origin);
    setToInput(hw.destination);
    loadRoute({ origin: hw.origin, destination: hw.destination, corridor: hw.id });
  };

  const handleCustomSearch = (e) => {
    e.preventDefault();
    if (!fromInput.trim() || !toInput.trim()) return;
    setSelectedCorridor(null);
    loadRoute({ origin: fromInput.trim(), destination: toInput.trim(), corridor: null });
  };

  const refreshAlerts = () => {
    fetchRiskMap(selectedCorridor || "ALL").then(setMapData).catch(() => {});
  };

  const visibleCorridors = corridors.filter((c) => c.region === selectedRegion);

  const riskBadge = (level) => {
    if (level === "High") return "bg-red-50 text-red-700 border-red-200";
    if (level === "Moderate") return "bg-amber-50 text-amber-700 border-amber-200";
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Top White Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#13294B] flex items-center justify-center text-white">
            <Mountain className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#13294B] leading-tight">HimSense AI</h1>
            <p className="text-xs text-slate-500">Pan-Himalayan real-time road safety dashboard</p>
          </div>
        </div>

        <button
          onClick={() => setAdminModalOpen(true)}
          className="px-4 py-2 rounded-lg bg-[#13294B] hover:bg-[#1c3b6b] text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
        >
          <ShieldAlert className="w-4 h-4 text-amber-400" />
          Authority Portal
        </button>
      </header>

      {/* Navy Navigation Tabs */}
      <nav className="bg-[#13294B] text-slate-300 px-6 flex items-center gap-6 text-xs font-medium">
        <button
          onClick={() => setActiveTab("overview")}
          className={`py-3 flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === "overview" ? "border-amber-400 text-white" : "border-transparent hover:text-white"
          }`}
        >
          <LayoutGrid className="w-4 h-4" /> Corridor overview
        </button>
        <button
          onClick={() => setActiveTab("weather")}
          className={`py-3 flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === "weather" ? "border-amber-400 text-white" : "border-transparent hover:text-white"
          }`}
        >
          <CloudRain className="w-4 h-4" /> Weather outlook
        </button>
        <button
          onClick={() => setActiveTab("alerts")}
          className={`py-3 flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === "alerts" ? "border-amber-400 text-white" : "border-transparent hover:text-white"
          }`}
        >
          <AlertTriangle className="w-4 h-4" /> Road alerts
          <span className="bg-slate-700 text-white text-[11px] px-2 py-0.5 rounded-full">
            {mapData?.road_disruptions?.length || 0}
          </span>
        </button>
      </nav>

      {/* Main Content Container */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* Pan-Himalayan Route Banner + State Tabs + Custom From -> To Search */}
        <section className="bg-[#13294B] text-white rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-amber-300 font-semibold">
                {selectedCorridor
                  ? `${selectedRegion} • National Highway ${selectedCorridor}`
                  : "Custom Himalayan Route"}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold mt-1">
                {routeData ? `${routeData.origin} → ${routeData.destination}` : `${fromInput} → ${toInput}`}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Live AI landslide risk scoring, real-time alternate routing & explainable travel advisories across the Himalayas
              </p>
            </div>

            {/* Dynamic From -> To Search Form */}
            <form onSubmit={handleCustomSearch} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
                placeholder="From (e.g., Jammu)"
                className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-300 focus:outline-none focus:bg-white/15 w-36"
              />
              <span className="text-amber-300 font-bold text-xs">→</span>
              <input
                type="text"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                placeholder="To (e.g., Srinagar)"
                className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-300 focus:outline-none focus:bg-white/15 w-36"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#13294B] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                <Search className="w-3.5 h-3.5" /> {loading ? "Scoring..." : "Check Route"}
              </button>
            </form>
          </div>

          {/* Region Tabs + Filtered National Highway Pills */}
          {corridors.length > 0 && (
            <div className="pt-3 border-t border-white/15 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-300 flex items-center gap-1 mr-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-300" /> Region:
                </span>
                {REGIONS.map((region) => (
                  <button
                    key={region}
                    onClick={() => handleSelectRegion(region)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      selectedRegion === region
                        ? "bg-amber-400 text-[#13294B]"
                        : "bg-white/10 text-slate-200 hover:bg-white/20"
                    }`}
                  >
                    {region}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-300 mr-1">Highways:</span>
                {visibleCorridors.map((hw) => (
                  <button
                    key={hw.id}
                    onClick={() => handleSelectHighway(hw)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      selectedCorridor === hw.id
                        ? "bg-white text-[#13294B]"
                        : "bg-white/10 text-slate-200 hover:bg-white/20"
                    }`}
                  >
                    {hw.id}: {hw.origin}–{hw.destination}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-medium">
            {error}
          </div>
        )}

        {/* TAB 1: CORRIDOR OVERVIEW */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Interactive Risk Map */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#13294B] flex items-center gap-1.5">
                    <Navigation className="w-4 h-4" /> Corridor risk map
                  </h3>
                  <p className="text-xs text-slate-500">Select any checkpoint to see what drives its risk.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-green-600" /> Low</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> Moderate</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> High</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-purple-600" /> Disruption</span>
                  {routeData?.alternate_route?.recommended && (
                    <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                      <span className="w-4 border-t-2 border-dashed border-emerald-600" /> Safer Alt
                    </span>
                  )}
                </div>
              </div>

              <div className="h-[480px]">
                <RiskMap
                  segments={routeData?.segments || []}
                  disruptions={mapData?.road_disruptions || []}
                  routePolyline={routeData?.route_polyline || []}
                  alternatePolyline={
                    routeData?.alternate_route?.recommended ? routeData.alternate_route.polyline : []
                  }
                  onSelectSegment={setSelectedSegment}
                />
              </div>
            </div>

            {/* Right: Route Assessment + SHAP Explainability */}
            <div className="lg:col-span-4 space-y-5">
              {/* Route Assessment Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="text-sm font-bold text-[#13294B]">Route assessment</h3>
                {loading ? (
                  <p className="text-xs text-slate-500 mt-4">Fetching live OSRM routes, slope & weather...</p>
                ) : routeData ? (
                  <div className="mt-4 space-y-4">
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-3xl font-extrabold text-[#13294B]">
                          {routeData.overall_risk_score}
                          <span className="text-sm font-medium text-slate-400"> / 100</span>
                        </p>
                        <span
                          className={`inline-block mt-1.5 text-xs px-2.5 py-0.5 rounded-full border font-semibold ${riskBadge(
                            routeData.overall_risk_level
                          )}`}
                        >
                          {routeData.overall_risk_level} risk
                        </span>
                      </div>
                      <div className="text-right text-xs text-slate-600">
                        <p className="font-bold text-slate-900">{routeData.distance_km} km</p>
                        <p>About {Math.max(1, Math.round(routeData.duration_min / 60))} hr</p>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      <p className="text-sm font-bold text-slate-900">{routeData.advisory}</p>
                    </div>

                    {routeData.alternate_route?.recommended ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-900 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Real-time safer alternate found
                        </p>
                        <p className="font-semibold">{routeData.alternate_route.route_name}</p>
                        <p className="text-emerald-800/80">
                          +{routeData.alternate_route.extra_time_min} min • {routeData.alternate_route.reason}
                        </p>
                      </div>
                    ) : (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
                        {routeData.alternate_route?.reason}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* SHAP Checkpoint Risk Factors */}
              {selectedSegment && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="text-sm font-bold text-[#13294B] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" /> Checkpoint risk factors
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    <strong className="text-slate-800">{selectedSegment.location.name}</strong> •{" "}
                    {selectedSegment.risk_score}/100 • SHAP
                  </p>

                  <div className="mt-4 space-y-2.5">
                    {selectedSegment.xai_reasons.map((r, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 last:border-0"
                      >
                        <span className="text-slate-700">{r.factor}</span>
                        <span
                          className={`font-bold ${
                            r.impact.startsWith("+") ? "text-red-600" : "text-emerald-600"
                          }`}
                        >
                          {r.impact}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: WEATHER OUTLOOK */}
        {activeTab === "weather" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#13294B] flex items-center gap-2">
                  <CloudRain className="w-5 h-5 text-sky-600" /> Tomorrow's weather outlook
                </h3>
                {weatherXai && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Midpoint: <strong>{weatherXai.location}</strong> • {weatherXai.tomorrow_forecast.date} ({weatherXai.source})
                  </p>
                )}
              </div>
              {weatherXai && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-[#13294B] border border-sky-200">
                  {weatherXai.weather_risk_outlook}
                </span>
              )}
            </div>

            {weatherXai ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Thermometer className="w-4 h-4 text-orange-500" /> Max Temperature
                    </p>
                    <p className="text-2xl font-extrabold text-[#13294B] mt-2">
                      {weatherXai.tomorrow_forecast.temp_max_c}°C
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <CloudRain className="w-4 h-4 text-sky-600" /> Expected Rainfall
                    </p>
                    <p className="text-2xl font-extrabold text-[#13294B] mt-2">
                      {weatherXai.tomorrow_forecast.rain_mm} mm
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-blue-600" /> Rain Probability
                    </p>
                    <p className="text-2xl font-extrabold text-[#13294B] mt-2">
                      {weatherXai.tomorrow_forecast.precip_probability_pct}%
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Wind className="w-4 h-4 text-teal-600" /> Max Wind Speed
                    </p>
                    <p className="text-2xl font-extrabold text-[#13294B] mt-2">
                      {weatherXai.tomorrow_forecast.wind_max_kmh} km/h
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/70">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Driving Advisory
                    </p>
                    <p className="text-xl font-bold text-[#13294B] mt-2">{weatherXai.weather_risk_outlook}</p>
                    <p className="text-sm text-slate-700 mt-1.5">{weatherXai.travel_advisory}</p>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-5">
                    <p className="text-sm font-bold text-[#13294B]">Forecast explanation (XAI)</p>
                    <ul className="mt-3 space-y-2 list-disc list-inside text-xs text-slate-700">
                      {weatherXai.xai_explanation.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">Loading tomorrow's weather explanation...</p>
            )}
          </div>
        )}

        {/* TAB 3: ROAD ALERTS */}
        {activeTab === "alerts" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#13294B] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-purple-600" /> Active road disruptions
              </h3>
              <button
                onClick={() => setAdminModalOpen(true)}
                className="text-xs font-semibold text-[#13294B] hover:underline cursor-pointer"
              >
                Agency update / mark cleared →
              </button>
            </div>

            {mapData?.road_disruptions?.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                {mapData.road_disruptions.map((d) => (
                  <div
                    key={d.id}
                    className="border border-slate-200 border-l-4 border-l-purple-600 rounded-xl p-4 bg-white"
                  >
                    <p className="text-xs font-bold text-purple-700">
                      {d.disruption_type} • {d.corridor}
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-1">{d.location_name}</p>
                    <p className="text-xs text-slate-600 mt-1.5">{d.description}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 mt-4">
                No active road disruptions reported on this corridor.
              </p>
            )}
          </div>
        )}
      </main>

      <AlertModal
        isOpen={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        activeDisruptions={mapData?.road_disruptions || []}
        onAlertsChanged={refreshAlerts}
      />
    </div>
  );
}

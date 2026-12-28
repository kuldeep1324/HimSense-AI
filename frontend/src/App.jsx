import { useEffect, useState } from "react";
import { AlertTriangle, CloudRain, Compass, ShieldCheck, Navigation, BrainCircuit } from "lucide-react";
import { fetchRiskMap, fetchRouteRisk, fetchWeatherXAI } from "./api";
import RiskMap from "./components/RiskMap";
import AlertModal from "./components/AlertModal";


export default function App() {
  const [simulateMonsoon, setSimulateMonsoon] = useState(false);
  const [routeData, setRouteData] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [weatherXai, setWeatherXai] = useState(null);
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [alertModalOpen, setAlertModalOpen] = useState(false);


  const loadDashboard = async (monsoonMode) => {
    setLoading(true);
    setError("");
    try {
      const [riskMap, routeRisk, weather] = await Promise.all([
        fetchRiskMap("NH-3"),
        fetchRouteRisk("Shimla", "Manali", monsoonMode),
        fetchWeatherXAI(),
      ]);
      setMapData(riskMap);
      setRouteData(routeRisk);
      setWeatherXai(weather);
      // Default SHAP panel to the highest-risk segment
      if (routeRisk.segments?.length) {
        const highest = [...routeRisk.segments].sort((a, b) => b.risk_score - a.risk_score)[0];
        setSelectedSegment(highest);
      }
    } catch (err) {
      setError("Could not connect to FastAPI backend on http://127.0.0.1:8000. Make sure uvicorn is running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(simulateMonsoon);
  }, [simulateMonsoon]);

  const badgeStyle = (level) => {
    if (level === "High") return "bg-red-500/20 text-red-400 border-red-500/40";
    if (level === "Moderate") return "bg-amber-500/20 text-amber-400 border-amber-500/40";
    return "bg-emerald-500/20 text-emerald-400 border-emerald-500/40";
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Compass className="w-7 h-7 text-sky-400" />
          <div>
            <h1 className="text-lg font-bold tracking-tight">HimSense AI</h1>
            <p className="text-xs text-slate-400">Active Corridor: NH-3 (Shimla – Manali)</p>
          </div>
        </div>

        {/* Live Monsoon Stress-Test Toggle */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">Live Weather</span>
          <button
            onClick={() => setSimulateMonsoon(!simulateMonsoon)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              simulateMonsoon
                ? "bg-red-500/20 border-red-500 text-red-300"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {simulateMonsoon ? "Monsoon Stress-Test: ON" : "Simulate Heavy Monsoon"}
          </button>

          <button
  onClick={() => setAlertModalOpen(true)}
  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white transition cursor-pointer"
>
  + Report Alert
</button>

        </div>
      </header>

      {error && (
        <div className="bg-red-900/40 border-b border-red-700 px-6 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Main Split Layout */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* Left Sidebar: Route Risk, SHAP XAI, Weather XAI */}
        <section className="lg:col-span-4 flex flex-col gap-4 overflow-y-auto max-h-[calc(100vh-90px)] pr-1">
          {/* 1. Overall Route Risk Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Navigation className="w-4 h-4 text-sky-400" /> Route Assessment
              </h2>
              {routeData && (
                <span className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold ${badgeStyle(routeData.overall_risk_level)}`}>
                  {routeData.overall_risk_level} Risk ({routeData.overall_risk_score}/100)
                </span>
              )}
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 mt-3">Scoring NH-3 segments with XGBoost + SHAP...</p>
            ) : routeData ? (
              <div className="mt-3 space-y-2 text-xs">
                <p className="text-slate-300">
                  <strong>{routeData.origin} → {routeData.destination}</strong> • {routeData.distance_km} km (~{Math.round(routeData.duration_min / 60)} hrs)
                </p>
                <p className="text-slate-200 font-medium">Advisory: {routeData.advisory}</p>

                {routeData.alternate_route?.recommended && (
                  <div className="mt-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" /> Safer Alternate Route Suggested
                    </p>
                    <p className="mt-1">{routeData.alternate_route.route_name}</p>
                    <p className="text-[11px] text-amber-300/80 mt-1">
                      +{routeData.alternate_route.extra_time_min} mins • {routeData.alternate_route.reason}
                    </p>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* 2. Explainable AI (SHAP) Panel */}
          {selectedSegment && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <BrainCircuit className="w-4 h-4 text-purple-400" /> Explainable AI (SHAP)
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Why <strong className="text-slate-200">{selectedSegment.location.name}</strong> scored{" "}
                <strong className="text-slate-200">{selectedSegment.risk_score}/100</strong>:
              </p>
              <div className="mt-3 space-y-2">
                {selectedSegment.xai_reasons.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-xs bg-slate-800/70 px-3 py-2 rounded-lg">
                    <span className="text-slate-200">{r.factor}</span>
                    <span className={`font-bold ${r.impact.startsWith("+") ? "text-red-400" : "text-emerald-400"}`}>
                      {r.impact}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Tomorrow's Weather XAI Card */}
          {weatherXai && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <CloudRain className="w-4 h-4 text-sky-400" /> Tomorrow's Weather XAI
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {weatherXai.location} • {weatherXai.tomorrow_forecast.date} ({weatherXai.source})
              </p>
              <p className="text-xs font-semibold text-sky-300 mt-2">{weatherXai.weather_risk_outlook}</p>
              <p className="text-xs text-slate-300 mt-0.5">{weatherXai.travel_advisory}</p>
              <ul className="mt-2 space-y-1.5 list-disc list-inside text-xs text-slate-400">
                {weatherXai.xai_explanation.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 4. Active Road Disruptions */}
          {mapData?.road_disruptions?.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-purple-400" /> Active Road Disruptions
              </h2>
              <div className="mt-2 space-y-2">
                {mapData.road_disruptions.map((d) => (
                  <div key={d.id} className="text-xs bg-slate-800/60 border border-slate-700/60 rounded-lg p-2.5">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-200">{d.location_name}</span>
                      <span className="text-purple-400 font-medium">{d.disruption_type}</span>
                    </div>
                    <p className="text-slate-400 mt-1">{d.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right Side: Interactive Leaflet Map */}
        <section className="lg:col-span-8 h-[600px] lg:h-[calc(100vh-90px)]">
          <RiskMap
            segments={routeData?.segments || []}
            disruptions={mapData?.road_disruptions || []}
            routePolyline={routeData?.route_polyline || []}
            onSelectSegment={setSelectedSegment}
          />
        </section>
      </main>
      <AlertModal
      isOpen={alertModalOpen}
      onClose={() => setAlertModalOpen(false)}
      onAlertCreated={() => loadDashboard(simulateMonsoon)}
  />
    </div>
  );
}

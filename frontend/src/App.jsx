import { useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowRight, BrainCircuit, CloudRain, LayoutDashboard, MapPin, Mountain, Navigation, Plus } from "lucide-react";
import { fetchRiskMap, fetchRouteRisk, fetchWeatherXAI } from "./api";
import RiskMap from "./components/RiskMap";
import AlertModal from "./components/AlertModal";
import "./App.css";

const VIEWS = [
  { id: "overview", label: "Corridor overview", Icon: LayoutDashboard },
  { id: "weather", label: "Weather outlook", Icon: CloudRain },
  { id: "alerts", label: "Road alerts", Icon: AlertTriangle },
];

function getView() {
  return VIEWS.find(({ id }) => window.location.hash === `#${id}`)?.id ?? "overview";
}

export default function App() {
  const [view, setView] = useState(getView);
  const [simulateMonsoon, setSimulateMonsoon] = useState(false);
  const [routeData, setRouteData] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [weatherXai, setWeatherXai] = useState(null);
  const [selectedSegment, setSelectedSegment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [alertModalOpen, setAlertModalOpen] = useState(false);

  const loadDashboard = async (monsoonMode) => {
    try {
      const [riskMap, routeRisk, weather] = await Promise.all([
        fetchRiskMap("NH-3"),
        fetchRouteRisk("Shimla", "Manali", monsoonMode),
        fetchWeatherXAI(),
      ]);
      setMapData(riskMap);
      setRouteData(routeRisk);
      setWeatherXai(weather);
      setError("");
      if (routeRisk.segments?.length) {
        const highest = [...routeRisk.segments].sort((a, b) => b.risk_score - a.risk_score)[0];
        setSelectedSegment(highest);
      }
    } catch {
      setError("Could not connect to FastAPI backend on http://127.0.0.1:8000. Make sure uvicorn is running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(simulateMonsoon);
  }, [simulateMonsoon]);

  useEffect(() => {
    const onNavigate = () => setView(getView());
    window.addEventListener("hashchange", onNavigate);
    return () => window.removeEventListener("hashchange", onNavigate);
  }, []);

  const disruptions = mapData?.road_disruptions ?? [];

  return (
    <div className="dashboard">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content").focus();
        }}
      >
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#overview">
            <span className="brand-icon"><Mountain size={23} aria-hidden="true" /></span>
            <span>
              HimSense <span className="brand-ai">AI</span>
              <span className="brand-caption">Himachal Pradesh road safety dashboard</span>
            </span>
          </a>
          <div className="header-actions">
            <button
              type="button"
              className="button button-secondary"
              aria-pressed={simulateMonsoon}
              onClick={() => {
                setLoading(true);
                setError("");
                setSimulateMonsoon(!simulateMonsoon);
              }}
            >
              <CloudRain size={16} aria-hidden="true" />
              {simulateMonsoon ? "Monsoon simulation on" : "Simulate heavy monsoon"}
            </button>
            <button type="button" className="button button-primary" onClick={() => setAlertModalOpen(true)}>
              <Plus size={17} aria-hidden="true" /> Report alert
            </button>
          </div>
        </div>
        <nav className="portal-nav" aria-label="Dashboard">
          <div className="portal-nav-inner">
            {VIEWS.map(({ id, label, Icon }) => (
              <a key={id} href={`#${id}`} aria-current={view === id ? "page" : undefined}>
                <Icon size={16} aria-hidden="true" /> {label}
                {id === "alerts" && disruptions.length > 0 && (
                  <span className="nav-count" aria-label={`${disruptions.length} active alerts`}>{disruptions.length}</span>
                )}
              </a>
            ))}
          </div>
        </nav>
      </header>

      <main className="dashboard-main" id="main-content" tabIndex={-1}>
        <section className="corridor-banner" aria-labelledby="page-title">
          <p className="region-label"><MapPin size={15} aria-hidden="true" /> National Highway 3</p>
          <h1 id="page-title">
            {routeData?.origin ?? "Shimla"} <ArrowRight aria-hidden="true" /> {routeData?.destination ?? "Manali"}
          </h1>
          <p className="corridor-label">Road conditions and travel advisories</p>
          {simulateMonsoon && <p className="simulation-label"><CloudRain size={15} aria-hidden="true" /> Monsoon scenario</p>}
        </section>

        {error && <p className="connection-error" role="alert">{error}</p>}

        {view === "overview" && <div className="dashboard-grid view-enter">
          <section className="map-panel panel" aria-labelledby="map-title">
            <div className="map-heading">
              <div>
                <h2 id="map-title"><Navigation size={19} aria-hidden="true" /> Corridor risk map</h2>
                <p className="muted">Select a checkpoint to see what drives its risk.</p>
              </div>
              <ul className="map-legend" aria-label="Map legend">
                <li><span className="legend-dot low" />Low</li>
                <li><span className="legend-dot moderate" />Moderate</li>
                <li><span className="legend-dot high" />High</li>
                <li><span className="legend-dot disruption" />Disruption</li>
              </ul>
            </div>
            <RiskMap
              segments={routeData?.segments || []}
              disruptions={disruptions}
              routePolyline={routeData?.route_polyline || []}
              onSelectSegment={setSelectedSegment}
            />
          </section>

          <div className="details-column">
            <section className="panel detail-panel">
              <h2><Activity size={19} aria-hidden="true" /> Route assessment</h2>
              {loading ? (
                <p className="muted panel-status" role="status">Calculating checkpoint risk…</p>
              ) : routeData ? (
                <>
                  <div className="route-metrics">
                    <div>
                      <p className="risk-score" key={routeData.overall_risk_score}>{routeData.overall_risk_score}<span> / 100</span></p>
                      <span className={`risk-badge ${routeData.overall_risk_level.toLowerCase()}`}>
                        {routeData.overall_risk_level} risk
                      </span>
                    </div>
                    <div className="route-distance">
                      <strong>{routeData.distance_km} km</strong>
                      <span>About {Math.round(routeData.duration_min / 60)} hr</span>
                    </div>
                  </div>
                  <p className="advisory">{routeData.advisory}</p>
                  {routeData.alternate_route?.recommended && (
                    <div className="alternate-route">
                      <h3><AlertTriangle size={16} aria-hidden="true" /> Safer alternate route</h3>
                      <p>{routeData.alternate_route.route_name}</p>
                      <p>+{routeData.alternate_route.extra_time_min} min · {routeData.alternate_route.reason}</p>
                    </div>
                  )}
                </>
              ) : (
                <p className="muted panel-status">Route assessment unavailable.</p>
              )}
            </section>

            {selectedSegment && (
              <section className="panel detail-panel checkpoint-panel view-enter" key={selectedSegment.location.name}>
                <h2><BrainCircuit size={19} aria-hidden="true" /> Checkpoint risk factors</h2>
                <p className="muted checkpoint-meta">
                  <strong>{selectedSegment.location.name}</strong> · {selectedSegment.risk_score}/100 · SHAP
                </p>
                <ul className="factor-list">
                  {selectedSegment.xai_reasons.map((reason, index) => (
                    <li key={index}>
                      <span>{reason.factor}</span>
                      <strong className={reason.impact.startsWith("+") ? "impact-higher" : "impact-lower"}>
                        {reason.impact}
                      </strong>
                    </li>
                  ))}
                </ul>
              </section>
            )}

          </div>
        </div>}

        {view === "weather" && (
          <section className="panel detail-panel portal-view view-enter" aria-labelledby="weather-title">
            <h2 id="weather-title"><CloudRain size={22} aria-hidden="true" /> Tomorrow’s weather</h2>
            {loading ? <p className="muted panel-status" role="status">Loading forecast…</p> : weatherXai ? (
              <div className="weather-layout">
                <div className="weather-summary">
                  <p className="muted checkpoint-meta">
                    {weatherXai.location} · {weatherXai.tomorrow_forecast.date} ({weatherXai.source})
                  </p>
                  <p className="weather-outlook">{weatherXai.weather_risk_outlook}</p>
                  <p>{weatherXai.travel_advisory}</p>
                </div>
                {weatherXai.xai_explanation.length > 0 && (
                  <div className="weather-factors">
                    <h3>Forecast factors</h3>
                    <ul className="weather-reasons muted">
                      {weatherXai.xai_explanation.map((line, index) => <li key={index}>{line}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            ) : <p className="muted panel-status">Forecast unavailable.</p>}
          </section>
        )}

        {view === "alerts" && (
          <section className="panel detail-panel portal-view view-enter" aria-labelledby="alerts-title">
            <h2 id="alerts-title"><AlertTriangle size={22} aria-hidden="true" /> Active road disruptions</h2>
            {disruptions.length > 0 ? (
              <ul className="alert-list">
                {disruptions.map((disruption) => (
                  <li key={disruption.id}>
                    <p className="disruption-type">{disruption.disruption_type}</p>
                    <h3>{disruption.location_name}</h3>
                    <p className="muted">{disruption.description}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted panel-status" role="status">
                {loading ? "Loading road alerts…" : mapData ? "No active disruptions reported for NH-3." : "Road alerts unavailable."}
              </p>
            )}
          </section>
        )}
      </main>
      <AlertModal
        isOpen={alertModalOpen}
        onClose={() => setAlertModalOpen(false)}
        onAlertCreated={() => {
          setLoading(true);
          setError("");
          loadDashboard(simulateMonsoon);
        }}
      />
    </div>
  );
}

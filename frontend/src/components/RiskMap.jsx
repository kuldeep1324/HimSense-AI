import { useEffect, useRef } from "react";
import { LocateFixed } from "lucide-react";
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, useMap } from "react-leaflet";

const CORRIDOR_BOUNDS = [[31.10, 76.92], [32.25, 77.20]];
const FIT_OPTIONS = { padding: [26, 26], maxZoom: 12, animate: false };

function RouteFraming({ points }) {
  const map = useMap();
  const fittedRoute = useRef(false);

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ debounceMoveend: true }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    if (points.length && !fittedRoute.current) {
      map.fitBounds(points, FIT_OPTIONS);
      fittedRoute.current = true;
    }
  }, [map, points]);

  return (
    <button
      type="button"
      className="button map-reset"
      onClick={() => map.fitBounds(points.length ? points : CORRIDOR_BOUNDS, FIT_OPTIONS)}
    >
      <LocateFixed size={15} aria-hidden="true" /> Fit route
    </button>
  );
}

const getRiskColor = (level) => {
  if (level === "High") return "#bf423b";
  if (level === "Moderate") return "#b87016";
  return "#23805c";
};

export default function RiskMap({ segments = [], disruptions = [], routePolyline = [], onSelectSegment }) {
  const routePoints = [
    ...routePolyline,
    ...segments.map(({ location }) => [location.lat, location.lon]),
  ];

  return (
    <div className="risk-map">
      <MapContainer bounds={CORRIDOR_BOUNDS} boundsOptions={FIT_OPTIONS} minZoom={6} className="h-full w-full z-0">
        <RouteFraming points={routePoints} />
        <TileLayer
          attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* NH-3 Highway Route Polyline */}
        {routePolyline.length > 0 && (
          <Polyline positions={routePolyline} pathOptions={{ color: "#174e82", weight: 4, opacity: 0.9 }} />
        )}

        {/* ML-Scored Risk Checkpoints */}
        {segments.map((seg, idx) => {
          const color = getRiskColor(seg.risk_level);
          return (
            <CircleMarker
              key={idx}
              center={[seg.location.lat, seg.location.lon]}
              radius={seg.risk_level === "High" ? 9 : 7}
              pathOptions={{ color: "#ffffff", fillColor: color, fillOpacity: 0.95, weight: 2 }}
              eventHandlers={{ click: () => onSelectSegment(seg) }}
            >
              <Popup>
                <div className="text-slate-900 min-w-[180px]">
                  <p className="font-bold text-sm">{seg.location.name}</p>
                  <p className="text-xs mt-1">
                    Risk Score: <strong>{seg.risk_score}/100 ({seg.risk_level})</strong>
                  </p>
                  <p className="text-xs text-slate-600">{seg.advisory}</p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Active Road Disruptions (Roadwork / Rockfall) */}
        {disruptions.map((d) => (
          <CircleMarker
            key={`dis-${d.id}`}
            center={[d.lat, d.lon]}
            radius={5}
            pathOptions={{ color: "#ffffff", fillColor: "#7954a4", fillOpacity: 0.9, weight: 2 }}
          >
            <Popup>
              <div className="text-slate-900 min-w-[180px]">
                <p className="font-bold text-xs uppercase text-purple-700">{d.disruption_type} Alert</p>
                <p className="font-semibold text-sm">{d.location_name}</p>
                <p className="text-xs mt-1">{d.description}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}

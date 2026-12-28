import { MapContainer, TileLayer, CircleMarker, Polyline, Popup } from "react-leaflet";

const getRiskColor = (level) => {
  if (level === "High") return "#ef4444";     // Red
  if (level === "Moderate") return "#f59e0b"; // Amber
  return "#22c55e";                           // Green
};

export default function RiskMap({ segments = [], disruptions = [], routePolyline = [], onSelectSegment }) {
  const center = [31.6712, 77.0603]; // Pandoh Dam (NH-3 Midpoint)

  return (
    <div className="h-full w-full rounded-xl overflow-hidden border border-slate-700 shadow-lg">
      <MapContainer center={center} zoom={9} className="h-full w-full z-0">
        <TileLayer
          attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* NH-3 Highway Route Polyline */}
        {routePolyline.length > 0 && (
          <Polyline positions={routePolyline} pathOptions={{ color: "#38bdf8", weight: 4, opacity: 0.85 }} />
        )}

        {/* ML-Scored Risk Checkpoints */}
        {segments.map((seg, idx) => {
          const color = getRiskColor(seg.risk_level);
          return (
            <CircleMarker
              key={idx}
              center={[seg.location.lat, seg.location.lon]}
              radius={seg.risk_level === "High" ? 11 : 8}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.75, weight: 2 }}
              eventHandlers={{ click: () => onSelectSegment(seg) }}
            >
              <Popup>
                <div className="text-slate-900 min-w-[180px]">
                  <p className="font-bold text-sm">{seg.location.name}</p>
                  <p className="text-xs mt-1">
                    Risk Score: <strong>{seg.risk_score}/100 ({seg.risk_level})</strong>
                  </p>
                  <p className="text-xs text-slate-600">{seg.advisory}</p>
                  <p className="text-[11px] text-blue-600 mt-1 font-medium">
                    Click marker to view SHAP XAI in sidebar
                  </p>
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
            radius={7}
            pathOptions={{ color: "#ffffff", fillColor: "#a855f7", fillOpacity: 0.9, weight: 2 }}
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

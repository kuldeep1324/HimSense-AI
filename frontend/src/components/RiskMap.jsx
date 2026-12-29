import { useEffect } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function FitRouteBounds({ routePolyline, alternatePolyline }) {
  const map = useMap();

  useEffect(() => {
    const allPoints = [...(routePolyline || []), ...(alternatePolyline || [])];
    if (allPoints.length > 1) {
      const bounds = L.latLngBounds(allPoints);
      map.fitBounds(bounds, { padding: [35, 35] });
    }
  }, [routePolyline, alternatePolyline, map]);

  return null;
}

export default function RiskMap({
  segments = [],
  disruptions = [],
  routePolyline = [],
  alternatePolyline = [],
  onSelectSegment,
}) {
  const markerColor = (level) => {
    if (level === "High") return "#dc2626";
    if (level === "Moderate") return "#d97706";
    return "#16a34a";
  };

  return (
    <div className="w-full h-full rounded-xl overflow-hidden border border-slate-200 relative z-0">
      <MapContainer
        center={[31.7, 77.1]}
        zoom={8}
        scrollWheelZoom={true}
        className="w-full h-full min-h-[460px]"
      >
        <TileLayer
          attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitRouteBounds
          routePolyline={routePolyline}
          alternatePolyline={alternatePolyline}
        />

        {/* Primary Route Line (Deep Navy) */}
        {routePolyline.length > 1 && (
          <Polyline
            positions={routePolyline}
            pathOptions={{ color: "#1e3a5f", weight: 4.5, opacity: 0.9 }}
          />
        )}

        {/* Real-Time Safer Alternate Route Line (Dashed Emerald) */}
        {alternatePolyline.length > 1 && (
          <Polyline
            positions={alternatePolyline}
            pathOptions={{ color: "#059669", weight: 4, opacity: 0.85, dashArray: "8, 8" }}
          />
        )}

        {/* AI Risk Checkpoints */}
        {segments.map((seg, idx) => (
          <CircleMarker
            key={`${seg.location.name}-${idx}`}
            center={[seg.location.lat, seg.location.lon]}
            radius={8}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: markerColor(seg.risk_level),
              fillOpacity: 0.95,
            }}
            eventHandlers={{
              click: () => onSelectSegment && onSelectSegment(seg),
            }}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold text-slate-900">{seg.location.name}</p>
                <p>
                  Risk: <strong>{seg.risk_score}/100 ({seg.risk_level})</strong>
                </p>
                <p className="text-slate-600">{seg.advisory}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {/* Active Authority Road Disruptions */}
        {disruptions.map((d) => (
          <CircleMarker
            key={`disruption-${d.id}`}
            center={[d.lat, d.lon]}
            radius={9}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: "#7c3aed",
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold text-purple-700">{d.disruption_type} • {d.corridor}</p>
                <p className="font-semibold text-slate-900">{d.location_name}</p>
                <p className="text-slate-600">{d.description}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}

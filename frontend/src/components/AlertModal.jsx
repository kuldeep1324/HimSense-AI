import { useState } from "react";
import { X, AlertOctagon } from "lucide-react";
import { createAlert } from "../api";

const PRESET_LOCATIONS = [
  { name: "Pandoh Dam Stretch", lat: 31.6712, lon: 77.0603 },
  { name: "Mandi (6-Mile / 7-Mile)", lat: 31.7087, lon: 76.9320 },
  { name: "Hanogi Mata Temple", lat: 31.6945, lon: 77.1235 },
  { name: "Aut Tunnel Approach", lat: 31.7370, lon: 77.2045 },
  { name: "Kullu Bypass", lat: 31.9579, lon: 77.1095 },
];

export default function AlertModal({ isOpen, onClose, onAlertCreated }) {
  const [selectedLoc, setSelectedLoc] = useState(PRESET_LOCATIONS[0].name);
  const [disruptionType, setDisruptionType] = useState("Roadwork");
  const [severity, setSeverity] = useState("Moderate");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSubmitting(true);
    try {
      const loc = PRESET_LOCATIONS.find((l) => l.name === selectedLoc) || PRESET_LOCATIONS[0];
      await createAlert({
        corridor: "NH-3",
        location_name: loc.name,
        lat: loc.lat,
        lon: loc.lon,
        disruption_type: disruptionType,
        severity,
        description: description.trim(),
        alternate_route_available: true,
      });
      setDescription("");
      onAlertCreated();
      onClose();
    } catch (err) {
      alert("Failed to submit alert. Check if FastAPI backend is running.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold flex items-center gap-2 text-slate-100">
            <AlertOctagon className="w-4 h-4 text-purple-400" /> Report Road Disruption (NH-3)
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Highway Checkpoint</label>
            <select
              value={selectedLoc}
              onChange={(e) => setSelectedLoc(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
            >
              {PRESET_LOCATIONS.map((l) => (
                <option key={l.name} value={l.name}>{l.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Disruption Type</label>
              <select
                value={disruptionType}
                onChange={(e) => setDisruptionType(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              >
                <option value="Roadwork">Roadwork</option>
                <option value="Landslide">Landslide</option>
                <option value="Rockfall Watch">Rockfall Watch</option>
                <option value="Traffic Jam">Traffic Jam</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              >
                <option value="Low">Low</option>
                <option value="Moderate">Moderate</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Details / Advisory</label>
            <textarea
              rows={3}
              required
              placeholder="e.g., Single-lane clearance near Hanogi bridge; 20 min delay expected."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Publish Alert"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

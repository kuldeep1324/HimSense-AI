import { useEffect, useRef, useState } from "react";
import { X, AlertTriangle } from "lucide-react";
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

  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen) dialog.showModal();
    else dialog.close();
  }, [isOpen]);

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
    } catch {
      alert("Failed to submit alert. Check if FastAPI backend is running.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="panel alert-dialog"
      aria-labelledby="alert-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-heading">
        <h2 id="alert-title"><AlertTriangle size={19} aria-hidden="true" /> Report a road disruption</h2>
        <button type="button" onClick={onClose} className="button button-secondary dialog-close" aria-label="Close report form">
          <X size={17} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="alert-form">
        <label>
          NH-3 checkpoint
          <select value={selectedLoc} onChange={(event) => setSelectedLoc(event.target.value)}>
            {PRESET_LOCATIONS.map((location) => (
              <option key={location.name} value={location.name}>{location.name}</option>
            ))}
          </select>
        </label>

        <div className="alert-field-grid">
          <label>
            Disruption type
            <select value={disruptionType} onChange={(event) => setDisruptionType(event.target.value)}>
              <option value="Roadwork">Roadwork</option>
              <option value="Landslide">Landslide</option>
              <option value="Rockfall Watch">Rockfall Watch</option>
              <option value="Traffic Jam">Traffic Jam</option>
            </select>
          </label>
          <label>
            Severity
            <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
              <option value="Low">Low</option>
              <option value="Moderate">Moderate</option>
              <option value="High">High</option>
            </select>
          </label>
        </div>

        <label>
          Details
          <textarea
            rows={3}
            required
            placeholder="e.g., Single lane open near Hanogi bridge. Expect a 20-minute delay."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <div className="dialog-actions">
          <button type="button" onClick={onClose} className="button button-secondary">Cancel</button>
          <button type="submit" disabled={submitting} className="button button-primary">
            {submitting ? "Saving…" : "Publish alert"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

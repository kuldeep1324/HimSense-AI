import { useState } from "react";
import { X, ShieldAlert, Lock, CheckCircle2, PlusCircle } from "lucide-react";
import { verifyAdminKey, createAlert, resolveAlert } from "../api";

const HIGHWAY_HOTSPOTS = {
  "NH-3": [
    { name: "Pandoh Dam Stretch", lat: 31.6712, lon: 77.0603 },
    { name: "Mandi (6-Mile / 7-Mile)", lat: 31.7087, lon: 76.9320 },
    { name: "Hanogi Mata Temple", lat: 31.6896, lon: 77.1362 },
    { name: "Aut Tunnel Portal", lat: 31.7445, lon: 77.2060 },
  ],
  "NH-5": [
    { name: "Parwanoo (Chakki Mod)", lat: 30.8372, lon: 76.9614 },
    { name: "Nigulsari Slide Zone", lat: 31.5567, lon: 77.8931 },
    { name: "Jeori – Broni Nallah", lat: 31.5290, lon: 77.7820 },
  ],
  "NH-154": [
    { name: "Kotropi Slide Zone", lat: 31.9110, lon: 76.8902 },
    { name: "Gaggal – Dharamshala", lat: 32.1650, lon: 76.2630 },
    { name: "Kotla – Shahpur", lat: 32.2160, lon: 76.1780 },
  ],
  "NH-154A": [
    { name: "Koti – Chamera Lake", lat: 32.5830, lon: 76.0480 },
    { name: "Khadamukh", lat: 32.4560, lon: 76.4320 },
  ],
  "NH-505": [
    { name: "Atal Tunnel (North Portal)", lat: 32.4110, lon: 77.1710 },
    { name: "Batal – Kunzum Pass", lat: 32.3620, lon: 77.6180 },
  ],
  "NH-7": [
    { name: "Totaghati Slide Zone", lat: 30.0880, lon: 78.5450 },
    { name: "Srinagar Garhwal (Sirobagad)", lat: 30.2224, lon: 78.7834 },
    { name: "Pipalkoti – Pagalnala", lat: 30.4310, lon: 79.4290 },
    { name: "Joshimath (Helang)", lat: 30.5506, lon: 79.5660 },
  ],
  "NH-109": [
    { name: "Nainital (Balia Nala)", lat: 29.3803, lon: 79.4636 },
    { name: "Kwarab Bridge Slide Zone", lat: 29.5280, lon: 79.6150 },
  ],
  "NH-44": [
    { name: "Ramban (Mehar – Cafeteria Morh)", lat: 33.2464, lon: 75.2435 },
    { name: "Panthyal – Sherbibi Slide Zone", lat: 33.3180, lon: 75.2110 },
    { name: "Banihal – Qazigund Tunnel", lat: 33.4390, lon: 75.1950 },
  ],
  "NH-1": [
    { name: "Zoji La Pass (Captain Morh)", lat: 34.2820, lon: 75.4710 },
    { name: "Sonamarg", lat: 34.3030, lon: 75.2930 },
    { name: "Lamayuru – Fotu La", lat: 34.2820, lon: 76.7740 },
  ],
  "NH-10": [
    { name: "Kalijhora – Likhubir Slide Zone", lat: 26.9350, lon: 88.4480 },
    { name: "Teesta Bazar (29th Mile)", lat: 27.0580, lon: 88.4260 },
    { name: "Melli – Rangpo (Sikkim Border)", lat: 27.1760, lon: 88.5320 },
  ],
};

export default function AlertModal({ isOpen, onClose, activeDisruptions = [], onAlertsChanged }) {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem("himsense_admin_key") || "");
  const [isUnlocked, setIsUnlocked] = useState(() => Boolean(sessionStorage.getItem("himsense_admin_key")));
  const [authError, setAuthError] = useState("");
  const [verifying, setVerifying] = useState(false);

  const [adminTab, setAdminTab] = useState("publish");
  const [corridor, setCorridor] = useState("NH-3");
  const [selectedLoc, setSelectedLoc] = useState(HIGHWAY_HOTSPOTS["NH-3"][0].name);
  const [disruptionType, setDisruptionType] = useState("Roadwork");
  const [severity, setSeverity] = useState("Moderate");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleLogin = async (e) => {
    e.preventDefault();
    setVerifying(true);
    setAuthError("");
    try {
      await verifyAdminKey(adminKey.trim());
      sessionStorage.setItem("himsense_admin_key", adminKey.trim());
      setIsUnlocked(true);
    } catch {
      setAuthError("Invalid authority passcode. Access restricted to BRO / State Police / SDMA.");
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("himsense_admin_key");
    setAdminKey("");
    setIsUnlocked(false);
  };

  const handleCorridorChange = (newCorridor) => {
    setCorridor(newCorridor);
    setSelectedLoc(HIGHWAY_HOTSPOTS[newCorridor][0].name);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSubmitting(true);
    try {
      const spots = HIGHWAY_HOTSPOTS[corridor] || HIGHWAY_HOTSPOTS["NH-3"];
      const loc = spots.find((l) => l.name === selectedLoc) || spots[0];
      await createAlert(
        {
          corridor,
          location_name: loc.name,
          lat: loc.lat,
          lon: loc.lon,
          disruption_type: disruptionType,
          severity,
          description: description.trim(),
          alternate_route_available: true,
        },
        adminKey
      );
      setDescription("");
      onAlertsChanged();
      setAdminTab("manage");
    } catch {
      alert("Failed to publish alert. Check your authority passcode or backend connection.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (alertId) => {
    try {
      await resolveAlert(alertId, adminKey);
      onAlertsChanged();
    } catch {
      alert("Could not clear alert. Verify your authority session.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl text-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-base font-bold flex items-center gap-2 text-[#13294B]">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            Highway Authority Portal (BRO / Police / SDMA)
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isUnlocked ? (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#13294B] shrink-0 mt-0.5" />
              <p>
                Publishing or clearing live Himalayan roadblock alerts is restricted to verified highway safety agencies.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Authority Passcode
              </label>
              <input
                type="password"
                required
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                placeholder="Enter agency passcode"
                className="w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#13294B]"
              />
              {authError && <p className="text-xs text-red-600 mt-1.5 font-medium">{authError}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={verifying}
                className="px-4 py-2 rounded-lg bg-[#13294B] hover:bg-[#1c3b6b] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {verifying ? "Verifying..." : "Unlock Portal"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex gap-2">
                <button
                  onClick={() => setAdminTab("publish")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    adminTab === "publish"
                      ? "bg-[#13294B] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <PlusCircle className="w-3.5 h-3.5" /> Publish Alert
                </button>
                <button
                  onClick={() => setAdminTab("manage")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    adminTab === "manage"
                      ? "bg-[#13294B] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Active Alerts ({activeDisruptions.length})
                </button>
              </div>
              <button
                onClick={handleLogout}
                className="text-xs text-slate-500 hover:text-red-600 underline cursor-pointer"
              >
                Lock Portal
              </button>
            </div>

            {adminTab === "publish" ? (
              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">National Highway</label>
                    <select
                      value={corridor}
                      onChange={(e) => handleCorridorChange(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      {Object.keys(HIGHWAY_HOTSPOTS).map((nh) => (
                        <option key={nh} value={nh}>{nh}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Checkpoint / Zone</label>
                    <select
                      value={selectedLoc}
                      onChange={(e) => setSelectedLoc(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      {(HIGHWAY_HOTSPOTS[corridor] || []).map((l) => (
                        <option key={l.name} value={l.name}>{l.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Disruption Type</label>
                    <select
                      value={disruptionType}
                      onChange={(e) => setDisruptionType(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      <option value="Roadwork">Roadwork</option>
                      <option value="Landslide Blockage">Landslide Blockage</option>
                      <option value="Rockfall Watch">Rockfall Watch</option>
                      <option value="Heavy Traffic / Bottleneck">Heavy Traffic / Bottleneck</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Severity</label>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    >
                      <option value="Low">Low</option>
                      <option value="Moderate">Moderate</option>
                      <option value="High">High</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Official Advisory Details</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g., Shooting stones reported near Ramban Mehar; single-lane traffic active."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-[#13294B] hover:bg-[#1c3b6b] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? "Publishing..." : "Publish Live Alert"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {activeDisruptions.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No active road disruptions on this corridor.
                  </p>
                ) : (
                  activeDisruptions.map((d) => (
                    <div
                      key={d.id}
                      className="border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-3 bg-slate-50"
                    >
                      <div className="text-xs">
                        <p className="font-bold text-slate-900">
                          {d.location_name} <span className="text-purple-700 font-semibold">({d.corridor})</span>
                        </p>
                        <p className="text-slate-600 mt-0.5">{d.disruption_type} • {d.description}</p>
                      </div>
                      <button
                        onClick={() => handleResolve(d.id)}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Mark Cleared
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

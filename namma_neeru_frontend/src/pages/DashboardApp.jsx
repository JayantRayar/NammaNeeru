import { useState, useEffect, useCallback } from "react";
import Navbar from "../components/shared/Navbar";
import Card from "../components/shared/Card";
import Badge from "../components/shared/Badge";
import Button from "../components/shared/Button";
import BengaluruHeatmap from "../components/BengaluruHeatmap";
import MapboxWrapper from "../components/maps/MapboxWrapper";
import { getAllBookings } from "../services/bookingService";
import {
  assignBookingToWorker,
  fetchAllCustomers,
  fetchAllWorkers,
  fetchOfficialAnalytics,
  fetchPriorityAllocation,
  fetchWards,
  predictWardRisk,
  reverseGeocodeCoords,
  updateUserStatus,
} from "../services/apiService";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  LayoutDashboard,
  Activity,
  Truck,
  AlertTriangle,
  Users,
  Settings,
  Download,
  MapPin,
  LocateFixed,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

const LocationPill = ({ status, locationName }) => {
  const states = {
    idle: { icon: LocateFixed, text: "Detecting location…", color: "text-content-secondary bg-slate-100" },
    locating: { icon: LocateFixed, text: "Getting GPS fix…", color: "text-blue-600 bg-blue-50", animate: true },
    geocoding: { icon: MapPin, text: "Identifying ward…", color: "text-blue-600 bg-blue-50", animate: true },
    ready: { icon: MapPin, text: locationName, color: "text-emerald-700 bg-emerald-50" },
    error: { icon: WifiOff, text: "Location unavailable", color: "text-red-500 bg-red-50" },
  };
  const s = states[status] || states.idle;
  return (
    <span className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${s.color}`}>
      <s.icon className={`w-3.5 h-3.5 ${s.animate ? "animate-pulse" : ""}`} />
      {s.text}
    </span>
  );
};

const SidebarItem = ({ icon: Icon, label, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full text-left flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-colors ${
      active
        ? "bg-blue-50 text-primary-blue font-medium"
        : "text-content-secondary hover:bg-slate-50 hover:text-content-primary"
    }`}
  >
    <Icon className={`w-5 h-5 ${active ? "text-primary-blue" : ""}`} />
    <span className="text-sm">{label}</span>
  </button>
);

const DashboardApp = () => {
  const [activeTab, setActiveTab] = useState("Dashboard");
  const [analytics, setAnalytics] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [priorityData, setPriorityData] = useState({ priority_wards: [], priority_bookings: [] });
  const [wardsList, setWardsList] = useState([]);
  const [assignSelections, setAssignSelections] = useState({});

  const [aiInsights, setAiInsights] = useState([]);
  const [loadingInsights, setLoadingInsights] = useState(true);
  const [locationStatus, setLocationStatus] = useState("idle");
  const [locationName, setLocationName] = useState("");
  const [locationError, setLocationError] = useState("");

  const loadDashboardData = useCallback(async () => {
    try {
      const [ana, bks, wks, custs, prio, wrds] = await Promise.all([
        fetchOfficialAnalytics().catch(() => null),
        getAllBookings().catch(() => []),
        fetchAllWorkers().catch(() => []),
        fetchAllCustomers().catch(() => []),
        fetchPriorityAllocation(20).catch(() => ({ priority_wards: [], priority_bookings: [] })),
        fetchWards().catch(() => ({ wards: [] })),
      ]);
      if (ana) setAnalytics(ana);
      setBookings(Array.isArray(bks) ? bks : []);
      setWorkers(Array.isArray(wks) ? wks : []);
      setCustomers(Array.isArray(custs) ? custs : []);
      setPriorityData(prio);
      setWardsList(wrds.wards || []);
    } catch {
      toast.error("Failed to load some dashboard data");
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const loadWardPrediction = async (wardName) => {
    if (!wardName) return;
    setLoadingInsights(true);
    setLocationError("");
    setLocationName(wardName);
    setLocationStatus("ready");
    try {
      const data = await predictWardRisk(wardName);
      if (data.error) {
        setLocationError(data.error);
        setAiInsights([]);
      } else {
        setAiInsights([{ ...data, area: data.ward_name || wardName }]);
      }
    } catch {
      setLocationError("Failed to reach prediction service.");
    } finally {
      setLoadingInsights(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLocationStatus("locating");
      setLoadingInsights(true);
      let coords;
      try {
        coords = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
          })
        );
      } catch (err) {
        if (!cancelled) {
          setLocationStatus("error");
          setLocationError(err.code === 1 ? "Location permission denied." : "Could not determine location.");
          setLoadingInsights(false);
        }
        return;
      }

      if (cancelled) return;
      setLocationStatus("geocoding");
      let wardName = "Unknown Area";
      try {
        const rev = await reverseGeocodeCoords(coords.coords.latitude, coords.coords.longitude);
        wardName = rev.ward;
      } catch {
        // handled below
      }
      if (cancelled) return;
      setLocationName(wardName);
      setLocationStatus("ready");
      try {
        const data = await predictWardRisk(wardName);
        if (!cancelled) {
          if (data.error) {
            setLocationError(data.error);
            setAiInsights([]);
          } else {
            setAiInsights([{ ...data, area: data.ward_name || wardName }]);
          }
        }
      } catch {
        if (!cancelled) {
          setLocationError("Failed to reach prediction service.");
        }
      } finally {
        if (!cancelled) setLoadingInsights(false);
      }
    };

    if (!navigator.geolocation) {
      setLocationStatus("error");
      setLocationError("Geolocation unsupported.");
      setLoadingInsights(false);
    } else {
      run();
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleUserStatus = async (role, user) => {
    try {
      await updateUserStatus(role, user.id, !user.is_active);
      toast.success(`${role} #${user.id} ${!user.is_active ? "activated" : "deactivated"}`);
      loadDashboardData();
    } catch (err) {
      toast.error(err.message || "Failed to update status");
    }
  };

  const handleAssignBooking = async (bookingId) => {
    const workerId = Number(assignSelections[bookingId]);
    if (!workerId) {
      toast.error("Select a worker first");
      return;
    }
    try {
      await assignBookingToWorker(bookingId, workerId);
      toast.success(`Booking #${bookingId} assigned to worker #${workerId}`);
      loadDashboardData();
    } catch (err) {
      toast.error(err.message || "Assignment failed");
    }
  };

  const handleExportCsv = () => {
    const headers = ["ID", "Customer", "Mobile", "Address", "Capacity_L", "Type", "Amount", "Status", "Worker_ID", "Created_At"];
    const rows = bookings.map((b) => [
      b.id,
      `"${(b.customer_name || "").replace(/"/g, '""')}"`,
      b.mobile_number,
      `"${(b.detailed_address || "").replace(/"/g, '""')}"`,
      b.water_capacity,
      b.delivery_type,
      b.payment_amount,
      b.booking_status,
      b.worker_id ?? "",
      b.created_at,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nammaneeru_bookings_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Bookings CSV report downloaded");
  };

  const chartData = analytics?.daily_trend?.length ? analytics.daily_trend : [];

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <Navbar />

      <div className="flex flex-1 max-w-[1600px] w-full mx-auto">
        {/* SIDEBAR */}
        <aside className="w-64 border-r border-surface-border bg-white hidden lg:flex flex-col p-4 shrink-0">
          <div className="space-y-1 mt-4">
            <SidebarItem icon={LayoutDashboard} label="Dashboard" active={activeTab === "Dashboard"} onClick={() => setActiveTab("Dashboard")} />
            <SidebarItem icon={Activity} label="Live Monitoring" active={activeTab === "Live Monitoring"} onClick={() => setActiveTab("Live Monitoring")} />
            <SidebarItem icon={Truck} label="Tankers" active={activeTab === "Tankers"} onClick={() => setActiveTab("Tankers")} />
            <SidebarItem icon={AlertTriangle} label="Crisis Prediction" active={activeTab === "Crisis Prediction"} onClick={() => setActiveTab("Crisis Prediction")} />
            <SidebarItem icon={Users} label="User Management" active={activeTab === "User Management"} onClick={() => setActiveTab("User Management")} />
            <SidebarItem icon={Settings} label="Reports & Settings" active={activeTab === "Reports & Settings"} onClick={() => setActiveTab("Reports & Settings")} />
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="flex-1 p-6 lg:p-8 flex flex-col gap-6 overflow-y-auto">
          {/* Mobile Tab Bar */}
          <div className="flex lg:hidden gap-2 overflow-x-auto pb-2">
            {["Dashboard", "Live Monitoring", "Tankers", "Crisis Prediction", "User Management", "Reports & Settings"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${activeTab === tab ? "bg-primary-blue text-white" : "bg-white border border-surface-border text-content-secondary"}`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3 mb-1">
            <h2 className="text-2xl font-bold text-content-primary">{activeTab}</h2>
            <button
              onClick={loadDashboardData}
              className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-surface-border shadow-sm text-sm font-medium hover:bg-slate-50"
            >
              <RefreshCw className="w-4 h-4 text-primary-blue" /> Refresh Data
            </button>
          </div>

          {activeTab === "Dashboard" && (
            <>
              {/* TOP METRICS (Real PostgreSQL + ML) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <h3 className="text-sm text-content-secondary">Available Tankers</h3>
                  <p className="text-3xl font-bold text-content-primary mt-2">
                    {analytics ? analytics.available_workers : "—"}
                  </p>
                  <p className="text-xs text-content-secondary mt-2">
                    {analytics ? `${analytics.total_workers} total registered` : "Loading..."}
                  </p>
                </Card>
                <Card>
                  <h3 className="text-sm text-content-secondary">High-Risk Wards (ML)</h3>
                  <p className="text-3xl font-bold text-content-primary mt-2">
                    {analytics ? analytics.crisis_zones_count : "—"}
                  </p>
                  <p className="text-xs text-content-secondary mt-2">XGBoost ward classification</p>
                </Card>
                <Card>
                  <h3 className="text-sm text-content-secondary">Avg. Delivery Time</h3>
                  <p className="text-3xl font-bold text-content-primary mt-2">
                    {analytics?.avg_delivery_minutes != null ? `${analytics.avg_delivery_minutes} min` : "N/A"}
                  </p>
                  <p className="text-xs text-content-secondary mt-2">From completed timestamps</p>
                </Card>
                <Card>
                  <h3 className="text-sm text-content-secondary">Total Bookings</h3>
                  <p className="text-3xl font-bold text-content-primary mt-2">
                    {analytics ? analytics.total_bookings : "—"}
                  </p>
                  <p className="text-xs text-content-secondary mt-2">
                    {analytics ? `${analytics.completed_bookings} completed · ${analytics.pending_bookings} pending` : "Loading..."}
                  </p>
                </Card>
              </div>

              {/* MAP + LIVE FEED */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 flex flex-col min-h-[450px] p-0 overflow-hidden relative">
                  <div className="p-5 border-b border-surface-border flex justify-between items-center bg-white z-10">
                    <h3 className="font-bold text-content-primary">Bengaluru Water Status Map (ML)</h3>
                    <Badge>XGBoost Model</Badge>
                  </div>
                  <div className="flex-1 relative min-h-[380px]">
                    <BengaluruHeatmap />
                  </div>
                </Card>

                <Card className="flex flex-col">
                  <h3 className="font-bold text-content-primary mb-4 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary-blue" /> Recent Bookings Feed
                  </h3>
                  {bookings.length === 0 ? (
                    <div className="text-center py-10 text-content-secondary text-sm">No bookings recorded yet.</div>
                  ) : (
                    <div className="space-y-3 overflow-y-auto max-h-[380px]">
                      {bookings.slice(0, 8).map((b) => (
                        <div key={b.id} className="flex justify-between items-start border-l-2 border-primary-blue pl-3 py-1 text-xs">
                          <div>
                            <p className="font-bold text-content-primary">#{b.id} · {b.customer_name}</p>
                            <p className="text-content-secondary">{b.detailed_address} ({b.water_capacity}L)</p>
                          </div>
                          <Badge variant={b.booking_status === "completed" ? "success" : b.booking_status === "accepted" ? "warning" : "default"}>
                            {b.booking_status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              {/* DEMAND VS SUPPLY CHART + AI INSIGHTS */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2">
                  <h3 className="font-bold text-content-primary mb-6">Bookings Demand vs Dispatched Liters</h3>
                  {chartData.length === 0 ? (
                    <div className="h-[250px] flex items-center justify-center text-sm text-content-secondary">
                      No booking trend data yet. Create bookings to populate the chart.
                    </div>
                  ) : (
                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                          <Tooltip />
                          <Line type="monotone" dataKey="demand" name="Requested (L)" stroke="#2563EB" strokeWidth={3} />
                          <Line type="monotone" dataKey="supply" name="Dispatched (L)" stroke="#10B981" strokeWidth={3} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>

                <Card className="flex flex-col">
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="font-bold text-lg text-content-primary">AI Insights</h3>
                    <span className="text-xs font-semibold px-3 py-1 bg-slate-100 rounded-full text-content-secondary">7-20 Days</span>
                  </div>
                  <div className="mb-3">
                    <LocationPill status={locationStatus} locationName={locationName} />
                  </div>
                  {wardsList.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => loadWardPrediction(e.target.value)}
                      className="mb-3 text-xs px-3 py-2 bg-surface border border-surface-border rounded-xl"
                    >
                      <option value="" disabled>Inspect any Bengaluru ward...</option>
                      {wardsList.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  )}
                  {loadingInsights ? (
                    <p className="text-sm text-content-secondary py-6 text-center">Loading prediction...</p>
                  ) : locationError ? (
                    <p className="text-xs text-red-500 py-4">{locationError}</p>
                  ) : aiInsights.map((alert) => (
                    <div key={alert.id} className="border rounded-xl p-4 bg-slate-50">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-bold text-sm">{alert.area}</h4>
                        <Badge variant={alert.risk === "High Risk" ? "danger" : alert.risk === "Medium Risk" ? "warning" : "success"}>
                          {alert.risk}
                        </Badge>
                      </div>
                      <p className="text-xs text-content-secondary mb-2">Confidence: {alert.confidence}</p>
                      <ul className="text-xs space-y-1">
                        {alert.reasons.map((r, i) => <li key={i}>• {r}</li>)}
                      </ul>
                    </div>
                  ))}
                </Card>
              </div>
            </>
          )}

          {activeTab === "Live Monitoring" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="min-h-[420px] p-0 overflow-hidden">
                <div className="p-4 border-b border-surface-border font-bold text-sm">Active Tanker GPS Positions</div>
                <div className="h-[360px]">
                  <MapboxWrapper workers={workers.filter((w) => w.is_available && w.is_active)} />
                </div>
              </Card>
              <Card>
                <h3 className="font-bold text-content-primary mb-4">All Bookings ({bookings.length})</h3>
                <div className="space-y-3 max-h-[360px] overflow-y-auto">
                  {bookings.map((b) => (
                    <div key={b.id} className="p-3 rounded-xl bg-slate-50 border border-surface-border flex justify-between items-center text-xs">
                      <div>
                        <p className="font-bold">#{b.id} · {b.detailed_address}</p>
                        <p className="text-content-secondary">{b.customer_name} · {b.water_capacity}L · {b.delivery_type}</p>
                      </div>
                      <Badge variant={b.booking_status === "completed" ? "success" : b.booking_status === "accepted" ? "warning" : "default"}>
                        {b.booking_status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {activeTab === "Tankers" && (
            <div className="space-y-6">
              <Card>
                <h3 className="font-bold text-content-primary mb-4">Assign Pending Bookings</h3>
                {bookings.filter((b) => b.booking_status === "pending").length === 0 ? (
                  <p className="text-sm text-content-secondary">No pending bookings awaiting assignment.</p>
                ) : (
                  <div className="space-y-3">
                    {bookings.filter((b) => b.booking_status === "pending").map((b) => (
                      <div key={b.id} className="flex flex-wrap justify-between items-center gap-3 p-3 bg-slate-50 rounded-xl text-xs">
                        <div>
                          <p className="font-bold">#{b.id} · {b.detailed_address}</p>
                          <p className="text-content-secondary">{b.water_capacity}L · {b.delivery_type} · Priority {b.priority_score}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={assignSelections[b.id] || ""}
                            onChange={(e) => setAssignSelections((prev) => ({ ...prev, [b.id]: e.target.value }))}
                            className="border border-surface-border rounded-lg px-2 py-1.5 bg-white"
                          >
                            <option value="">Select active worker...</option>
                            {workers.filter((w) => w.is_active && w.is_available).map((w) => (
                              <option key={w.id} value={w.id}>{w.user} ({w.vehicle || `#${w.id}`})</option>
                            ))}
                          </select>
                          <Button size="sm" onClick={() => handleAssignBooking(b.id)}>Assign</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <h3 className="font-bold text-content-primary mb-4">Registered Tanker Fleet ({workers.length})</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-surface-border text-content-secondary">
                        <th className="py-2">Driver</th>
                        <th className="py-2">Vehicle</th>
                        <th className="py-2">Capacity</th>
                        <th className="py-2">Availability</th>
                        <th className="py-2">Account</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workers.map((w) => (
                        <tr key={w.id} className="border-b border-surface-border">
                          <td className="py-2.5 font-semibold">{w.user} ({w.mobile})</td>
                          <td className="py-2.5">{w.vehicle || "—"}</td>
                          <td className="py-2.5">{w.capacity_liters}L</td>
                          <td className="py-2.5"><Badge variant={w.is_available ? "success" : "default"}>{w.is_available ? "Online" : "Offline"}</Badge></td>
                          <td className="py-2.5"><Badge variant={w.is_active ? "success" : "danger"}>{w.is_active ? "Active" : "Deactivated"}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {activeTab === "Crisis Prediction" && (
            <Card>
              <h3 className="font-bold text-content-primary mb-4">ML Priority Ward Allocation</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-surface-border text-content-secondary">
                      <th className="py-2">Ward</th>
                      <th className="py-2">Subdivision</th>
                      <th className="py-2">Risk Level</th>
                      <th className="py-2">Risk Score</th>
                      <th className="py-2">Supply Hrs/Day</th>
                      <th className="py-2">Consumption (ML)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priorityData.priority_wards.map((w) => (
                      <tr key={w.ward_number} className="border-b border-surface-border">
                        <td className="py-2 font-semibold">{w.ward_name}</td>
                        <td className="py-2">{w.subdivision}</td>
                        <td className="py-2">
                          <Badge variant={w.prediction === 2 ? "danger" : w.prediction === 1 ? "warning" : "success"}>{w.risk}</Badge>
                        </td>
                        <td className="py-2 font-bold">{w.risk_score}%</td>
                        <td className="py-2">{w.supply_hours}h</td>
                        <td className="py-2">{w.consumption_ml}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {activeTab === "User Management" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <h3 className="font-bold text-content-primary mb-4">Customers ({customers.length})</h3>
                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {customers.map((c) => (
                    <div key={c.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-xl text-xs">
                      <div>
                        <p className="font-bold">{c.user}</p>
                        <p className="text-content-secondary">{c.mobile} {c.email && `· ${c.email}`}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => handleToggleUserStatus("customer", c)}>
                        {c.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <h3 className="font-bold text-content-primary mb-4">Tanker Workers ({workers.length})</h3>
                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {workers.map((w) => (
                    <div key={w.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-xl text-xs">
                      <div>
                        <p className="font-bold">{w.user}</p>
                        <p className="text-content-secondary">{w.mobile} · {w.vehicle || "No vehicle"}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => handleToggleUserStatus("worker", w)}>
                        {w.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {activeTab === "Reports & Settings" && (
            <div className="space-y-6">
              <Card className="flex flex-wrap justify-between items-center gap-4">
                <div>
                  <h3 className="font-bold text-content-primary">Export Bookings Report (CSV)</h3>
                  <p className="text-xs text-content-secondary mt-1">Download all PostgreSQL booking records ({bookings.length} rows).</p>
                </div>
                <Button onClick={handleExportCsv}>
                  <Download className="w-4 h-4 mr-2" /> Export CSV
                </Button>
              </Card>
              <Card>
                <h3 className="font-bold text-content-primary mb-3">System & External Integration Status</h3>
                <ul className="text-xs space-y-2 text-content-secondary">
                  <li>• PostgreSQL Database: <span className="font-bold text-emerald-700">Connected</span></li>
                  <li>• XGBoost Ward Risk Model: <span className="font-bold text-emerald-700">Active (201+ Bengaluru wards)</span></li>
                  <li>• External Reservoir Scraper (`data/reservoir_levels.csv`): <span className="font-bold text-amber-700">Unavailable (empty dataset)</span></li>
                  <li>• Payment Gateway: <span className="font-bold text-amber-700">Not integrated (Pay on Delivery)</span></li>
                </ul>
              </Card>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default DashboardApp;

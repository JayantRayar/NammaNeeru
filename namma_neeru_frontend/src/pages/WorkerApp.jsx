import { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/shared/Navbar';
import Card from '../components/shared/Card';
import Button from '../components/shared/Button';
import Badge from '../components/shared/Badge';
import MapboxWrapper from '../components/maps/MapboxWrapper';
import {
  getPendingBookings,
  getAssignedBookings,
  getWorkerHistory,
  acceptBooking,
  rejectBooking,
  completeBooking,
} from '../services/bookingService';
import {
  optimizeRoute,
  updateWorkerAvailability,
  updateWorkerLocation,
} from '../services/apiService';
import { Navigation, ShieldCheck, TrendingUp, LocateFixed, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

const WorkerApp = () => {
  const [isOnline, setIsOnline] = useState(true);
  const [workerLoc, setWorkerLoc] = useState({ lat: 12.9716, lng: 77.5946 });
  const [pendingBookings, setPendingBookings] = useState([]);
  const [assignedBookings, setAssignedBookings] = useState([]);
  const [historyData, setHistoryData] = useState({ bookings: [], completed_count: 0, total_earnings: 0, today_earnings: 0 });
  const [optimizedRoute, setOptimizedRoute] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadWorkerData = useCallback(async () => {
    try {
      const [pending, assigned, history] = await Promise.all([
        getPendingBookings().catch(() => []),
        getAssignedBookings().catch(() => []),
        getWorkerHistory().catch(() => ({ bookings: [], completed_count: 0, total_earnings: 0, today_earnings: 0 })),
      ]);
      setPendingBookings(Array.isArray(pending) ? pending : []);
      const assignedList = Array.isArray(assigned) ? assigned : [];
      setAssignedBookings(assignedList);
      setHistoryData(history);

      // Run route optimization for assigned deliveries with coordinates
      const stops = assignedList
        .filter((b) => b.delivery_lat != null && b.delivery_lng != null)
        .map((b) => ({ id: b.id, lat: b.delivery_lat, lng: b.delivery_lng, label: b.detailed_address }));
      if (stops.length > 0) {
        const routeRes = await optimizeRoute(workerLoc, stops).catch(() => null);
        setOptimizedRoute(routeRes);
      } else {
        setOptimizedRoute(null);
      }
    } finally {
      setLoading(false);
    }
  }, [workerLoc]);

  useEffect(() => {
    loadWorkerData();
  }, [loadWorkerData]);

  const handleToggleOnline = async () => {
    const next = !isOnline;
    try {
      await updateWorkerAvailability(next);
      setIsOnline(next);
      toast.success(next ? 'You are now Online and visible to customers' : 'You are now Offline');
    } catch (err) {
      toast.error(err.message || 'Failed to update availability');
    }
  };

  const handleUpdateLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          await updateWorkerLocation(latitude, longitude);
          setWorkerLoc({ lat: latitude, lng: longitude });
          toast.success('GPS location updated');
        } catch (err) {
          toast.error(err.message || 'Failed to update location');
        }
      },
      () => toast.error('Location permission denied')
    );
  };

  const handleAccept = async (id) => {
    try {
      await acceptBooking(id);
      toast.success(`Booking #${id} accepted`);
      loadWorkerData();
    } catch (err) {
      toast.error(err.message || 'Failed to accept booking');
    }
  };

  const handleReject = async (id) => {
    try {
      await rejectBooking(id);
      toast.info(`Booking #${id} declined`);
      loadWorkerData();
    } catch (err) {
      toast.error(err.message || 'Failed to decline booking');
    }
  };

  const handleComplete = async (id) => {
    try {
      await completeBooking(id);
      toast.success(`Delivery #${id} marked completed!`);
      loadWorkerData();
    } catch (err) {
      toast.error(err.message || 'Failed to complete delivery');
    }
  };

  const routeCoords = optimizedRoute?.route_coordinates || [workerLoc];

  return (
    <div className="min-h-screen bg-surface pb-20">
      <Navbar />

      <main className="max-w-md mx-auto sm:max-w-2xl lg:max-w-5xl px-4 py-6 flex flex-col gap-6">
        {/* TOP DASHBOARD CARD */}
        <div className="bg-primary-blue rounded-3xl p-6 text-white relative overflow-hidden shadow-premium">
          <div className="absolute -right-10 -bottom-10 opacity-20 w-40 h-40 bg-white rounded-full blur-2xl"></div>

          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-sm font-medium text-white/80">Today&apos;s Earnings</h2>
              <p className="text-4xl font-bold mt-1">₹{historyData.today_earnings}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUpdateLocation}
                className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-md px-3 py-1.5 rounded-full text-xs font-medium transition"
              >
                <LocateFixed className="w-3.5 h-3.5" /> Update GPS
              </button>
              <button
                type="button"
                onClick={handleToggleOnline}
                className="flex items-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-md px-3 py-1.5 rounded-full transition"
              >
                <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-400' : 'bg-red-400'}`}></div>
                <span className="text-sm font-medium">{isOnline ? 'Online' : 'Offline'}</span>
              </button>
            </div>
          </div>

          <div className="flex gap-8">
            <div>
              <p className="text-white/80 text-xs">Completed Orders</p>
              <p className="font-semibold text-lg">{historyData.completed_count}</p>
            </div>
            <div>
              <p className="text-white/80 text-xs">Total Earnings</p>
              <p className="font-semibold text-lg">₹{historyData.total_earnings}</p>
            </div>
          </div>
        </div>

        {/* ASSIGNED DELIVERIES */}
        <div>
          <h3 className="font-bold text-content-primary mb-3">Active Assigned Deliveries ({assignedBookings.length})</h3>
          {assignedBookings.length === 0 ? (
            <Card><p className="text-sm text-content-secondary">No active deliveries assigned to you.</p></Card>
          ) : (
            <div className="space-y-3">
              {assignedBookings.map((b) => (
                <Card key={b.id} className="border-l-4 border-l-emerald-500 flex flex-wrap justify-between items-center gap-4">
                  <div>
                    <h4 className="font-bold text-content-primary text-sm">#{b.id} · {b.detailed_address}</h4>
                    <p className="text-xs text-content-secondary">{b.customer_name} ({b.mobile_number}) · {b.water_capacity}L · ₹{b.payment_amount}</p>
                  </div>
                  <Button size="sm" onClick={() => handleComplete(b.id)} className="bg-emerald-600 hover:bg-emerald-700">
                    <CheckCircle2 className="w-4 h-4 mr-1.5" /> Mark Delivered
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* NEW DELIVERY REQUESTS */}
        <div>
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-content-primary">Pending Delivery Requests (Priority Ranked)</h3>
            <button onClick={loadWorkerData} className="text-xs font-medium text-primary-blue hover:underline">Refresh</button>
          </div>

          <div className="space-y-4">
            {loading ? (
              <Card><p className="text-sm text-content-secondary">Loading pending requests...</p></Card>
            ) : pendingBookings.length === 0 ? (
              <Card><p className="text-sm text-content-secondary">No pending delivery requests right now.</p></Card>
            ) : (
              pendingBookings.map((booking) => (
                <Card key={booking.id} className="border-l-4 border-l-primary-blue">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-primary-blue">
                        <Navigation className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-content-primary text-sm">{booking.detailed_address}</h4>
                        <p className="text-xs text-content-secondary">
                          {booking.water_capacity?.toLocaleString()} Liters · {booking.delivery_type || 'Instant'}
                          {booking.priority_score > 0 && ` · Priority Score: ${booking.priority_score}`}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-medium bg-slate-100 px-2 py-1 rounded text-content-secondary">#{booking.id}</span>
                  </div>

                  <div className="flex justify-between items-end mt-4 pt-4 border-t border-surface-border">
                    <div>
                      <p className="text-xs text-content-secondary">Customer</p>
                      <p className="text-sm font-semibold text-content-primary flex items-center gap-2">
                        {booking.customer_name} <span className="font-bold">₹{booking.payment_amount}</span>
                      </p>
                      <p className="text-xs text-content-secondary mt-0.5">{booking.mobile_number}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="px-3" onClick={() => handleReject(booking.id)}>Decline</Button>
                      <Button variant="primary" size="sm" className="px-6 shadow-premium" onClick={() => handleAccept(booking.id)}>Accept</Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>

        {/* OPTIMIZED ROUTE MAP */}
        <div>
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-content-primary">
              Route Map{' '}
              <span className="text-xs font-normal text-content-secondary">
                {optimizedRoute ? `(Optimized: ${optimizedRoute.total_distance_km} km · ~${optimizedRoute.estimated_duration_mins} min Haversine est.)` : '(No geocoded stops assigned)'}
              </span>
            </h3>
          </div>
          <div className="h-64 rounded-3xl overflow-hidden border border-surface-border shadow-soft relative">
            <MapboxWrapper showRoute={routeCoords.length > 1} routeCoordinates={routeCoords} selectedPin={workerLoc} />
          </div>
        </div>

        {/* BOOKING HISTORY */}
        <div>
          <h3 className="font-bold text-content-primary mb-3">Delivery History</h3>
          <Card>
            {historyData.bookings.length === 0 ? (
              <p className="text-sm text-content-secondary">No delivery history yet.</p>
            ) : (
              <div className="space-y-3">
                {historyData.bookings.slice(0, 10).map((b) => (
                  <div key={b.id} className="flex justify-between items-center pb-3 border-b last:border-b-0 border-surface-border text-xs">
                    <div>
                      <p className="font-bold text-content-primary">#{b.id} · {b.detailed_address}</p>
                      <p className="text-content-secondary">{b.water_capacity}L · ₹{b.payment_amount}</p>
                    </div>
                    <Badge variant={b.booking_status === 'completed' ? 'success' : b.booking_status === 'accepted' ? 'warning' : 'default'}>
                      {b.booking_status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* COMPLIANCE */}
        <div className="grid grid-cols-2 gap-4">
          <Card className="flex flex-col justify-center items-center text-center p-4">
            <ShieldCheck className="w-8 h-8 text-green-500 mb-2" />
            <h4 className="text-sm font-bold">Verified Tanker</h4>
            <p className="text-[10px] text-content-secondary mt-1">BWSSB Registered</p>
          </Card>
          <Card className="flex flex-col justify-center items-center text-center p-4">
            <TrendingUp className="w-8 h-8 text-primary-blue mb-2" />
            <h4 className="text-sm font-bold">{historyData.completed_count} Completed</h4>
            <p className="text-[10px] text-content-secondary mt-1">Real PostgreSQL Stats</p>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default WorkerApp;

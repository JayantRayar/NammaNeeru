import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/shared/Navbar';
import Button from '../components/shared/Button';
import Card from '../components/shared/Card';
import Badge from '../components/shared/Badge';
import MapboxWrapper from '../components/maps/MapboxWrapper';
import { useBookingStore } from '../store/bookingStore';
import { useAuthStore } from '../store/authStore';
import {
  createBooking as createBookingApi,
  getMyBookings,
  submitBookingFeedback,
} from '../services/bookingService';
import {
  fetchAvailableWorkers,
  geocodeAddress,
  reverseGeocodeCoords,
} from '../services/apiService';
import {
  MapPin,
  Droplet,
  Clock,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  MessageSquare,
  Truck,
  LocateFixed,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import truckImg from '../assets/truck.png';

const PRICE_BY_CAPACITY = {
  500: 350,
  1000: 550,
  2000: 850,
  5000: 1650,
};

const BookApp = () => {
  const [searchParams] = useSearchParams();
  const { setBookingState, selectedQuantity, selectedType, createBooking } = useBookingStore();
  const user = useAuthStore((state) => state.user);

  const [address, setAddress] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selectedPin, setSelectedPin] = useState(null);
  const [wardName, setWardName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);

  const [workers, setWorkers] = useState([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState(null);
  const [myBookings, setMyBookings] = useState([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState({});

  const loadData = useCallback(async () => {
    try {
      const [avail, mine] = await Promise.all([
        fetchAvailableWorkers().catch(() => []),
        getMyBookings().catch(() => []),
      ]);
      setWorkers(Array.isArray(avail) ? avail : []);
      setMyBookings(Array.isArray(mine) ? mine : []);
    } catch {
      // handled per call
    }
  }, []);

  useEffect(() => {
    const typeParam = searchParams.get('type');
    if (typeParam && ['Instant', 'Scheduled', 'Emergency'].includes(typeParam)) {
      setBookingState({ selectedType: typeParam });
    }
    loadData();
  }, [searchParams, setBookingState, loadData]);

  // Debounced address autocomplete
  useEffect(() => {
    if (!address || address.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const results = await geocodeAddress(address);
        setSuggestions(results.slice(0, 5));
      } catch {
        setSuggestions([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [address]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setSelectedPin({ lat: latitude, lng: longitude });
        try {
          const rev = await reverseGeocodeCoords(latitude, longitude);
          setAddress(rev.address);
          setWardName(rev.ward);
          toast.success(`Location detected (${rev.ward})`);
        } catch {
          setAddress(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast.error('Location permission denied. Please enter your address or click on the map.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleMapClick = async ({ lat, lng }) => {
    setSelectedPin({ lat, lng });
    try {
      const rev = await reverseGeocodeCoords(lat, lng);
      setAddress(rev.address);
      setWardName(rev.ward);
      setSuggestions([]);
      toast.info(`Pin set: ${rev.ward}`);
    } catch {
      setAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    }
  };

  const handleSelectSuggestion = (item) => {
    setAddress(item.label);
    setSelectedPin({ lat: item.lat, lng: item.lng });
    if (item.ward) setWardName(item.ward);
    setSuggestions([]);
  };

  const estimatedPrice = PRICE_BY_CAPACITY[selectedQuantity] || 850;

  const handleBooking = async () => {
    if (!address.trim()) {
      toast.error('Please enter or select a delivery location');
      return;
    }
    setSubmitting(true);
    try {
      const result = await createBookingApi({
        customer_name: user?.name || 'Customer',
        mobile_number: user?.mobile || '9999999999',
        detailed_address: address.trim(),
        delivery_lat: selectedPin?.lat ?? null,
        delivery_lng: selectedPin?.lng ?? null,
        ward_name: wardName || null,
        water_capacity: selectedQuantity,
        payment_amount: estimatedPrice,
        delivery_type: selectedType,
        special_instructions: instructions.trim() || null,
      });

      createBooking(result.booking_id, {
        address: address.trim(),
        quantity: selectedQuantity,
        type: selectedType,
        amount: estimatedPrice,
      });

      toast.success(`Booking #${result.booking_id} submitted!`, {
        description: `${selectedQuantity}L ${selectedType} tanker (₹${estimatedPrice} · Pay on Delivery).`,
      });
      setAddress('');
      setInstructions('');
      setSuggestions([]);
      loadData();
    } catch (err) {
      toast.error('Booking failed', { description: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFeedbackSubmit = async (bookingId) => {
    const draft = feedbackDrafts[bookingId] || { rating: 5, comment: '' };
    try {
      await submitBookingFeedback(bookingId, draft.rating || 5, draft.comment || '');
      toast.success(`Thank you for rating booking #${bookingId}!`);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to submit feedback');
    }
  };

  const nearestWorker = workers[0] || null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-10">
        {/* HERO SECTION */}
        <div className="flex flex-col lg:flex-row gap-6 items-stretch">
          {/* Left Booking Panel */}
          <div className="w-full lg:w-[400px] shrink-0 flex flex-col">
            <div className="bg-white p-6 rounded-3xl shadow-soft border border-surface-border flex flex-col h-full">
              <h2 className="text-[28px] font-bold text-content-primary mb-1">Book Water Tanker</h2>
              <p className="text-content-secondary text-sm mb-6">Fast. Reliable. Verified.</p>

              <div className="space-y-4 flex-1">
                {/* Location */}
                <div className="space-y-1.5 relative">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-content-primary">Delivery Location</label>
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={locating}
                      className="text-[11px] font-semibold text-primary-blue hover:underline flex items-center gap-1"
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                      {locating ? 'Locating...' : 'Use Current Location'}
                    </button>
                  </div>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary-blue" />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="HSR Layout, Sector 2, Bengaluru"
                      className="w-full pl-9 pr-4 py-3 bg-surface rounded-xl border border-surface-border focus:outline-none focus:ring-2 focus:ring-primary-blue/20 focus:border-primary-blue transition-all text-sm font-medium"
                    />
                  </div>
                  {suggestions.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-surface-border rounded-xl shadow-lg max-h-48 overflow-y-auto">
                      {suggestions.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectSuggestion(s)}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b last:border-b-0 border-surface-border text-content-primary"
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {wardName && (
                    <p className="text-[11px] text-emerald-700 font-medium">Detected Ward/Area: {wardName}</p>
                  )}
                </div>

                {/* Grid for Quantity & Type */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-content-primary">Water Quantity</label>
                    <div className="relative">
                      <Droplet className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary-blue" />
                      <select
                        value={selectedQuantity}
                        onChange={(e) => setBookingState({ selectedQuantity: Number(e.target.value) })}
                        className="w-full pl-9 pr-4 py-3 bg-surface rounded-xl border border-surface-border focus:outline-none focus:ring-2 focus:ring-primary-blue/20 appearance-none text-sm font-bold text-content-primary"
                      >
                        <option value="500">500 Liters</option>
                        <option value="1000">1000 Liters</option>
                        <option value="2000">2000 Liters</option>
                        <option value="5000">5000 Liters</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-content-primary">Delivery Type</label>
                    <div className="relative">
                      <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary-blue" />
                      <select
                        value={selectedType}
                        onChange={(e) => setBookingState({ selectedType: e.target.value })}
                        className="w-full pl-9 pr-4 py-3 bg-surface rounded-xl border border-surface-border focus:outline-none focus:ring-2 focus:ring-primary-blue/20 appearance-none text-sm font-bold text-content-primary"
                      >
                        <option value="Instant">Instant</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Emergency">Emergency (Priority)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Special Instructions */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold text-content-primary">Special Instructions <span className="text-content-secondary font-normal">(Optional)</span></label>
                  <div className="relative">
                    <MessageSquare className="absolute left-3 top-3 w-4 h-4 text-content-secondary" />
                    <textarea
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="E.g., Gate number, landmark, any notes..."
                      className="w-full pl-9 pr-4 py-3 bg-surface rounded-xl border border-surface-border focus:outline-none focus:ring-2 focus:ring-primary-blue/20 focus:border-primary-blue transition-all resize-none h-[70px] text-sm"
                    ></textarea>
                  </div>
                </div>

                <div className="mt-auto pt-3">
                  <Button fullWidth size="lg" className="group py-4 text-base shadow-premium shadow-primary-blue/20" onClick={handleBooking} disabled={submitting}>
                    {submitting ? 'Submitting...' : `Book Tanker Now (₹${estimatedPrice})`}
                    <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Button>
                  <p className="text-[11px] text-center text-content-secondary mt-2">
                    Payment is collected on delivery (no online gateway integration).
                  </p>

                  <div className="flex flex-wrap justify-center items-center pt-3 px-2 gap-x-2 gap-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] text-content-secondary font-medium uppercase tracking-wider">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> Verified Tankers
                    </div>
                    <div className="w-1 h-1 bg-slate-300 rounded-full hidden sm:block"></div>
                    <div className="flex items-center gap-1.5 text-[10px] text-content-secondary font-medium uppercase tracking-wider">
                      <CreditCard className="w-3.5 h-3.5 text-slate-400" /> Pay on Delivery
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Map Section */}
          <div className="flex-1 min-w-0 min-h-[420px] relative rounded-3xl overflow-hidden shadow-soft border border-surface-border bg-slate-50">
            <MapboxWrapper
              workers={workers}
              selectedPin={selectedPin}
              onMapClick={handleMapClick}
            />

            {/* Floating Info Card */}
            <div className="absolute top-6 left-6 bg-white p-4 rounded-2xl shadow-premium border border-surface-border min-w-[220px] flex gap-4 z-10">
              <div className="flex-1">
                <h3 className="font-bold text-content-primary mb-1 text-sm">
                  {nearestWorker ? 'Available Tanker' : 'Tanker Dispatch'}
                </h3>
                <p className="text-xs text-content-secondary mb-2">
                  {nearestWorker ? `${workers.length} tanker(s) online` : 'Waiting for online drivers'}
                </p>
                {nearestWorker && (
                  <div className="flex items-center justify-between pt-2 border-t border-surface-border">
                    <span className="text-xs font-bold text-content-primary">{nearestWorker.vehicle || nearestWorker.user}</span>
                    <div className="flex items-center gap-1 text-[10px] text-green-600 font-bold bg-green-50 px-1.5 py-0.5 rounded">★ {nearestWorker.rating}</div>
                  </div>
                )}
              </div>
              <div className="w-16 h-14 bg-blue-50/50 rounded-xl flex items-center justify-center shrink-0 border border-blue-100/50 p-1">
                <img src={truckImg} alt="Tanker" className="w-full h-auto" />
              </div>
            </div>
          </div>
        </div>

        {/* AVAILABLE TANKERS SECTION */}
        <div className="mt-2">
          <div className="flex justify-between items-end mb-4 px-1">
            <h3 className="text-xl font-bold text-content-primary">Available Tankers ({workers.length})</h3>
            <button onClick={loadData} className="text-sm font-bold text-primary-blue hover:underline">Refresh</button>
          </div>

          {workers.length === 0 ? (
            <Card className="p-6 text-sm text-content-secondary">
              No tankers are currently marked online. You can still place a booking request and an available driver will accept it.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {workers.map((w) => {
                const isSelected = selectedWorkerId === w.id;
                const price = PRICE_BY_CAPACITY[w.capacity_liters] || 850;
                return (
                  <Card key={w.id} className={`flex flex-col p-5 border ${isSelected ? 'border-primary-blue ring-2 ring-primary-blue/20' : 'border-surface-border'}`}>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-14 h-12 bg-slate-50 rounded-xl flex items-center justify-center shrink-0 border border-surface-border p-1">
                        <Truck className="w-6 h-6 text-primary-blue" />
                      </div>
                      <div>
                        <h4 className="font-bold text-content-primary text-sm">{w.vehicle || `Tanker #${w.id}`}</h4>
                        <p className="text-xs text-content-secondary">{w.user} · ★ {w.rating}</p>
                      </div>
                    </div>
                    <div className="text-xs text-content-secondary mb-4">
                      Capacity: <span className="font-bold text-content-primary">{w.capacity_liters}L</span>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-3 border-t border-surface-border">
                      <span className="font-bold text-lg text-content-primary">₹{price}</span>
                      <Button
                        variant={isSelected ? 'outline' : 'primary'}
                        size="sm"
                        onClick={() => {
                          setSelectedWorkerId(w.id);
                          setBookingState({ selectedQuantity: w.capacity_liters || 2000 });
                          toast.info(`Selected ${w.vehicle || w.user} (${w.capacity_liters}L)`);
                        }}
                      >
                        {isSelected ? 'Selected' : 'Select'}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* MY BOOKING HISTORY & FEEDBACK */}
        <div className="pb-12">
          <h3 className="text-xl font-bold text-content-primary mb-4">My Bookings & History</h3>
          {myBookings.length === 0 ? (
            <Card className="p-6 text-sm text-content-secondary">No bookings yet. Submit a tanker request above.</Card>
          ) : (
            <div className="space-y-4">
              {myBookings.map((b) => (
                <Card key={b.id} className="p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <p className="font-bold text-content-primary text-sm">
                        Booking #{b.id} · {b.water_capacity}L ({b.delivery_type})
                      </p>
                      <p className="text-xs text-content-secondary mt-0.5">{b.detailed_address}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={
                        b.booking_status === 'completed' ? 'success' :
                        b.booking_status === 'accepted' ? 'warning' :
                        b.booking_status === 'rejected' ? 'danger' : 'default'
                      }>
                        {b.booking_status}
                      </Badge>
                      <span className="text-sm font-bold text-content-primary">₹{b.payment_amount}</span>
                    </div>
                  </div>
                  <div className="text-xs text-content-secondary flex flex-wrap gap-4">
                    <span>Payment: {b.payment_status === 'paid' ? 'Paid' : 'Pending (Pay on Delivery)'}</span>
                    {b.worker_id && <span>Assigned Driver ID: #{b.worker_id}</span>}
                    {b.feedback_rating && (
                      <span className="text-amber-600 font-semibold flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {b.feedback_rating}/5 {b.feedback_comment && `— "${b.feedback_comment}"`}
                      </span>
                    )}
                  </div>
                  {b.booking_status === 'completed' && !b.feedback_rating && (
                    <div className="pt-3 border-t border-surface-border flex flex-wrap items-center gap-2">
                      <select
                        value={feedbackDrafts[b.id]?.rating ?? 5}
                        onChange={(e) => setFeedbackDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...prev[b.id], rating: Number(e.target.value) },
                        }))}
                        className="text-xs border border-surface-border rounded-lg px-2 py-1.5 bg-surface"
                      >
                        {[5, 4, 3, 2, 1].map((r) => (
                          <option key={r} value={r}>{r} ★</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Leave delivery feedback (optional)"
                        value={feedbackDrafts[b.id]?.comment ?? ''}
                        onChange={(e) => setFeedbackDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...prev[b.id], comment: e.target.value },
                        }))}
                        className="flex-1 min-w-[200px] text-xs border border-surface-border rounded-lg px-3 py-1.5 bg-surface"
                      />
                      <Button size="sm" onClick={() => handleFeedbackSubmit(b.id)}>Submit Feedback</Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default BookApp;

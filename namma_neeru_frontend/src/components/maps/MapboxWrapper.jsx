import React, { useRef, useMemo } from 'react';
import Map, { Marker, Source, Layer } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapPin } from 'lucide-react';
import truckImg from '../../assets/truck.png';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || "";

const INITIAL_VIEW_STATE = {
  longitude: 77.5946,
  latitude: 12.9716,
  zoom: 11,
  pitch: 35,
  bearing: 0
};

const routeLayer = {
  id: 'route-line',
  type: 'line',
  layout: {
    'line-join': 'round',
    'line-cap': 'round'
  },
  paint: {
    'line-color': '#2563EB',
    'line-width': 5,
    'line-opacity': 0.85
  }
};

const MapboxWrapper = ({
  children,
  showRoute = false,
  routeCoordinates = [],
  workers = [],
  selectedPin = null,
  onMapClick = null,
}) => {
  const mapRef = useRef();

  const routeGeoJSON = useMemo(() => {
    if (!showRoute || routeCoordinates.length < 2) return null;
    return {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: routeCoordinates.map(coord => [coord.lng, coord.lat])
      }
    };
  }, [showRoute, routeCoordinates]);

  const markerWorkers = useMemo(
    () => (workers || []).filter((w) => w.current_lat != null && w.current_lng != null),
    [workers]
  );

  if (!MAPBOX_TOKEN || MAPBOX_TOKEN === "dummy_token_to_prevent_crash_in_dev") {
    return (
      <div className="w-full h-full bg-slate-100 rounded-2xl flex flex-col items-center justify-center text-slate-600 p-6 text-center">
        <p className="font-bold mb-1">Mapbox Token Not Configured</p>
        <p className="text-xs text-slate-500 max-w-sm">
          Add <code className="bg-slate-200 px-1 rounded">VITE_MAPBOX_TOKEN</code> in <code className="bg-slate-200 px-1 rounded">.env</code> to enable interactive map tiles.
          {selectedPin && ` Selected coordinates: ${selectedPin.lat.toFixed(4)}, ${selectedPin.lng.toFixed(4)}.`}
        </p>
        {markerWorkers.length > 0 && (
          <p className="text-xs text-primary-blue font-semibold mt-2">
            {markerWorkers.length} active tanker(s) sharing GPS coordinates
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="w-full h-full rounded-2xl overflow-hidden relative">
      <Map
        ref={mapRef}
        initialViewState={
          selectedPin
            ? { ...INITIAL_VIEW_STATE, longitude: selectedPin.lng, latitude: selectedPin.lat, zoom: 13 }
            : INITIAL_VIEW_STATE
        }
        mapStyle="mapbox://styles/mapbox/light-v11"
        mapboxAccessToken={MAPBOX_TOKEN}
        attributionControl={false}
        onClick={(e) => {
          if (onMapClick && e.lngLat) {
            onMapClick({ lat: e.lngLat.lat, lng: e.lngLat.lng });
          }
        }}
      >
        {routeGeoJSON && (
          <Source id="route-source" type="geojson" data={routeGeoJSON}>
            <Layer {...routeLayer} />
          </Source>
        )}

        {markerWorkers.map((w) => (
          <Marker
            key={w.id}
            longitude={w.current_lng}
            latitude={w.current_lat}
            anchor="bottom"
          >
            <div className="relative flex flex-col items-center group cursor-pointer" title={`${w.vehicle || w.user} (${w.capacity_liters}L)`}>
              <div className="bg-white/95 px-2 py-0.5 rounded shadow text-[10px] font-bold text-slate-800 mb-0.5 border border-slate-200">
                {w.vehicle || w.user}
              </div>
              <img src={truckImg} alt="Tanker" className="w-10 h-auto drop-shadow-lg" />
            </div>
          </Marker>
        ))}

        {selectedPin && (
          <Marker longitude={selectedPin.lng} latitude={selectedPin.lat} anchor="bottom">
            <div className="flex flex-col items-center">
              <div className="w-8 h-8 rounded-full bg-red-500 border-2 border-white shadow-lg flex items-center justify-center">
                <MapPin className="w-4 h-4 text-white" />
              </div>
            </div>
          </Marker>
        )}

        {children}
      </Map>
    </div>
  );
};

export default React.memo(MapboxWrapper);

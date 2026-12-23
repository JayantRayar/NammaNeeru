import { useState, useEffect, useMemo } from 'react';
import Map, { Source, Layer } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import wardDataUrl from '../data/BBMP_oldWards.geojson?url';
import { fetchHeatmap } from '../services/apiService';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || "";

const emptyMapStyle = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#ffffff'
      }
    }
  ]
};

const BengaluruHeatmap = ({ selectedSubdivision = "All Areas", onDataLoaded }) => {
  const [rawGeo, setRawGeo] = useState(null);
  const [heatmapData, setHeatmapData] = useState(null);
  const [hoverInfo, setHoverInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(wardDataUrl).then((r) => r.json()),
      fetchHeatmap(selectedSubdivision).catch(() => null),
    ]).then(([geo, ml]) => {
      if (cancelled) return;
      setRawGeo(geo);
      if (ml) {
        setHeatmapData(ml);
        onDataLoaded?.(ml);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSubdivision, onDataLoaded]);

  const geoData = useMemo(() => {
    if (!rawGeo) return null;
    const wardsMap = heatmapData?.wards || {};

    const features = rawGeo.features.map((feature) => {
      const wardName = (feature.properties?.WARD_NAME || "").trim().toUpperCase();
      let mlWard = wardsMap[wardName];
      if (!mlWard && wardName) {
        const matchKey = Object.keys(wardsMap).find(
          (k) => k.includes(wardName) || wardName.includes(k)
        );
        if (matchKey) mlWard = wardsMap[matchKey];
      }

      const riskScore = mlWard ? mlWard.risk_score : -1;
      const prediction = mlWard ? mlWard.prediction : -1;
      const crisisLevel = mlWard ? mlWard.risk : 'No Data';
      const availability =
        prediction === 2 ? 'Very Low' :
        prediction === 1 ? 'Low' :
        prediction === 0 ? 'Good' : 'Unavailable';

      return {
        ...feature,
        properties: {
          ...feature.properties,
          riskScore,
          crisisLevel,
          availability,
          supplyHours: mlWard?.supply_hours ?? null,
          consumptionMl: mlWard?.consumption_ml ?? null,
          subdivision: mlWard?.subdivision ?? null,
        }
      };
    });

    return { ...rawGeo, features };
  }, [rawGeo, heatmapData]);

  const dataLayer = useMemo(() => ({
    id: 'data',
    type: 'fill',
    paint: {
      'fill-color': [
        'case',
        ['<', ['get', 'riskScore'], 0], '#E2E8F0',
        [
          'interpolate',
          ['linear'],
          ['get', 'riskScore'],
          0, '#3B82F6',
          30, '#93C5FD',
          50, '#FEF08A',
          75, '#F97316',
          100, '#EF4444'
        ]
      ],
      'fill-opacity': 0.92,
      'fill-outline-color': '#ffffff'
    }
  }), []);

  const onHover = (event) => {
    const { features, point: { x, y } } = event;
    const hoveredFeature = features && features[0];
    setHoverInfo(hoveredFeature ? { feature: hoveredFeature, x, y } : null);
  };

  if (!MAPBOX_TOKEN || MAPBOX_TOKEN === "dummy_token_to_prevent_crash_in_dev") {
    const summary = heatmapData?.summary;
    return (
      <div className="w-full h-full bg-slate-50 rounded-2xl flex flex-col items-center justify-center text-slate-600 p-5 text-center">
        <p className="font-bold text-sm mb-1">Mapbox Token Not Configured</p>
        <p className="text-xs text-slate-500 mb-3">
          Add <code className="bg-slate-200 px-1 rounded">VITE_MAPBOX_TOKEN</code> to render the interactive GeoJSON map.
        </p>
        {summary && (
          <div className="flex flex-wrap justify-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700 font-semibold">High Risk: {summary.high_risk_count}</span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 font-semibold">Medium Risk: {summary.medium_risk_count}</span>
            <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-700 font-semibold">Low Risk: {summary.low_risk_count}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full h-full relative group">
      <Map
        initialViewState={{
          longitude: 77.5946,
          latitude: 13.00,
          zoom: 10,
          pitch: 0,
          bearing: 0
        }}
        mapStyle={emptyMapStyle}
        mapboxAccessToken={MAPBOX_TOKEN}
        interactiveLayerIds={['data']}
        onMouseMove={onHover}
        onMouseLeave={() => setHoverInfo(null)}
        attributionControl={false}
      >
        {geoData && (
          <Source type="geojson" data={geoData}>
            <Layer {...dataLayer} />
          </Source>
        )}
      </Map>

      {hoverInfo && (
        <div
          className="absolute z-50 bg-white/95 backdrop-blur-md p-3 rounded-xl shadow-premium border border-surface-border pointer-events-none transform -translate-x-1/2 -translate-y-full mt-[-10px]"
          style={{ left: hoverInfo.x, top: hoverInfo.y }}
        >
          <div className="flex flex-col gap-1 min-w-[170px]">
            <h4 className="font-bold text-sm text-content-primary mb-1 border-b border-surface-border pb-1">
              {hoverInfo.feature.properties.WARD_NAME || 'Unknown Ward'}
            </h4>
            <div className="flex justify-between items-center text-xs">
              <span className="text-content-secondary">ML Risk Score:</span>
              <span className="font-bold text-content-primary">
                {hoverInfo.feature.properties.riskScore >= 0 ? `${hoverInfo.feature.properties.riskScore}%` : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-content-secondary">Availability:</span>
              <span className="font-bold text-content-primary">{hoverInfo.feature.properties.availability}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-content-secondary">Crisis Level:</span>
              <span className="font-bold text-content-primary">{hoverInfo.feature.properties.crisisLevel}</span>
            </div>
            {hoverInfo.feature.properties.supplyHours !== null && (
              <div className="flex justify-between items-center text-xs">
                <span className="text-content-secondary">Supply Window:</span>
                <span className="font-bold text-content-primary">{hoverInfo.feature.properties.supplyHours} hrs</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BengaluruHeatmap;

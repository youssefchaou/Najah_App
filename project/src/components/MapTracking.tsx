import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, MapPin, Clock } from 'lucide-react';

// Fix default marker icons
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface MapTrackingProps {
  studentName: string;
  homeAddress: string;
}

// Simulated bus route coordinates (Casablanca area)
const busIcon = L.divIcon({
  html: `<div style="background:#f59e0b;border:2px solid white;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-size:16px;">🚌</div>`,
  className: '',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

const homeIcon = L.divIcon({
  html: `<div style="background:#10b981;border:2px solid white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-size:14px;">🏠</div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const schoolIcon = L.divIcon({
  html: `<div style="background:#3b82f6;border:2px solid white;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-size:14px;">🏫</div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

export default function MapTracking({ studentName, homeAddress }: MapTrackingProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const busMarker = useRef<L.Marker | null>(null);
  const routeLine = useRef<L.Polyline | null>(null);
  const [eta, setEta] = useState(15);
  const [tracking, setTracking] = useState(false);
  const [distance, setDistance] = useState(2.4);
  const intervalRef = useRef<number | null>(null);

  // Simulated route from school to home
  const routeCoords: [number, number][] = [
    [33.5731, -7.5898], // School (Casablanca center)
    [33.5750, -7.5920],
    [33.5780, -7.5950],
    [33.5800, -7.5980],
    [33.5820, -7.6010],
    [33.5830, -7.6040],
    [33.5835, -7.6060], // Home
  ];

  const homeCoord = routeCoords[routeCoords.length - 1];
  const schoolCoord = routeCoords[0];

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView([33.578, -7.598], 14);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    // Home marker
    L.marker(homeCoord, { icon: homeIcon }).addTo(map).bindPopup('Domicile');
    // School marker
    L.marker(schoolCoord, { icon: schoolIcon }).addTo(map).bindPopup('École');

    // Draw route
    const route = L.polyline(routeCoords, { color: '#f59e0b', weight: 4, opacity: 0.6, dashArray: '8, 8' }).addTo(map);

    // Bus marker at start
    const bus = L.marker(routeCoords[0], { icon: busIcon }).addTo(map).bindPopup('Bus scolaire');

    mapInstance.current = map;
    routeLine.current = route;
    busMarker.current = bus;

    setTimeout(() => map.invalidateSize(), 100);

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, []);

  useEffect(() => {
    if (!tracking) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    let step = 0;
    const totalSteps = routeCoords.length - 1;

    intervalRef.current = window.setInterval(() => {
      step++;
      if (step >= totalSteps) {
        // Arrived
        if (intervalRef.current) clearInterval(intervalRef.current);
        setEta(0);
        setDistance(0);
        return;
      }

      const coord = routeCoords[step];
      busMarker.current?.setLatLng(coord);

      // Calculate progress
      const progress = step / totalSteps;
      const remainingDistance = 2.4 * (1 - progress);
      const remainingEta = Math.max(0, Math.round(15 * (1 - progress)));
      setDistance(parseFloat(remainingDistance.toFixed(1)));
      setEta(remainingEta);

      // Update popup
      busMarker.current?.bindPopup(`Bus scolaire — ${remainingEta} min`);
    }, 3000);
  }, [tracking]);

  return (
    <div className="space-y-4">
      {/* Tracking info bar */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
          <Navigation className={`w-5 h-5 text-amber-600 ${tracking ? 'animate-pulse' : ''}`} />
          <div>
            <p className="text-xs text-amber-600 font-medium">Statut</p>
            <p className="text-sm font-bold text-amber-800">{tracking ? 'En route' : 'En attente'}</p>
          </div>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3">
          <Clock className="w-5 h-5 text-blue-600" />
          <div>
            <p className="text-xs text-blue-600 font-medium">ETA</p>
            <p className="text-sm font-bold text-blue-800">{eta} min</p>
          </div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
          <MapPin className="w-5 h-5 text-emerald-600" />
          <div>
            <p className="text-xs text-emerald-600 font-medium">Distance</p>
            <p className="text-sm font-bold text-emerald-800">{distance} km</p>
          </div>
        </div>
      </div>

      {/* Map */}
      <div ref={mapRef} className="w-full h-[400px] rounded-2xl overflow-hidden shadow-md border border-slate-200 z-0" />

      {/* Student info */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-800">{studentName}</p>
            <p className="text-xs text-slate-500 mt-0.5">Adresse: {homeAddress}</p>
          </div>
          <button
            onClick={() => setTracking(t => !t)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
              tracking
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-amber-500 hover:bg-amber-600 text-white'
            }`}
          >
            {tracking ? 'Arrêter le suivi' : 'Démarrer le suivi'}
          </button>
        </div>
      </div>
    </div>
  );
}

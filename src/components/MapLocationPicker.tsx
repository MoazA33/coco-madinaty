import { useEffect, useRef, useState } from 'react';
import { MapPin, Crosshair, Locate } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix default marker icons for Leaflet
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

interface MapLocationPickerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationChange: (lat: number, lng: number) => void;
}

const FIFTH_SETTLEMENT_CENTER: [number, number] = [30.0151115, 31.4208407];

export function MapLocationPicker({
  initialLat,
  initialLng,
  onLocationChange,
}: MapLocationPickerProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [lat, setLat] = useState<number>(initialLat ?? FIFTH_SETTLEMENT_CENTER[0]);
  const [lng, setLng] = useState<number>(initialLng ?? FIFTH_SETTLEMENT_CENTER[1]);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [usingCurrentLocation, setUsingCurrentLocation] = useState(false);
  const [locating, setLocating] = useState(false);

  // Initialize map
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, {
      center: FIFTH_SETTLEMENT_CENTER,
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      dragging: true,
      tap: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    mapInstanceRef.current = map;
    setMapLoaded(true);

    // Set initial marker position
    const initialPosition: [number, number] = [lat, lng];
    const marker = L.marker(initialPosition, { draggable: true }).addTo(map);
    markerRef.current = marker;

    marker.on('dragend', (e) => {
      const position = e.target.getLatLng();
      const newLat = Number(position.lat.toFixed(6));
      const newLng = Number(position.lng.toFixed(6));
      setLat(newLat);
      setLng(newLng);
      onLocationChange(newLat, newLng);
    });

    // Click on map to move marker
    map.on('click', (e) => {
      const newLat = Number(e.latlng.lat.toFixed(6));
      const newLng = Number(e.latlng.lng.toFixed(6));
      setLat(newLat);
      setLng(newLng);
      onLocationChange(newLat, newLng);
      marker.setLatLng([newLat, newLng]);
    });

    // Cleanup
    return () => {
      map.off();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [onLocationChange]);

  // Update marker when lat/lng change externally
  useEffect(() => {
    if (markerRef.current && mapInstanceRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapInstanceRef.current.panTo([lat, lng]);
    }
  }, [lat, lng]);

  const handleUseCurrentLocation = async () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    setLocating(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        });
      });

      const newLat = Number(position.coords.latitude.toFixed(6));
      const newLng = Number(position.coords.longitude.toFixed(6));

      setLat(newLat);
      setLng(newLng);
      setUsingCurrentLocation(true);
      onLocationChange(newLat, newLng);

      if (markerRef.current && mapInstanceRef.current) {
        markerRef.current.setLatLng([newLat, newLng]);
        mapInstanceRef.current.setView([newLat, newLng], 17);
      }
    } catch (err) {
      alert('Unable to get your location. Please enable location permissions or drag the pin manually.');
    } finally {
      setLocating(false);
    }
  };

  const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;

  return (
    <div className="rounded-xl border border-[#E5E3DC] bg-white overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[#E5E3DC] px-3 py-2 bg-[#F2F1ED]">
        <span className="text-xs font-semibold text-[#1F4E3D] flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          Exact Location (Drag pin or use current location)
        </span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] font-medium text-[#1F4E3D] hover:underline flex items-center gap-1"
        >
          <Crosshair className="h-3 w-3" aria-hidden="true" />
          View on Google Maps
        </a>
      </div>

      <div ref={mapRef} className="h-64 w-full" style={{ zIndex: 1 }} />

      {mapLoaded && (
        <div className="p-3 border-t border-[#E5E3DC] bg-[#FAFAF8]">
          <div className="flex items-center justify-between gap-2 text-xs text-[#52514B] mb-2">
            <span>Lat: {lat.toFixed(6)}</span>
            <span>Lng: {lng.toFixed(6)}</span>
          </div>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4D1C7] bg-white px-3 py-2 text-sm font-medium text-[#161614] hover:bg-[#EFECE6] cursor-pointer disabled:opacity-50"
          >
            <Locate className={`h-4 w-4 ${locating ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{locating ? 'Locating...' : 'Use My Current Location'}</span>
          </button>
        </div>
      )}

      {!mapLoaded && (
        <div className="h-64 w-full flex items-center justify-center bg-[#EFECE6]">
          <div className="text-center text-[#52514B]">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#1F4E3D] border-t-transparent mx-auto mb-2" />
            Loading map...
          </div>
        </div>
      )}
    </div>
  );
}
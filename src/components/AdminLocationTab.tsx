import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { SiteConfig } from '../types/puskesmas';
import {
  buildGoogleMapsDirectionsUrl,
  formatCoordinates,
  isValidLatLng,
  parseCoordinateInput,
} from '../utils/coordinates';
import { notifyIfMapsQuotaExceeded } from '../utils/mapsQuota';
import { GoogleMapsPinLogo } from './GoogleMapsPinLogo';

interface AdminLocationTabProps {
  config: SiteConfig;
  token: string;
  onConfigSaved: (updated: SiteConfig) => void;
}

interface FocusTarget {
  lat: number;
  lng: number;
  zoom?: number;
  seq: number;
}

const INDONESIA_OVERVIEW: google.maps.LatLngLiteral = { lat: -2.5, lng: 118.0 };

function roundCoord(val: number): number {
  return Math.round(val * 1_000_000) / 1_000_000;
}

function formatTimestampShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

const MapCameraController: React.FC<{ focusTarget: FocusTarget | null }> = ({ focusTarget }) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    if (typeof focusTarget.zoom === 'number') {
      map.setZoom(focusTarget.zoom);
    }
  }, [map, focusTarget]);

  return null;
};

interface PlaceSearchPickerProps {
  onPickPlace: (coords: google.maps.LatLngLiteral, formattedAddress?: string) => void;
}

const PlaceSearchPicker: React.FC<PlaceSearchPickerProps> = ({ onPickPlace }) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(query, {
    language: 'id',
    region: 'ID',
    includedRegionCodes: ['id'],
  });

  useEffect(() => {
    if (!dropdownOpen) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [dropdownOpen]);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setPickError(null);
      const label = suggestion.placePrediction.text.text;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: ['location', 'formattedAddress', 'displayName'],
        });
        const loc = place.location;
        resetSession();
        setDropdownOpen(false);
        setQuery(label);
        if (loc) {
          onPickPlace(
            { lat: roundCoord(loc.lat()), lng: roundCoord(loc.lng()) },
            place.formattedAddress || place.displayName || label
          );
        } else {
          setPickError('Lokasi terpilih tidak memiliki koordinat titik pasti. Silakan klik langsung pada peta.');
        }
      } catch (err: unknown) {
        notifyIfMapsQuotaExceeded(err);
        setPickError('Gagal mengambil koordinat lokasi dari pencarian. Anda dapat mengklik langsung pada peta.');
      }
    },
    [placesLib, resetSession, onPickPlace]
  );

  return (
    <div ref={containerRef} className="space-y-1.5">
      <label htmlFor="admin-place-search" className="block text-xs font-semibold text-slate-700">
        Cari Alamat / Desa / Kecamatan di Google Maps
      </label>
      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id="admin-place-search"
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setDropdownOpen(true);
            setPickError(null);
          }}
          onFocus={() => setDropdownOpen(true)}
          placeholder="Ketik nama kecamatan, puskesmas, atau desa..."
          className={`w-full pl-9 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 ${
            query ? 'pr-9' : 'pr-3'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDropdownOpen(false);
              setPickError(null);
              resetSession();
            }}
            aria-label="Hapus teks pencarian lokasi"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        {dropdownOpen && (suggestions.length > 0 || isLoading) && (
          <div
            role="listbox"
            aria-label="Saran lokasi fasilitas"
            className="absolute left-0 right-0 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg z-30 max-h-56 overflow-y-auto divide-y divide-slate-100"
          >
            {isLoading && suggestions.length === 0 ? (
              <p className="px-3.5 py-2.5 text-xs text-slate-500">Mencari lokasi...</p>
            ) : (
              suggestions.map((item) => {
                const pred = item.placePrediction;
                if (!pred) return null;
                return (
                  <button
                    key={pred.placeId || pred.text.text}
                    type="button"
                    role="option"
                    onClick={() => void handleSelect(item)}
                    className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 hover:bg-slate-50 flex items-start gap-2"
                  >
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{pred.text.text}</span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
      {pickError && <p className="text-xs text-rose-700">{pickError}</p>}
    </div>
  );
};

interface InteractiveMapPickerProps {
  draftCoords: google.maps.LatLngLiteral | null;
  zoom: number;
  primaryColor: string;
  facilityName: string;
  focusTarget: FocusTarget | null;
  onCoordsPicked: (coords: google.maps.LatLngLiteral) => void;
  onPlaceFound: (coords: google.maps.LatLngLiteral, formattedAddress?: string) => void;
}

const InteractiveMapPicker: React.FC<InteractiveMapPickerProps> = ({
  draftCoords,
  zoom,
  primaryColor,
  facilityName,
  focusTarget,
  onCoordsPicked,
  onPlaceFound,
}) => {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const apiFailed =
    loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE;

  const initialCenter = useMemo(() => draftCoords || INDONESIA_OVERVIEW, []); // eslint-disable-line react-hooks/exhaustive-deps
  const initialZoom = useMemo(() => (draftCoords ? zoom : 5), []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleMapClick(e: MapMouseEvent) {
    const pt = e.detail?.latLng;
    if (!pt) return;
    onCoordsPicked({ lat: roundCoord(pt.lat), lng: roundCoord(pt.lng) });
  }

  function handleMarkerDragEnd(e: google.maps.MapMouseEvent) {
    const ll = e.latLng;
    if (!ll) return;
    const lat = typeof ll.lat === 'function' ? ll.lat() : (ll as unknown as google.maps.LatLngLiteral).lat;
    const lng = typeof ll.lng === 'function' ? ll.lng() : (ll as unknown as google.maps.LatLngLiteral).lng;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      onCoordsPicked({ lat: roundCoord(lat), lng: roundCoord(lng) });
    }
  }

  return (
    <div className="space-y-3">
      <PlaceSearchPicker onPickPlace={onPlaceFound} />

      <div className="w-full h-[360px] sm:h-[400px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
        {apiFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2 bg-slate-50">
            <AlertTriangle className="w-7 h-7 text-amber-600" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">Peta interaktif gagal dimuat</p>
            <p className="text-xs text-slate-600 max-w-md">
              Anda tetap dapat memasukkan Latitude dan Longitude secara manual di form sebelah kiri
              atau menempelkan tautan Google Maps, lalu menyimpannya.
            </p>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={initialCenter}
            defaultZoom={initialZoom}
            gestureHandling="greedy"
            onClick={handleMapClick}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <MapCameraController focusTarget={focusTarget} />

            {draftCoords && (
              <AdvancedMarker
                position={draftCoords}
                draggable
                onDragEnd={handleMarkerDragEnd}
                title={`Pin ${facilityName}`}
              >
                <Pin
                  background={primaryColor}
                  borderColor="#FFFFFF"
                  glyphColor="#FFFFFF"
                  scale={1.25}
                />
              </AdvancedMarker>
            )}
          </GoogleMap>
        )}

        {!isLoaded && !apiFailed && (
          <div className="absolute inset-0 bg-slate-100/80 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-medium text-slate-600">Memuat Peta Picker...</span>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Tip: Klik di mana saja pada peta untuk meletakkan pin koordinat Puskesmas, atau seret
        (geser) pin berwarna ke posisi gerbang utama Puskesmas agar akurat.
      </p>
    </div>
  );
};

export const AdminLocationTab: React.FC<AdminLocationTabProps> = ({
  config,
  token,
  onConfigSaved,
}) => {
  const savedLoc = config.facilityLocation;
  const hasSavedCoords = isValidLatLng(savedLoc?.latitude, savedLoc?.longitude);

  const [latInput, setLatInput] = useState<string>(
    hasSavedCoords && savedLoc?.latitude !== null && savedLoc?.latitude !== undefined
      ? String(savedLoc.latitude)
      : ''
  );
  const [lngInput, setLngInput] = useState<string>(
    hasSavedCoords && savedLoc?.longitude !== null && savedLoc?.longitude !== undefined
      ? String(savedLoc.longitude)
      : ''
  );
  const [zoom, setZoom] = useState<number>(savedLoc?.zoom ?? 16);
  const [landmarkNote, setLandmarkNote] = useState<string>(savedLoc?.landmarkNote ?? '');
  const [address, setAddress] = useState<string>(config.address ?? '');
  const [pasteInput, setPasteInput] = useState<string>('');
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);

  const [geoLoading, setGeoLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const loc = config.facilityLocation;
    const valid = isValidLatLng(loc?.latitude, loc?.longitude);
    setLatInput(valid && loc?.latitude !== null && loc?.latitude !== undefined ? String(loc.latitude) : '');
    setLngInput(valid && loc?.longitude !== null && loc?.longitude !== undefined ? String(loc.longitude) : '');
    setZoom(loc?.zoom ?? 16);
    setLandmarkNote(loc?.landmarkNote ?? '');
    setAddress(config.address ?? '');
  }, [config]);

  const draftCoords = useMemo<google.maps.LatLngLiteral | null>(() => {
    if (!latInput.trim() || !lngInput.trim()) return null;
    const lat = Number(latInput);
    const lng = Number(lngInput);
    return isValidLatLng(lat, lng) ? { lat: roundCoord(lat), lng: roundCoord(lng) } : null;
  }, [latInput, lngInput]);

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  function triggerFocus(lat: number, lng: number, targetZoom?: number) {
    setFocusTarget({
      lat,
      lng,
      zoom: targetZoom,
      seq: Date.now() + Math.random(),
    });
  }

  function handleApplyPaste() {
    setFeedback(null);
    const parsed = parseCoordinateInput(pasteInput);
    if (!parsed) {
      setFeedback({
        type: 'error',
        text: 'Format tidak dikenali. Tempel koordinat seperti "-2.987654, 119.765432" atau salinan URL lengkap Google Maps.',
      });
      return;
    }
    const lat = roundCoord(parsed.lat);
    const lng = roundCoord(parsed.lng);
    setLatInput(String(lat));
    setLngInput(String(lng));
    triggerFocus(lat, lng, Math.max(zoom, 16));
    setFeedback({
      type: 'success',
      text: `Koordinat (${formatCoordinates(lat, lng)}) berhasil diterapkan ke pratinjau peta. Klik Simpan untuk mempublikasikan.`,
    });
  }

  function handleUseCurrentGps() {
    setFeedback(null);
    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Peramban Anda tidak mendukung deteksi lokasi GPS.' });
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = roundCoord(pos.coords.latitude);
        const lng = roundCoord(pos.coords.longitude);
        setLatInput(String(lat));
        setLngInput(String(lng));
        triggerFocus(lat, lng, 17);
        setGeoLoading(false);
        setFeedback({
          type: 'success',
          text: `Koordinat GPS perangkat (${formatCoordinates(lat, lng)}) terdeteksi. Periksa posisi pin lalu klik Simpan.`,
        });
      },
      (err) => {
        setGeoLoading(false);
        setFeedback({
          type: 'error',
          text:
            err.code === err.PERMISSION_DENIED
              ? 'Izin lokasi ditolak oleh browser. Anda tetap bisa memilih lokasi di peta atau mengetik koordinat manual.'
              : 'Gagal mengambil lokasi GPS perangkat.',
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function handleSaveLocation(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!draftCoords) {
      setFeedback({
        type: 'error',
        text: 'Koordinat Latitude (-90 s.d. 90) dan Longitude (-180 s.d. 180) wajib diisi dengan angka yang valid.',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/location', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          latitude: draftCoords.lat,
          longitude: draftCoords.lng,
          zoom,
          landmarkNote: landmarkNote.trim(),
          address: address.trim(),
        }),
      });
      const json = (await res.json()) as { config?: SiteConfig; error?: string };
      if (!res.ok || !json.config) {
        throw new Error(json.error || 'Gagal menyimpan titik koordinat lokasi.');
      }
      onConfigSaved(json.config);
      setConfirmClearOpen(false);
      setFeedback({
        type: 'success',
        text: `Titik Google Maps (${formatCoordinates(draftCoords.lat, draftCoords.lng)}) berhasil disimpan dan langsung aktif memandu pasien di portal publik.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan lokasi.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleClearLocation() {
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch('/api/admin/location', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          clear: true,
          zoom,
          landmarkNote: landmarkNote.trim(),
          address: address.trim(),
        }),
      });
      const json = (await res.json()) as { config?: SiteConfig; error?: string };
      if (!res.ok || !json.config) {
        throw new Error(json.error || 'Gagal menghapus titik koordinat.');
      }
      onConfigSaved(json.config);
      setLatInput('');
      setLngInput('');
      setConfirmClearOpen(false);
      setFeedback({
        type: 'success',
        text: 'Titik koordinat Google Maps telah dihapus/dinonaktifkan sementara dari situs publik.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus koordinat.',
      });
    } finally {
      setSaving(false);
    }
  }

  const testDirectionsUrl = draftCoords
    ? buildGoogleMapsDirectionsUrl({ destLat: draftCoords.lat, destLng: draftCoords.lng })
    : null;

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          hasSavedCoords
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-amber-200 bg-amber-50/80'
        }`}
      >
        <div className="flex items-start gap-3">
          {hasSavedCoords ? (
            <GoogleMapsPinLogo className="w-6 h-6 shrink-0 mt-0.5" />
          ) : (
            <Compass className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-display font-bold text-slate-900">
              {hasSavedCoords
                ? `Panduan Google Maps Aktif untuk ${config.name}`
                : `Koordinat Google Maps Belum Ditetapkan`}
            </h2>
            {hasSavedCoords && savedLoc?.latitude != null && savedLoc?.longitude != null ? (
              <p className="text-xs text-slate-700">
                Koordinat terpublikasi:{' '}
                <span className="font-mono-tabular font-bold text-slate-900">
                  {formatCoordinates(savedLoc.latitude, savedLoc.longitude)}
                </span>{' '}
                (Zoom {savedLoc.zoom})
                {savedLoc.updatedAt && ` · Diperbarui ${formatTimestampShort(savedLoc.updatedAt)}`}
                {' · Pasien diarahkan langsung ke halaman Google Maps sesuai titik ini.'}
              </p>
            ) : (
              <p className="text-xs text-amber-900">
                Masukkan koordinat manual, tempel link Google Maps, gunakan GPS di lokasi Puskesmas,
                atau klik langsung pada peta interaktif di sebelah kanan lalu simpan.
              </p>
            )}
          </div>
        </div>

        {testDirectionsUrl && (
          <a
            href={testDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0 shadow-xs"
          >
            <GoogleMapsPinLogo className="w-4 h-4 shrink-0" />
            <span>Uji Halaman Google Maps</span>
            <ExternalLink className="w-3 h-3 text-slate-500" aria-hidden="true" />
          </a>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs sm:text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Coordinate Inputs Form */}
        <form
          onSubmit={handleSaveLocation}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="space-y-1">
            <h3 className="text-base font-display font-bold text-slate-900">
              Pengaturan Titik Koordinat Fasilitas
            </h3>
            <p className="text-xs text-slate-500">
              Pasien akan dipandu ke koordinat persis ini saat membuka rute kunjungan.
            </p>
          </div>

          {/* Quick Paste Coordinates or Maps URL */}
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
            <label htmlFor="quick-paste-coords" className="block text-xs font-semibold text-slate-800">
              Tempel Cepat Koordinat atau Link Google Maps
            </label>
            <div className="flex gap-2">
              <input
                id="quick-paste-coords"
                type="text"
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="Mis. -2.987654, 119.765432 atau https://maps.google.com/..."
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
              />
              <button
                type="button"
                onClick={handleApplyPaste}
                disabled={!pasteInput.trim()}
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 shrink-0 disabled:opacity-50"
              >
                Terapkan
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={geoLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg border border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 min-h-[42px] disabled:opacity-60"
          >
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
            <span>{geoLoading ? 'Mengambil Koordinat GPS...' : 'Ambil Koordinat GPS Perangkat Saat Ini'}</span>
          </button>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="admin-lat" className="block text-xs font-semibold text-slate-700 mb-1">
                Latitude (Lintang)
              </label>
              <input
                id="admin-lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                required
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                onBlur={() => {
                  if (draftCoords) triggerFocus(draftCoords.lat, draftCoords.lng);
                }}
                placeholder="-2.987654"
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label htmlFor="admin-lng" className="block text-xs font-semibold text-slate-700 mb-1">
                Longitude (Bujur)
              </label>
              <input
                id="admin-lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                required
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                onBlur={() => {
                  if (draftCoords) triggerFocus(draftCoords.lat, draftCoords.lng);
                }}
                placeholder="119.765432"
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-zoom" className="block text-xs font-semibold text-slate-700 mb-1">
              Tingkat Zoom Peta Awal
            </label>
            <select
              id="admin-zoom"
              value={zoom}
              onChange={(e) => {
                const nextZoom = Number(e.target.value);
                setZoom(nextZoom);
                if (draftCoords) triggerFocus(draftCoords.lat, draftCoords.lng, nextZoom);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            >
              <option value={13}>13 · Jangkauan Kecamatan</option>
              <option value={14}>14 · Kawasan Desa / Lembang</option>
              <option value={15}>15 · Area Jalan Utama</option>
              <option value={16}>16 · Gedung Puskesmas (Disarankan)</option>
              <option value={17}>17 · Detail Pintu Gerbang / Parkir</option>
              <option value={18}>18 · Sangat Dekat</option>
            </select>
          </div>

          <div>
            <label htmlFor="admin-landmark" className="block text-xs font-semibold text-slate-700 mb-1">
              Patokan / Penanda Lokasi Untuk Pasien (Opsional)
            </label>
            <input
              id="admin-landmark"
              type="text"
              maxLength={220}
              value={landmarkNote}
              onChange={(e) => setLandmarkNote(e.target.value)}
              placeholder="Mis. Di samping Kantor Kecamatan / 100 m dari Pasar"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            />
          </div>

          <div>
            <label htmlFor="admin-address" className="block text-xs font-semibold text-slate-700 mb-1">
              Alamat Lengkap Fasilitas
            </label>
            <textarea
              id="admin-address"
              rows={2}
              maxLength={220}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
            />
          </div>

          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              disabled={saving || !draftCoords}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white rounded-lg min-h-[44px] disabled:opacity-50"
              style={{ backgroundColor: config.primaryColor }}
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Menyimpan...' : 'Simpan & Publikasikan Titik Lokasi'}</span>
            </button>

            {hasSavedCoords && !confirmClearOpen && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-xs font-semibold rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 min-h-[38px]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hapus / Nonaktifkan Titik Koordinat</span>
              </button>
            )}

            {confirmClearOpen && (
              <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 space-y-2">
                <p className="text-xs font-medium text-rose-900">
                  Nonaktifkan pin Google Maps pada halaman publik sampai koordinat baru dimasukkan?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleClearLocation}
                    className="flex-1 py-1.5 px-3 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md"
                  >
                    Ya, Hapus Titik
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(false)}
                    className="flex-1 py-1.5 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Right: Interactive Map Picker */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-display font-bold text-slate-900">
                Pemilih Pin Interaktif Google Maps
              </h3>
              <p className="text-xs text-slate-500">
                Cari wilayah atau klik langsung pada peta untuk menentukan koordinat akurat.
              </p>
            </div>
            {draftCoords && (
              <span className="text-xs font-mono-tabular font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-md">
                {formatCoordinates(draftCoords.lat, draftCoords.lng)}
              </span>
            )}
          </div>

          {apiKey ? (
            <APIProvider apiKey={apiKey} libraries={['marker', 'places']} language="id" region="ID">
              <InteractiveMapPicker
                draftCoords={draftCoords}
                zoom={zoom}
                primaryColor={config.primaryColor}
                facilityName={config.name}
                focusTarget={focusTarget}
                onCoordsPicked={(coords) => {
                  setLatInput(String(coords.lat));
                  setLngInput(String(coords.lng));
                }}
                onPlaceFound={(coords, formattedAddr) => {
                  setLatInput(String(coords.lat));
                  setLngInput(String(coords.lng));
                  if (formattedAddr && (!address.trim() || address === config.address)) {
                    // Only overwrite address automatically if user hasn't typed custom text or keep optional?
                    // Safer: don't overwrite the institution's custom street address silently, only fill if empty.
                    if (!address.trim()) {
                      setAddress(formattedAddr.slice(0, 220));
                    }
                  }
                  triggerFocus(coords.lat, coords.lng, Math.max(zoom, 16));
                }}
              />
            </APIProvider>
          ) : (
            <div className="h-[360px] rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-2">
              <MapPin className="w-8 h-8 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800">
                Pratinjau peta membutuhkan VITE_GOOGLE_MAPS_API_KEY
              </p>
              <p className="text-xs text-slate-600 max-w-md">
                Anda tetap dapat mengisi Latitude &amp; Longitude di form sebelah kiri atau menempel
                tautan Google Maps untuk menyimpannya ke server.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

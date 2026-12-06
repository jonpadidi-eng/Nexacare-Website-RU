import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  Check,
  Copy,
  ExternalLink,
  Footprints,
  LocateFixed,
  MapPin,
  Route as RouteIcon,
  Search,
  X,
} from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { FacilityLocation } from '../types/puskesmas';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  formatCoordinates,
  isValidLatLng,
} from '../utils/coordinates';
import { notifyIfMapsQuotaExceeded } from '../utils/mapsQuota';
import { GoogleMapsPinLogo } from './GoogleMapsPinLogo';

interface GoogleMapsVisitorGuideProps {
  facilityName: string;
  address: string;
  emergencyPhone: string;
  location?: FacilityLocation;
  primaryColor: string;
  accentColor: string;
  cardBg: string;
}

interface RouteDetails {
  distanceMeters: number;
  durationMillis: number;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function serializeEndpoint(value: string | google.maps.LatLngLiteral | null): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (Number.isFinite(value.lat) && Number.isFinite(value.lng)) {
    return `${value.lat},${value.lng}`;
  }
  return '';
}

function formatDurationId(durationMillis: number): string {
  const totalMinutes = Math.max(1, Math.round(durationMillis / 60000));
  if (totalMinutes < 60) {
    return `${totalMinutes} menit`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} jam ${mins} menit` : `${hours} jam`;
}

interface RouteControllerProps {
  origin: string | google.maps.LatLngLiteral | null;
  destination: google.maps.LatLngLiteral;
  defaultZoom: number;
  travelMode: 'DRIVING' | 'WALKING';
  strokeColor: string;
  retryToken: number;
  onRouteStateChange: (state: {
    loading: boolean;
    error: string | null;
    details: RouteDetails | null;
  }) => void;
}

const RouteController: React.FC<RouteControllerProps> = ({
  origin,
  destination,
  defaultZoom,
  travelMode,
  strokeColor,
  retryToken,
  onRouteStateChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onStateRef = useRef(onRouteStateChange);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onStateRef.current = onRouteStateChange;
  });

  const originKey = serializeEndpoint(origin);
  const destinationKey = serializeEndpoint(destination);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onStateRef.current({ loading: false, error: null, details: null });
      if (map) {
        map.panTo({ lat: destinationRef.current.lat, lng: destinationRef.current.lng });
        map.setZoom(defaultZoom);
      }
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}:${retryToken}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const currentOrigin = originRef.current;
      if (!currentOrigin) return;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: currentOrigin,
        destination: destinationRef.current,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onStateRef.current({ loading: true, error: null, details: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onStateRef.current({
            loading: false,
            error: 'Rute menuju Puskesmas tidak ditemukan dari titik awal tersebut.',
            details: null,
          });
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeWeight: 6,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        onStateRef.current({
          loading: false,
          error: null,
          details: {
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
          },
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const isQuota = notifyIfMapsQuotaExceeded(err);
        console.error('Error computing route:', err);
        onStateRef.current({
          loading: false,
          error: isQuota
            ? 'Kuota layanan pratinjau rute tercapai. Klik tombol Arahkan ke Google Maps di atas untuk navigasi langsung.'
            : 'Tidak dapat menghitung pratinjau rute otomatis. Klik tombol Arahkan ke Google Maps untuk navigasi langsung.',
          details: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, defaultZoom, travelMode, strokeColor, retryToken]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface OriginAutocompleteProps {
  facilityPos: google.maps.LatLngLiteral;
  accentColor: string;
  onSelectPlace: (coords: google.maps.LatLngLiteral, label: string) => void;
  onSubmitText: (text: string) => void;
}

const OriginSearchInput: React.FC<OriginAutocompleteProps> = ({
  facilityPos,
  accentColor,
  onSelectPlace,
  onSubmitText,
}) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLFormElement | null>(null);

  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(query, {
    language: 'id',
    region: 'ID',
    includedRegionCodes: ['id'],
    origin: facilityPos,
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

  const handlePickSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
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
          onSelectPlace(
            { lat: loc.lat(), lng: loc.lng() },
            place.formattedAddress || place.displayName || label
          );
        } else {
          onSubmitText(label);
        }
      } catch (err: unknown) {
        notifyIfMapsQuotaExceeded(err);
        setDropdownOpen(false);
        onSubmitText(label);
      }
    },
    [placesLib, resetSession, onSelectPlace, onSubmitText]
  );

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    setDropdownOpen(false);
    onSubmitText(cleaned);
  }

  return (
    <form ref={containerRef} onSubmit={handleFormSubmit} className="relative flex-1 min-w-0">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setDropdownOpen(true);
            }}
            onFocus={() => setDropdownOpen(true)}
            placeholder="Ketik alamat, desa, atau kecamatan asal Anda..."
            aria-label="Alamat atau lokasi awal kunjungan"
            className={`w-full pl-9 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 min-h-[42px] ${
              query ? 'pr-9' : 'pr-3'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDropdownOpen(false);
                resetSession();
              }}
              aria-label="Hapus teks lokasi asal"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={!query.trim()}
          className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-white rounded-lg min-h-[42px] whitespace-nowrap shrink-0 disabled:opacity-50"
          style={{ backgroundColor: accentColor }}
        >
          Tampilkan Rute
        </button>
      </div>

      {dropdownOpen && (suggestions.length > 0 || isLoading) && (
        <div
          role="listbox"
          aria-label="Saran lokasi asal"
          className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg z-30 max-h-56 overflow-y-auto divide-y divide-slate-100"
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
                  onClick={() => void handlePickSuggestion(item)}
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
    </form>
  );
};

interface InnerVisitorMapProps {
  facilityName: string;
  address: string;
  emergencyPhone: string;
  landmarkNote: string;
  facilityPos: google.maps.LatLngLiteral;
  zoom: number;
  primaryColor: string;
  accentColor: string;
  travelMode: 'DRIVING' | 'WALKING';
  onTravelModeChange: (mode: 'DRIVING' | 'WALKING') => void;
  origin: string | google.maps.LatLngLiteral | null;
  originCoords: google.maps.LatLngLiteral | null;
  originLabel: string;
  onOriginSelectPlace: (coords: google.maps.LatLngLiteral, label: string) => void;
  onOriginSubmitText: (text: string) => void;
  onOriginReset: () => void;
  directionsUrl: string;
}

const InnerVisitorMap: React.FC<InnerVisitorMapProps> = ({
  facilityName,
  address,
  emergencyPhone,
  landmarkNote,
  facilityPos,
  zoom,
  primaryColor,
  accentColor,
  travelMode,
  onTravelModeChange,
  origin,
  originCoords,
  originLabel,
  onOriginSelectPlace,
  onOriginSubmitText,
  onOriginReset,
  directionsUrl,
}) => {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [routeState, setRouteState] = useState<{
    loading: boolean;
    error: string | null;
    details: RouteDetails | null;
  }>({ loading: false, error: null, details: null });

  const handleUseMyLocation = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Peramban Anda tidak mendukung fitur lokasi GPS.');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
          lng: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
        };
        onOriginSelectPlace(coords, 'Lokasi GPS Anda saat ini');
        setGeoLoading(false);
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Izin akses lokasi ditolak. Anda tetap dapat mengetik alamat asal di bawah atau langsung menekan tombol Google Maps.');
        } else {
          setGeoError('Gagal mendeteksi lokasi GPS. Silakan ketik alamat asal secara manual atau langsung buka Google Maps.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleClearOrigin = () => {
    setGeoError(null);
    onOriginReset();
    setRouteState({ loading: false, error: null, details: null });
  };

  const apiFailed =
    loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="space-y-4">
      {/* Route & Travel Mode Toolbar */}
      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <RouteIcon className="w-4 h-4" style={{ color: primaryColor }} aria-hidden="true" />
              <span>Cek Rute &amp; Arahkan ke Halaman Google Maps ({facilityName})</span>
            </p>
            <p className="text-[11px] text-slate-600">
              Pilih moda perjalanan lalu gunakan lokasi GPS, ketik titik berangkat, atau langsung buka halaman Google Maps.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg border border-slate-200 bg-white"
            role="group"
            aria-label="Moda perjalanan"
          >
            <button
              type="button"
              onClick={() => onTravelModeChange('DRIVING')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors min-h-[34px] ${
                travelMode === 'DRIVING' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
              style={travelMode === 'DRIVING' ? { backgroundColor: primaryColor } : undefined}
            >
              <Car className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kendaraan</span>
            </button>
            <button
              type="button"
              onClick={() => onTravelModeChange('WALKING')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors min-h-[34px] ${
                travelMode === 'WALKING' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
              style={travelMode === 'WALKING' ? { backgroundColor: primaryColor } : undefined}
            >
              <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Jalan Kaki</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={geoLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg text-white min-h-[42px] whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ backgroundColor: primaryColor }}
          >
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
            <span>{geoLoading ? 'Mendeteksi GPS...' : 'Gunakan Lokasi GPS Saya'}</span>
          </button>

          <OriginSearchInput
            facilityPos={facilityPos}
            accentColor={accentColor}
            onSelectPlace={(coords, label) => {
              setGeoError(null);
              onOriginSelectPlace(coords, label);
            }}
            onSubmitText={(text) => {
              setGeoError(null);
              onOriginSubmitText(text);
            }}
          />

          {origin && (
            <button
              type="button"
              onClick={handleClearOrigin}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 min-h-[42px] shrink-0"
              title="Hapus titik asal rute"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Rute</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-slate-500">
          Privasi lokasi: Akses GPS hanya digunakan di perangkat Anda untuk menghitung rute atau mengarahkan navigasi Google Maps dan tidak disimpan di server Puskesmas.
        </p>

        {geoError && (
          <div role="alert" className="p-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900">
            {geoError}
          </div>
        )}

        {routeState.loading && (
          <div className="p-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-600">
            Menghitung rute terbaik menuju {facilityName}...
          </div>
        )}

        {routeState.error && (
          <div role="alert" className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
            <span>{routeState.error}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRetryToken((c) => c + 1)}
                className="px-2.5 py-1 rounded border border-rose-300 bg-white text-rose-800 font-semibold hover:bg-rose-100"
              >
                Coba Lagi
              </button>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-slate-300 bg-white text-slate-900 font-semibold hover:bg-slate-50"
              >
                <GoogleMapsPinLogo className="w-3.5 h-3.5" />
                <span>Arahkan ke Google Maps</span>
              </a>
            </div>
          </div>
        )}

        {routeState.details && (
          <div className="p-3.5 rounded-xl border border-teal-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-500">
                Dari: <span className="text-slate-800">{originLabel || 'Titik asal pilihan'}</span>
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="text-[11px] text-slate-500 block">Jarak Tempuh</span>
                  <span className="text-base font-display font-extrabold font-mono-tabular text-slate-900">
                    {(routeState.details.distanceMeters / 1000).toFixed(1)} km
                  </span>
                </div>
                <div className="h-7 w-px bg-slate-200" aria-hidden="true" />
                <div>
                  <span className="text-[11px] text-slate-500 block">Estimasi Waktu</span>
                  <span className="text-base font-display font-extrabold text-slate-900" style={{ color: primaryColor }}>
                    {formatDurationId(routeState.details.durationMillis)}
                  </span>
                </div>
              </div>
            </div>

            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-900 bg-white border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-xl min-h-[44px] whitespace-nowrap shrink-0 shadow-xs transition-all"
            >
              <GoogleMapsPinLogo className="w-5 h-5 shrink-0" />
              <span>Buka Halaman Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      {/* Interactive Google Map Canvas */}
      <div className="w-full h-[340px] sm:h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
        {apiFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-slate-50">
            <GoogleMapsPinLogo className="w-10 h-10" />
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-display font-bold text-slate-900">
                Peta pratinjau tidak dapat dimuat saat ini
              </p>
              <p className="text-xs text-slate-600">
                Anda tetap langsung diarahkan ke halaman Google Maps menuju titik {facilityName} ({formatCoordinates(facilityPos.lat, facilityPos.lng)}).
              </p>
            </div>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 bg-white border-2 border-slate-300 hover:bg-slate-100 rounded-xl shadow-xs"
            >
              <GoogleMapsPinLogo className="w-5 h-5" />
              <span>Arahkan ke Halaman Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            </a>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={facilityPos}
            defaultZoom={zoom}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker
              ref={markerRef}
              position={facilityPos}
              onClick={() => setInfoOpen((prev) => !prev)}
              title={facilityName}
            >
              <Pin
                background={primaryColor}
                borderColor="#FFFFFF"
                glyphColor="#FFFFFF"
                scale={1.2}
              />
            </AdvancedMarker>

            {originCoords && (
              <AdvancedMarker position={originCoords} title={originLabel || 'Lokasi Anda'}>
                <Pin background="#0284C7" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}

            {infoOpen && marker && (
              <InfoWindow anchor={marker} maxWidth={280} onCloseClick={() => setInfoOpen(false)}>
                <div className="p-1 space-y-1.5 text-slate-900">
                  <p className="font-display font-bold text-sm leading-snug">{facilityName}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{address}</p>
                  {landmarkNote && (
                    <p className="text-[11px] font-medium text-teal-800 bg-teal-50 px-2 py-1 rounded">
                      Patokan: {landmarkNote}
                    </p>
                  )}
                  <p className="text-[11px] font-mono-tabular text-slate-500">
                    UGD 24 Jam: {emergencyPhone}
                  </p>
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline pt-1"
                    style={{ color: primaryColor }}
                  >
                    <GoogleMapsPinLogo className="w-4 h-4 shrink-0" />
                    <span>Arahkan ke Google Maps</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </InfoWindow>
            )}

            <RouteController
              origin={origin}
              destination={facilityPos}
              defaultZoom={zoom}
              travelMode={travelMode}
              strokeColor={primaryColor}
              retryToken={retryToken}
              onRouteStateChange={setRouteState}
            />
          </GoogleMap>
        )}

        {!isLoaded && !apiFailed && (
          <div className="absolute inset-0 bg-slate-100/80 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-medium text-slate-600">Memuat Google Maps...</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const GoogleMapsVisitorGuide: React.FC<GoogleMapsVisitorGuideProps> = ({
  facilityName,
  address,
  emergencyPhone,
  location,
  primaryColor,
  accentColor,
  cardBg,
}) => {
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [travelMode, setTravelMode] = useState<'DRIVING' | 'WALKING'>('DRIVING');
  const [origin, setOrigin] = useState<string | google.maps.LatLngLiteral | null>(null);
  const [originCoords, setOriginCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [originLabel, setOriginLabel] = useState<string>('');

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const hasCoords = isValidLatLng(location?.latitude, location?.longitude);
  const lat = location?.latitude ?? null;
  const lng = location?.longitude ?? null;
  const zoom = location?.zoom ?? 16;
  const landmarkNote = location?.landmarkNote || '';

  function handleCopyCoords() {
    if (lat === null || lng === null) return;
    const text = formatCoordinates(lat, lng);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    setCopiedCoords(true);
    window.setTimeout(() => setCopiedCoords(false), 2000);
  }

  if (!hasCoords || lat === null || lng === null) {
    return (
      <div
        id="lokasi-puskesmas"
        className="rounded-xl border border-slate-200 p-6 sm:p-7 mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
        style={{ backgroundColor: cardBg }}
      >
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold" style={{ color: primaryColor }}>
            <GoogleMapsPinLogo className="w-5 h-5 shrink-0" />
            <span>Panduan Lokasi &amp; Rute Google Maps</span>
          </div>
          <h3 className="text-lg font-display font-bold text-slate-900">
            Koordinat Google Maps Belum Diatur Admin
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Petugas Admin Puskesmas belum memasukkan titik koordinat GPS untuk {facilityName}. Setelah
            koordinat dimasukkan melalui Portal Petugas → Lokasi &amp; Google Maps, pasien dapat
            langsung diarahkan ke halaman Google Maps sesuai titik koordinat tersebut.
          </p>
          <p className="text-xs text-slate-500 pt-1">Alamat terdaftar: {address}</p>
        </div>
      </div>
    );
  }

  const facilityPos: google.maps.LatLngLiteral = { lat, lng };
  const directionsUrl = buildGoogleMapsDirectionsUrl({
    destLat: lat,
    destLng: lng,
    origin,
    travelMode,
  });
  const placeUrl = buildGoogleMapsPlaceUrl(lat, lng);

  return (
    <div
      id="lokasi-puskesmas"
      className="rounded-xl border border-slate-200 p-5 sm:p-7 mb-10 space-y-5"
      style={{ backgroundColor: cardBg }}
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold" style={{ color: primaryColor }}>
            <GoogleMapsPinLogo className="w-5 h-5 shrink-0" />
            <span>Panduan Kunjungan Google Maps</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-display font-extrabold text-slate-950">
            Lokasi &amp; Penunjuk Arah ke {facilityName}
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">{address}</p>
          {landmarkNote && (
            <p className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200/80 px-3 py-1.5 rounded-lg w-fit">
              Patokan lokasi: {landmarkNote}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyCoords}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-mono-tabular font-semibold rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 min-h-[44px]"
            title="Salin koordinat latitude, longitude"
          >
            {copiedCoords ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Koordinat Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span>{formatCoordinates(lat, lng)}</span>
              </>
            )}
          </button>

          <a
            href={placeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 min-h-[44px] whitespace-nowrap"
          >
            <MapPin className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <span>Lihat Pin</span>
            <ExternalLink className="w-3 h-3 text-slate-400" aria-hidden="true" />
          </a>

          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-900 bg-white border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-xl min-h-[44px] whitespace-nowrap shadow-xs transition-all"
          >
            <GoogleMapsPinLogo className="w-5 h-5 shrink-0" />
            <span>Arahkan ke Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Direct Google Maps Redirect Callout */}
      <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center shrink-0">
            <GoogleMapsPinLogo className="w-7 h-7" />
          </div>
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-display font-bold text-slate-900">
              Navigasi Langsung ke Halaman Google Maps
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Pasien akan langsung diarahkan ke aplikasi atau halaman web Google Maps menuju koordinat{' '}
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatCoordinates(lat, lng)}
              </span>
              .
            </p>
          </div>
        </div>

        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 bg-white border-2 border-sky-300 hover:border-sky-500 hover:bg-white rounded-xl min-h-[44px] whitespace-nowrap shrink-0 shadow-xs transition-all"
        >
          <GoogleMapsPinLogo className="w-5 h-5 shrink-0" />
          <span>Buka Halaman Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
        </a>
      </div>

      {apiKey ? (
        <APIProvider apiKey={apiKey} libraries={['marker', 'routes', 'places']} language="id" region="ID">
          <InnerVisitorMap
            facilityName={facilityName}
            address={address}
            emergencyPhone={emergencyPhone}
            landmarkNote={landmarkNote}
            facilityPos={facilityPos}
            zoom={zoom}
            primaryColor={primaryColor}
            accentColor={accentColor}
            travelMode={travelMode}
            onTravelModeChange={setTravelMode}
            origin={origin}
            originCoords={originCoords}
            originLabel={originLabel}
            onOriginSelectPlace={(coords, label) => {
              setOrigin(coords);
              setOriginCoords(coords);
              setOriginLabel(label);
            }}
            onOriginSubmitText={(text) => {
              setOrigin(text);
              setOriginCoords(null);
              setOriginLabel(text);
            }}
            onOriginReset={() => {
              setOrigin(null);
              setOriginCoords(null);
              setOriginLabel('');
            }}
            directionsUrl={directionsUrl}
          />
        </APIProvider>
      ) : (
        <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 text-center space-y-3">
          <div className="flex justify-center">
            <GoogleMapsPinLogo className="w-9 h-9" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Koordinat Puskesmas: <span className="font-mono-tabular">{formatCoordinates(lat, lng)}</span>
          </p>
          <p className="text-xs text-slate-600">
            Klik tombol di bawah untuk langsung diarahkan ke halaman Google Maps.
          </p>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 bg-white border-2 border-slate-300 hover:bg-slate-100 rounded-xl shadow-xs"
          >
            <GoogleMapsPinLogo className="w-5 h-5" />
            <span>Buka Halaman Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
};

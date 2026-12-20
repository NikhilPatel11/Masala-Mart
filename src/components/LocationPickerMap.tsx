import { AdvancedMarker, Map as GoogleMap, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { CheckCircle2, Crosshair, MapPin, Search, AlertCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { checkDeliveryZone, DELIVERY_RADIUS_KM, KHOKHRA_CENTER } from '../lib/format';

interface SelectedLocation {
  lat: number;
  lng: number;
  address?: string;
  city?: string;
  pincode?: string;
}

interface AddressComponentLike {
  types: string[];
  longText?: string;
}

interface PlaceLike {
  location?: { lat: () => number; lng: () => number };
  formattedAddress?: string;
  addressComponents?: AddressComponentLike[];
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface AutocompleteSuggestionLike {
  placePrediction?: {
    text: { text: string };
    toPlace: () => PlaceLike;
  };
}

interface LocationPickerMapProps {
  lat: number;
  lng: number;
  onSelect: (loc: SelectedLocation) => void;
  heightClass?: string;
}

function triggerQuotaBannerIfExhausted(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export function LocationPickerMap({
  lat,
  lng,
  onSelect,
  heightClass = 'h-72',
}: LocationPickerMapProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionLike[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapNotice, setMapNotice] = useState('');
  const sessionTokenRef = useRef<unknown>(null);
  const lastKeyRef = useRef('');
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      return;
    }
    const key = trimmed.toLowerCase();
    if (key === lastKeyRef.current) return;

    const timer = window.setTimeout(async () => {
      setSearching(true);
      setMapNotice('');
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { suggestions: results } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['in'],
            language: 'en',
          });
        lastKeyRef.current = key;
        setSuggestions(results || []);
      } catch (err) {
        triggerQuotaBannerIfExhausted(err);
        setMapNotice('Unable to fetch place suggestions right now. Click the map to drop your pin.');
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [placesLib, searchInput]);

  const reverseGeocodeViaProxy = async (targetLat: number, targetLng: number) => {
    setMapNotice('');
    try {
      const res = await fetch('/api/maps/reverse-geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: targetLat, lng: targetLng }),
      });
      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        onSelectRef.current({ lat: targetLat, lng: targetLng });
        return;
      }
      if (!res.ok) {
        onSelectRef.current({ lat: targetLat, lng: targetLng });
        return;
      }
      const data = (await res.json()) as {
        formattedAddress?: string;
        city?: string;
        pincode?: string;
      };
      onSelectRef.current({
        lat: targetLat,
        lng: targetLng,
        address: data.formattedAddress || undefined,
        city: data.city || undefined,
        pincode: data.pincode || undefined,
      });
    } catch {
      onSelectRef.current({ lat: targetLat, lng: targetLng });
    }
  };

  const handlePickSuggestion = async (suggestion: AutocompleteSuggestionLike) => {
    const prediction = suggestion.placePrediction;
    if (!prediction) return;
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
      });
      sessionTokenRef.current = null;
      const loc = place.location;
      if (loc) {
        const nextLat = loc.lat();
        const nextLng = loc.lng();
        const comps = place.addressComponents || [];
        const city =
          comps.find((c: AddressComponentLike) => c.types.includes('locality'))?.longText ||
          comps.find((c: AddressComponentLike) => c.types.includes('administrative_area_level_2'))?.longText ||
          '';
        const pincode = comps.find((c: AddressComponentLike) => c.types.includes('postal_code'))?.longText || '';

        setSearchInput(place.formattedAddress || prediction.text.text);
        setSuggestions([]);
        map?.panTo({ lat: nextLat, lng: nextLng });
        map?.setZoom(16);
        onSelectRef.current({
          lat: nextLat,
          lng: nextLng,
          address: place.formattedAddress || prediction.text.text,
          city,
          pincode,
        });
      }
    } catch (err) {
      triggerQuotaBannerIfExhausted(err);
      setMapNotice('Could not load details for that address. Try dropping a pin on the map.');
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapNotice('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setMapNotice('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        map?.panTo({ lat: nextLat, lng: nextLng });
        map?.setZoom(16);
        await reverseGeocodeViaProxy(nextLat, nextLng);
        setLocating(false);
      },
      () => {
        setMapNotice('Location permission denied. You can search or click on the map to select your pin.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const zone = checkDeliveryZone(lat, lng, KHOKHRA_CENTER.lat, KHOKHRA_CENTER.lng, DELIVERY_RADIUS_KM);

  if (!hasApiKey) {
    return (
      <div className="rounded-xl border border-[#E0E7E2] bg-[#F1F5F2] p-5 text-sm text-[#52645B] space-y-2">
        <p>Google Maps is not configured yet. Please enter your delivery address below.</p>
        <p className="text-xs font-medium text-[#156B3F]">
          Delivery is available within {DELIVERY_RADIUS_KM} km of {KHOKHRA_CENTER.name}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#52645B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              lastKeyRef.current = '';
              setSearchInput(e.target.value);
            }}
            placeholder="Search street, area, or landmark..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E0E7E2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#156B3F]"
          />
          {suggestions.length > 0 && (
            <ul className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#E0E7E2] rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-[#F1F5F2]">
              {suggestions.map((s, idx) => {
                const label = s.placePrediction?.text?.text || '';
                if (!label) return null;
                return (
                  <li key={`${label}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => void handlePickSuggestion(s)}
                      className="w-full text-left px-3 py-2.5 text-xs hover:bg-[#E8F4ED] flex items-start gap-2 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#156B3F] shrink-0 mt-0.5" />
                      <span className="text-[#11221A]">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {searching && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#52645B]">
              Searching...
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#156B3F] text-[#156B3F] bg-white hover:bg-[#E8F4ED] whitespace-nowrap disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5" />
          {locating ? 'Locating...' : 'Use GPS'}
        </button>
      </div>

      {mapNotice && <p className="text-xs text-[#9A6700]">{mapNotice}</p>}

      <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-[#E0E7E2] relative`}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat, lng }}
          defaultZoom={14}
          gestureHandling="greedy"
          disableDefaultUI={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(ev) => {
            const clicked = ev.detail?.latLng;
            if (clicked) {
              void reverseGeocodeViaProxy(clicked.lat, clicked.lng);
            }
          }}
        >
          <AdvancedMarker
            position={{ lat: KHOKHRA_CENTER.lat, lng: KHOKHRA_CENTER.lng }}
            title="MasalaMart Khokhra Store"
          />
          <AdvancedMarker
            position={{ lat, lng }}
            title="Delivery location"
          />
        </GoogleMap>
      </div>
      <div
        className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs tabular-nums ${
          zone.allowed
            ? 'bg-[#E8F4ED] border-[#C6E0D0] text-[#115230]'
            : 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
        }`}
      >
        {zone.allowed ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <span>
          {zone.allowed ? (
            <>
              <strong>Delivery available!</strong> {zone.distanceKm.toFixed(2)} km from {KHOKHRA_CENTER.name} (within {DELIVERY_RADIUS_KM} km zone).
            </>
          ) : (
            <>
              <strong>Outside delivery zone.</strong> This pin is {zone.distanceKm.toFixed(2)} km from {KHOKHRA_CENTER.name}. Orders can only be placed within {DELIVERY_RADIUS_KM} km of Khokhra.
            </>
          )}
        </span>
      </div>
      <p className="text-[11px] text-[#52645B] tabular-nums">
        Click anywhere on the map to adjust your delivery pin ({lat.toFixed(5)}, {lng.toFixed(5)}).
      </p>
    </div>
  );
}

interface OrderMapPreviewProps {
  customerLat: number;
  customerLng: number;
  storeLat: number;
  storeLng: number;
  customerLabel: string;
  heightClass?: string;
}

export function OrderMapPreview({
  customerLat,
  customerLng,
  storeLat,
  storeLng,
  customerLabel,
  heightClass = 'h-60',
}: OrderMapPreviewProps) {
  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const centerLat = (customerLat + storeLat) / 2;
  const centerLng = (customerLng + storeLng) / 2;

  if (!hasApiKey) {
    return (
      <div className="rounded-xl border border-[#E0E7E2] bg-[#F1F5F2] p-4 text-xs text-[#52645B] tabular-nums">
        Coordinates: {customerLat.toFixed(5)}, {customerLng.toFixed(5)}
      </div>
    );
  }

  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-[#E0E7E2]`}>
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: centerLat, lng: centerLng }}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      >
        <AdvancedMarker position={{ lat: storeLat, lng: storeLng }} title="MasalaMart Hub" />
        <AdvancedMarker position={{ lat: customerLat, lng: customerLng }} title={customerLabel} />
      </GoogleMap>
    </div>
  );
}

"use client";

import * as React from "react";
import { Crosshair, ExternalLink, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getGoogleMapsNavigationUrl } from "@/lib/utils/format";

export interface SelectedLocation {
  latitude: number;
  longitude: number;
  formatted_address: string;
}

interface LocationPickerProps {
  value: SelectedLocation | null;
  onChange?: (loc: SelectedLocation) => void;
  readOnly?: boolean;
  height?: string;
}

const DEFAULT_CENTER: [number, number] = [14.5547, 121.0244]; // Makati, Metro Manila

export function LocationPicker({
  value,
  onChange,
  readOnly = false,
  height = "300px",
}: LocationPickerProps) {
  const mapContainerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<import("leaflet").Map | null>(null);
  const markerRef = React.useRef<import("leaflet").CircleMarker | null>(null);
  const [searchQuery, setSearchQuery] = React.useState(value?.formatted_address ?? "");
  const [searching, setSearching] = React.useState(false);

  const reverseGeocode = React.useCallback(
    async (lat: number, lng: number) => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
          { headers: { Accept: "application/json" } }
        );
        const data = await res.json();
        const address =
          data?.display_name ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        setSearchQuery(address);
        onChange?.({ latitude: lat, longitude: lng, formatted_address: address });
      } catch {
        const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        setSearchQuery(fallback);
        onChange?.({ latitude: lat, longitude: lng, formatted_address: fallback });
      }
    },
    [onChange]
  );

  const initialValueRef = React.useRef(value);

  React.useEffect(() => {
    let active = true;
    async function initMap() {
      if (!mapContainerRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (!active || !mapContainerRef.current) return;

      const initial = initialValueRef.current;
      const center: [number, number] = initial
        ? [initial.latitude, initial.longitude]
        : DEFAULT_CENTER;

      const map = L.map(mapContainerRef.current, {
        center,
        zoom: initial ? 16 : 13,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      const marker = L.circleMarker(center, {
        radius: 10,
        color: "#050D15",
        weight: 3,
        fillColor: "#B7FF2A",
        fillOpacity: 1,
      }).addTo(map);

      if (!readOnly) {
        map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
          const { lat, lng } = e.latlng;
          marker.setLatLng([lat, lng]);
          reverseGeocode(lat, lng);
        });
      }

      mapRef.current = map;
      markerRef.current = marker;
    }

    initMap();
    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [readOnly, reverseGeocode]);

  React.useEffect(() => {
    if (value && mapRef.current && markerRef.current) {
      mapRef.current.setView([value.latitude, value.longitude], 16);
      markerRef.current.setLatLng([value.latitude, value.longitude]);
    }
  }, [value]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim() || readOnly) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          searchQuery.trim()
        )}`,
        { headers: { Accept: "application/json" } }
      );
      const results = await res.json();
      if (!results || results.length === 0) {
        toast.error("Address not found. Try a nearby street or landmark, or click directly on the map.");
        return;
      }
      const lat = parseFloat(results[0].lat);
      const lng = parseFloat(results[0].lon);
      const formatted = String(results[0].display_name);
      onChange?.({ latitude: lat, longitude: lng, formatted_address: formatted });
      setSearchQuery(formatted);
      mapRef.current?.setView([lat, lng], 16);
      markerRef.current?.setLatLng([lat, lng]);
    } catch {
      toast.error("Geocoding lookup failed. Click directly on the map to place your pin.");
    } finally {
      setSearching(false);
    }
  }

  function handleUseMyLocation() {
    if (readOnly || !navigator.geolocation) {
      toast.error("Geolocation is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        mapRef.current?.setView([lat, lng], 16);
        markerRef.current?.setLatLng([lat, lng]);
        reverseGeocode(lat, lng);
      },
      () => {
        toast.error("Location permission denied. Click on the map to pin your address manually.");
      }
    );
  }

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
            <Input
              placeholder="Search street, barangay, condo, or landmark..."
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearch(e);
                }
              }}
            />
          </div>
          <Button type="button" variant="secondary" onClick={handleSearch} disabled={searching}>
            {searching ? "Finding..." : "Search"}
          </Button>
          <Button
            type="button"
            variant="cyan"
            onClick={handleUseMyLocation}
            title="Use current GPS coordinates"
          >
            <Crosshair className="h-4 w-4" />
            My GPS
          </Button>
        </div>
      )}

      <div
        ref={mapContainerRef}
        style={{ height }}
        className="w-full overflow-hidden rounded-xl border border-[#A3B1C2]/20"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-[#A3B1C2]">
          <MapPin className="h-4 w-4 shrink-0 text-[#B7FF2A]" />
          {value ? (
            <span className="line-clamp-1 text-[#F5F8FC]">
              {value.formatted_address} ({value.latitude.toFixed(5)}, {value.longitude.toFixed(5)})
            </span>
          ) : (
            <span>Click anywhere on the map to pin the exact home-service location.</span>
          )}
        </div>
        {value && (
          <a
            href={getGoogleMapsNavigationUrl(value.latitude, value.longitude)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#24C8F5] hover:underline"
          >
            Google Maps
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}

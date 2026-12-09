"use client";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, LayerGroup, Map as LeafletMap } from "leaflet";
import { LocateFixed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mapConfig } from "@/config/map";
import { buttonClasses } from "@/components/ui/Button";
import { useMessages } from "@/i18n/client";
import type { VisitState } from "@/i18n/da/labels";
import { TOUR_MAX, type TourStop } from "@/domain/geo/tour";
import { tour, useTour } from "./tour-store";

/** One customer on the map. Texts are ready to show (formatted on the server). */
export type MapPoint = {
  id: string;
  name: string;
  /** "Kolding · Klasse A · Demo Salgschef" */
  details: string;
  latitude: number;
  longitude: number;
  approximate: boolean;
  visitState: VisitState;
  /** Formatted date, or null when no visit is planned. */
  nextVisit: string | null;
  directionsUrl: string;
  /** "Vestergade 1, 8000 Aarhus, DK" (for the visit tour), or "". */
  address: string;
};

export const toTourStop = (p: MapPoint): TourStop => ({
  id: p.id, name: p.name, details: p.details, address: p.address, latitude: p.latitude, longitude: p.longitude,
});

/** Marker colour per visit status (the same colours as the status badges). */
export const visitTone: Record<VisitState, "overdue" | "soon" | "ok" | "neutral"> = {
  never_visited: "overdue",
  overdue: "overdue",
  due_soon: "soon",
  ok: "ok",
  none: "neutral",
  exempt: "neutral",
};

function cssVar(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
const cssColor = (tone: string) => cssVar(`--color-status-${tone}`, "#5a646e");

/**
 * The map itself (Leaflet with OpenStreetMap pictures). Each customer is a dot
 * coloured by visit status; "Aldrig besøgt" is a ring. Clicking a dot shows
 * the name, next visit, a link to the customer card and route planning.
 * Customer data is put in the pop-ups as text, never as HTML.
 */
export function CustomerMap({ points, focusId }: { points: MapPoint[]; focusId?: string }) {
  const messages = useMessages();
  const m = messages.map;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const tourLayer = useRef<LayerGroup | null>(null);
  const stops = useTour();
  const [ready, setReady] = useState(false);
  const [locationError, setLocationError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      map = L.map(box.current, { zoomControl: true, attributionControl: true });
      mapRef.current = map;
      leafletRef.current = L;
      tourLayer.current = L.layerGroup().addTo(map);
      L.tileLayer(mapConfig.tileUrl, { maxZoom: 19, attribution: mapConfig.attribution }).addTo(map);
      map.attributionControl.setPrefix(false);

      const markers = new Map<string, CircleMarker>();
      for (const p of points) {
        const color = cssColor(visitTone[p.visitState]);
        const hollow = p.visitState === "never_visited";
        const marker = L.circleMarker([p.latitude, p.longitude], {
          radius: 8,
          color: hollow ? color : "#ffffff",
          weight: hollow ? 3 : 2,
          fillColor: hollow ? "#ffffff" : color,
          fillOpacity: p.approximate ? 0.6 : 0.95,
          dashArray: p.approximate ? "3 3" : undefined,
        }).addTo(map);
        marker.bindTooltip(p.name, { direction: "top", offset: [0, -6] });
        marker.bindPopup(() => popupContent(p), { minWidth: 220 });
        markers.set(p.id, marker);
      }

      const focus = focusId ? points.find((p) => p.id === focusId) : undefined;
      if (focus) {
        map.setView([focus.latitude, focus.longitude], 14);
        markers.get(focus.id)?.openPopup();
      } else if (points.length > 0) {
        map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude] as [number, number])), {
          padding: [32, 32],
          maxZoom: mapConfig.maxFitZoom,
        });
      } else {
        map.setView(mapConfig.center, mapConfig.zoom);
      }

      map.on("locationfound", (e) => {
        setLocationError(false);
        L.circleMarker(e.latlng, { radius: 7, color: "#ffffff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1 }).addTo(map!);
      });
      map.on("locationerror", () => setLocationError(true));
      setReady(true);
    })();

    function popupContent(p: MapPoint): HTMLElement {
      const el = document.createElement("div");
      el.className = "crm-map-popup";
      const add = (tag: string, text: string, className?: string) => {
        const child = document.createElement(tag);
        child.textContent = text;
        if (className) child.className = className;
        el.appendChild(child);
        return child;
      };
      add("strong", p.name, "crm-map-popup-title");
      add("div", p.details);
      add("div", `${messages.labels.visitState[p.visitState]} · ${m.nextVisit}: ${p.nextVisit ?? m.noNextVisit}`);
      if (p.approximate) add("div", m.approximate, "crm-map-popup-note");
      const links = document.createElement("div");
      links.className = "crm-map-popup-links";
      const card = document.createElement("a");
      card.href = `/kunder/${p.id}`;
      card.textContent = m.openCard;
      const route = document.createElement("a");
      route.href = p.directionsUrl;
      route.target = "_blank";
      route.rel = "noopener noreferrer";
      route.textContent = m.directions;
      links.append(card, route);
      el.appendChild(links);

      // Besøgstur: add or remove this customer
      const inTour = tour.get().some((s) => s.id === p.id);
      const full = !inTour && tour.get().length >= TOUR_MAX;
      if (full) {
        add("div", m.tour.full(TOUR_MAX), "crm-map-popup-note");
      } else {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "crm-map-popup-tour";
        button.textContent = inTour ? m.tour.removeFromTour : m.tour.addToTour;
        button.addEventListener("click", () => {
          if (inTour) tour.remove(p.id);
          else tour.add(toTourStop(p));
          map?.closePopup();
        });
        el.appendChild(button);
      }
      return el;
    }

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      tourLayer.current = null;
    };
    // The map is built once per set of points.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, focusId]);

  // Besøgstur: numbered stops and a dashed line between them, in tour order.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = tourLayer.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    if (stops.length === 0) return;
    stops.forEach((s, i) => {
      L.marker([s.latitude, s.longitude], {
        icon: L.divIcon({ className: "", html: `<span class="crm-tour-stop">${i + 1}</span>`, iconSize: [26, 26], iconAnchor: [13, 30] }),
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
      }).addTo(layer);
    });
    if (stops.length > 1) {
      L.polyline(stops.map((s) => [s.latitude, s.longitude] as [number, number]), {
        color: cssVar("--color-navy", "#00385d"),
        weight: 3,
        opacity: 0.7,
        dashArray: "6 6",
        interactive: false,
      }).addTo(layer);
    }
  }, [stops, ready]);

  return (
    <div className="relative">
      <div
        ref={box}
        role="region"
        aria-label={m.mapLabel}
        data-testid="customer-map"
        data-ready={ready ? "1" : undefined}
        className="isolate z-0 h-[62vh] min-h-[360px] w-full overflow-hidden rounded-lg border border-line bg-navy-tint"
      />
      {!ready && <p className="absolute inset-0 grid place-items-center text-ink-muted">{m.loading}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={buttonClasses("ghost")}
          onClick={() => mapRef.current?.locate({ setView: true, maxZoom: 12 })}
        >
          <LocateFixed size={18} aria-hidden /> {m.myLocation}
        </button>
        {locationError && <p role="status" className="text-sm text-overdue">{m.locationDenied}</p>}
      </div>
    </div>
  );
}

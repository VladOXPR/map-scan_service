"use client";

import { useEffect, useRef, useState } from "react";
import type { BatteryData, ScanPromo } from "@cuub/core";
import { cuubClient } from "@/lib/cuubClient";
import { useDurationTimer } from "./useDurationTimer";

export interface ScanModalProps {
  stickerId: string;
  /** Rendered height of the card and the venue promo under it (0 while hidden), for laying out map chrome below it. */
  onHeightChange?: (px: number) => void;
  /** The Support button in the card: texts CUUB support. */
  onSupport: () => void;
  /** The promo's Directions: opens the venue's station on the map. */
  onDirections: (locationId: string) => void;
}

export function ScanModal({ stickerId, onHeightChange, onSupport, onDirections }: ScanModalProps) {
  const [open, setOpen] = useState(false);
  const [battery, setBattery] = useState<BatteryData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [returned, setReturned] = useState(false);
  const [promo, setPromo] = useState<ScanPromo | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let manufactureId = "";
      let stickerType = "type one";
      try {
        const result = await cuubClient.getBattery(stickerId);
        if (cancelled) return;
        if (result.success && result.data) {
          setBattery(result.data);
          manufactureId = String(result.data.manufacture_id ?? "");
          stickerType = String(result.data.type ?? "type one");
          const isReturned =
            result.data.duration &&
            String(result.data.duration).toLowerCase() === "battery returned";
          setReturned(!!isReturned);
        } else {
          setBattery(null);
        }
      } catch (err) {
        console.error("Error fetching battery data:", err);
        if (!cancelled) setBattery(null);
      }

      // Always create a visit so later Get App taps can mark it (POST …/app). The
      // answer names the venue the power bank was rented from: its promo opens on top.
      if (!cancelled) {
        try {
          const scan = await cuubClient.createScanRecord(stickerId, manufactureId, stickerType);
          const venue = (scan.data as { promo?: ScanPromo | null } | undefined)?.promo ?? null;
          if (!cancelled) setPromo(venue);
        } catch (err) {
          console.error("Error creating scan record:", err);
        }
      }

      if (!cancelled) {
        setLoaded(true);
        setOpen(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stickerId]);

  const visible = loaded && open;

  useEffect(() => {
    if (!onHeightChange) return;
    const el = cardRef.current;
    if (!visible || !el) {
      onHeightChange(0);
      return;
    }
    const report = () => onHeightChange(el.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, onHeightChange]);

  const showDuration = !!battery;
  const initialDuration =
    battery && !returned ? String(battery.duration ?? "00:00:00") : null;
  const duration = useDurationTimer(initialDuration, showDuration && !returned);

  if (!visible) return null;

  return (
    <div ref={cardRef} className="scan-top">
      <div className={`scan-card${showDuration ? "" : " scan-card--promo"}`}>
        {showDuration && (
          <div className="scan-card-stat">
            <div className="scan-card-label">Duration</div>
            <div className={`scan-card-value${returned ? " scan-card-value--returned" : ""}`}>
              {returned ? "Battery returned" : duration}
            </div>
          </div>
        )}
        <button type="button" className="cuub-support-btn cuub-support-btn--inline" onClick={onSupport}>
          Support
        </button>
      </div>
      {promo && <VenuePromo promo={promo} onDirections={() => onDirections(promo.locationId)} />}
    </div>
  );
}

/**
 * The venue the power bank was rented from, under the scan card, drawn like the
 * app's mini promo card: the venue's Google photo under glass, the host's latest
 * alert (or a thank-you naming the venue), and Directions. Every scan of a rented
 * battery opens it.
 */
function VenuePromo({ promo, onDirections }: { promo: ScanPromo; onDirections: () => void }) {
  const message = promo.message ?? `Thanks for charging at ${promo.title}!`;
  return (
    <div className="scan-promo" role="note" aria-label={`${promo.title}: ${message}`}>
      <div className="scan-promo-photo">
        <div className="scan-promo-frame">
          {promo.photoUrl ? <img src={promo.photoUrl} alt="" draggable={false} /> : null}
        </div>
      </div>
      <div className="scan-promo-body">
        <p className="scan-promo-message">{message}</p>
        <button type="button" className="scan-promo-directions" onClick={onDirections}>
          Directions
        </button>
      </div>
    </div>
  );
}

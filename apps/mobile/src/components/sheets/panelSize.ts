/**
 * The station panel's size, in points. Every station panel (a pin tap, Nearest, or a host's
 * notification) opens at this one height: changing snap points as the sheet opens drops it off screen.
 * Its contents are in points too, so the panel is sized to fit them, not as a share of the screen.
 */
export const STATION_PANEL_HANDLE = 24;
/** The tallest contents: header, venue photo, a tall 48-slot station, and the buttons. */
export const STATION_PANEL_BODY = 584;
/** Never more than this share of the screen, so a strip of map always shows on small phones. */
const MAX_SHARE = 0.9;

export function stationPanelBottomPad(bottomInset: number) {
  return Math.max(bottomInset, 20);
}

/** The whole sheet's height: handle, contents and the bottom safe area. */
export function stationPanelHeight(windowHeight: number, bottomInset: number) {
  const natural = STATION_PANEL_HANDLE + STATION_PANEL_BODY + stationPanelBottomPad(bottomInset);
  return Math.min(natural, Math.round(windowHeight * MAX_SHARE));
}

/** The promo message's type, shared with the measurer that counts its lines before the panel opens. */
export const PROMO_MESSAGE_TEXT = { fontSize: 24, lineHeight: 30, fontWeight: '700' as const };
export const PROMO_MESSAGE_MAX_LINES = 3;

/**
 * A host's panel: header (52), photo (202), the time and message (26 + 30 a line) and Directions (60),
 * with the body's 8pt top padding and 20pt gaps. Without a photo (a venue not on the map) it drops 222.
 */
export function promoPanelHeight(windowHeight: number, bottomInset: number, lines: number, withPhoto: boolean) {
  const shown = Math.max(1, Math.min(lines, PROMO_MESSAGE_MAX_LINES));
  const body = 8 + 52 + 20 + (withPhoto ? 202 + 20 : 0) + 26 + PROMO_MESSAGE_TEXT.lineHeight * shown + 20 + 60;
  const natural = STATION_PANEL_HANDLE + body + stationPanelBottomPad(bottomInset);
  return Math.min(natural, Math.round(windowHeight * MAX_SHARE));
}

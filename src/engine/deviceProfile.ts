export type DeviceKind = "mobile" | "tablet" | "desktop";

export interface DeviceProfile {
  kind: DeviceKind;
  isTouch: boolean;
  booksPerPage: number;
  shelfWidth: number;
  shelfSpacing: number;
}

export function detectDeviceProfile(width: number, height: number): DeviceProfile {
  const safeW = Math.max(width, 320);
  const safeH = Math.max(height, 400);
  const aspect = safeW / safeH;
  const isTouch =
    typeof window !== "undefined" &&
    (window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);

  if (safeW <= 680 || (aspect < 0.76 && safeW <= 820)) {
    return {
      kind: "mobile",
      isTouch: true,
      booksPerPage: 10,
      shelfWidth: 1.62,
      shelfSpacing: 2.08,
    };
  }

  if (safeW <= 1080 || aspect < 1.12) {
    return {
      kind: "tablet",
      isTouch,
      booksPerPage: 14,
      shelfWidth: 2.08,
      shelfSpacing: 2.54,
    };
  }

  return {
    kind: "desktop",
    isTouch,
    booksPerPage: 18,
    shelfWidth: 2.48,
    shelfSpacing: 2.86,
  };
}

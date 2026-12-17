export type PlayerOrientation = "auto" | "locked" | "landscape" | "landscapeLeft" | "landscapeRight" | "portrait";
export const ORIENTATION_OPTIONS: { id: PlayerOrientation; label: string }[] = [
  { id: "auto", label: "خودکار با جهت گوشی" },
  { id: "locked", label: "قفل در جهت فعلی" },
  { id: "landscape", label: "افقی خودکار" },
  { id: "landscapeLeft", label: "چرخش به چپ" },
  { id: "landscapeRight", label: "چرخش به راست" },
  { id: "portrait", label: "عمودی" },
];
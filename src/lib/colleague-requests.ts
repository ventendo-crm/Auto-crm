export const COLLEAGUE_REQUEST_KINDS = ["CALCULATE", "DOCUMENT", "CUSTOM"] as const;

export type ColleagueRequestKind = (typeof COLLEAGUE_REQUEST_KINDS)[number];

export const COLLEAGUE_REQUEST_LABELS: Record<ColleagueRequestKind, string> = {
  CALCULATE: "Просчитать автомобиль",
  DOCUMENT: "Добавить документ",
  CUSTOM: "Своя просьба",
};

export function colleagueRequestKindLabel(kind: string): string {
  if (kind in COLLEAGUE_REQUEST_LABELS) {
    return COLLEAGUE_REQUEST_LABELS[kind as ColleagueRequestKind];
  }
  return "Запрос";
}

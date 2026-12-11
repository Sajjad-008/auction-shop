export type ProhibitedKind = "weapons" | "drugs" | "adult" | "illegal";

export interface ModerationRules {
  strong: Record<ProhibitedKind, string[]>;
  weak: string[];
}

export const kindLabels: Record<ProhibitedKind, string> = {
  weapons: "سلاح و مهمات",
  drugs: "مواد مخدر",
  adult: "محتوای نامناسب",
  illegal: "کالای غیرقانونی",
};

export const defaultRules: ModerationRules = {
  strong: {
    weapons: [
      "اسلحه",
      "سلاح گرم",
      "تفنگ",
      "تپانچه",
      "کلت",
      "مسلسل",
      "کلاشینکف",
      "فشنگ",
      "مهمات",
      "نارنجک",
      "مواد منفجره",
      "gun",
      "pistol",
      "rifle",
      "firearm",
      "ammo",
      "ammunition",
      "grenade",
      "explosives",
    ],
    drugs: [
      "مواد مخدر",
      "هروئین",
      "کوکائین",
      "ماری جوانا",
      "حشیش",
      "heroin",
      "cocaine",
      "marijuana",
      "cannabis",
    ],
    adult: ["مستهجن", "پورن", "porn", "pornography"],
    illegal: [
      "اسکناس جعلی",
      "مدرک جعلی",
      "کارت ملی جعلی",
      "counterfeit",
      "fake id",
    ],
  },
  weak: [
    "چاقو",
    "خنجر",
    "شمشیر",
    "کمان",
    "knife",
    "dagger",
    "sword",
    "تریاک",
    "وافور",
    "قرص",
    "دارو",
    "مشروب",
    "الکل",
    "سیگار",
  ],
};

import type { MedalType } from '@prisma/client';

export const MEDAL_NAMES: Record<MedalType, string> = {
  FAST_WORKER: 'Entry Fragger',
  SHIELD: 'Flawless Defuser',
  EAGLE_EYE: 'Overwatch',
  GOLDEN_KD: 'Top Fragger',
  GROWTH_CHAMPION: 'Ace',
  NIGHT_OWL: 'Midnight Operative',
  COMPANY_PILLAR: 'The Global Elite',
  PROBLEM_SOLVER: 'Clutch Master',
  YEAR_STAR: 'HLTV #1 Player',
};

export const MEDAL_DESCRIPTIONS: Record<MedalType, string> = {
  FAST_WORKER: 'Hafta davomida eng ko\'p jarayonlarni yopgan',
  SHIELD: 'Hafta davomida xatosiz eng ko\'p jarayon bajargan',
  EAGLE_EYE: 'Boshqalarning eng ko\'p xatosini topgan',
  GOLDEN_KD: 'Oydagi eng yaxshi K/D ko\'rsatkichi',
  GROWTH_CHAMPION: 'Bir oyda kamida 100 ta furada ishlab, birorta ham xato qilmagan',
  NIGHT_OWL: 'Kechasi soat 22:00 dan 06:00 gacha eng ko\'p ishlagan',
  COMPANY_PILLAR: 'Choraklik eng yaxshi K/D',
  PROBLEM_SOLVER: 'Choraklik eng ko\'p xato topgan',
  YEAR_STAR: 'Yillik reytingda eng peshqadam xodim',
};

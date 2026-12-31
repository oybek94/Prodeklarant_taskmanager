import fastWorkerImg from '../assets/medals/Tezkor_deklarant.png';
import shieldImg from '../assets/medals/Qalqon.png';
import eagleEyeImg from '../assets/medals/Lochin_koz.png';
import goldenKdImg from '../assets/medals/Oltin_KD_Master.png';
import growthImg from "../assets/medals/O'sish_Chempioni.png";
import nightOwlImg from '../assets/medals/Tungi_boyqush.png';
import companyPillarImg from '../assets/medals/Kompaniya_ustuni.png';
import problemSolverImg from '../assets/medals/Muammolar_Kushandasi.png';
import yearStarImg from '../assets/medals/Yil_Deklaranti.png';

export type MedalType =
  | 'FAST_WORKER'
  | 'SHIELD'
  | 'EAGLE_EYE'
  | 'GOLDEN_KD'
  | 'GROWTH_CHAMPION'
  | 'NIGHT_OWL'
  | 'COMPANY_PILLAR'
  | 'PROBLEM_SOLVER'
  | 'YEAR_STAR';

export interface UserMedal {
  id: number;
  userId: number;
  medalType: MedalType;
  period: string;
  /** Boshqa xodimning medalida server qaytarmaydi (faqat admin va egasiga) */
  cashBonus?: number;
  xpBonus: number;
  awardedAt: string;
}

export const TIER_LABELS: Record<string, string> = {
  WEEKLY: 'Haftalik',
  MONTHLY: 'Oylik',
  QUARTERLY: 'Choraklik',
  YEARLY: 'Yillik'
};

export function formatPeriod(period: string) {
  if (period.includes('-W')) {
    const [year, week] = period.split('-W');
    return `${year}-yil ${week}-hafta`;
  }
  if (period.includes('-Q')) {
    const [year, quarter] = period.split('-Q');
    return `${year}-yil ${quarter}-chorak`;
  }
  if (period.length === 7 && period.includes('-')) {
    const [year, month] = period.split('-');
    const months = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
    return `${year}-yil ${months[parseInt(month) - 1]}`;
  }
  if (period.length === 4) {
    return `${period}-yil`;
  }
  return period;
}

/** 2026-12-31 dan berilmaydi. Oldin olgan xodimning medali profilida qoladi */
export const DISCONTINUED_MEDALS: readonly MedalType[] = ['COMPANY_PILLAR', 'PROBLEM_SOLVER'];

export const MEDAL_DETAILS: Record<MedalType, { name: string; description: string; /** Olish sharti: backend medalService.ts MIN_TASKS bilan bir xil bo'lsin */ condition: string; icon: string; image: string; color: string; bgClass: string; tier: 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY'; cashBonus: number; xpBonus: number }> = {
  FAST_WORKER: {
    name: 'Entry Fragger',
    description: 'Bir hafta ichida eng ko\'p jarayonlarni muvaffaqiyatli yopgan xodim.',
    condition: "haftada kamida 10 ta fura",
    icon: '🏃‍♂️',
    image: fastWorkerImg,
    color: 'text-blue-500',
    bgClass: 'bg-blue-100 dark:bg-blue-900/30',
    tier: 'WEEKLY',
    cashBonus: 100000,
    xpBonus: 20
  },
  SHIELD: {
    name: 'Flawless Defuser',
    description: 'Hafta davomida eng ko\'p jarayonni bajarib, mutlaqo 0 ta xato qilgan.',
    condition: "haftada kamida 10 ta fura",
    icon: '🛡️',
    image: shieldImg,
    color: 'text-emerald-500',
    bgClass: 'bg-emerald-100 dark:bg-emerald-900/30',
    tier: 'WEEKLY',
    cashBonus: 50000,
    xpBonus: 10
  },
  EAGLE_EYE: {
    name: 'Overwatch',
    description: 'Boshqa xodimlarning eng ko\'p xatosini topib, tizimga kiritgan.',
    condition: "haftada kamida 10 ta fura va admin tasdiqlagan 2 ta xato",
    icon: '🦅',
    image: eagleEyeImg,
    color: 'text-indigo-500',
    bgClass: 'bg-indigo-100 dark:bg-indigo-900/30',
    tier: 'WEEKLY',
    cashBonus: 100000,
    xpBonus: 20
  },
  GOLDEN_KD: {
    name: 'Top Fragger',
    description: 'Oy davomida K/D reytingida eng yuqori ko\'rsatkichga erishgan.',
    condition: "oyda kamida 35 ta fura",
    icon: '💎',
    image: goldenKdImg,
    color: 'text-yellow-500',
    bgClass: 'bg-yellow-100 dark:bg-yellow-900/30',
    tier: 'MONTHLY',
    cashBonus: 500000,
    xpBonus: 100
  },
  // Oylik sifat mukofoti: bazada bo'sh turgan GROWTH_CHAMPION turida saqlanadi
  GROWTH_CHAMPION: {
    name: 'Ace',
    description: 'Bir oyda kamida 100 ta furada ishlab, birorta ham xato qilmagan.',
    condition: "oyda kamida 100 ta fura",
    icon: '🎯',
    image: growthImg,
    color: 'text-amber-600',
    bgClass: 'bg-amber-100 dark:bg-amber-900/30',
    tier: 'MONTHLY',
    cashBonus: 1000000,
    xpBonus: 100
  },
  NIGHT_OWL: {
    name: 'Midnight Operative',
    description: "Oy davomida 22:00–06:00 oralig'ida eng ko'p bosqich yopgan xodim.",
    condition: "oyda kamida 35 ta fura",
    icon: '🦉',
    image: nightOwlImg,
    color: 'text-purple-500',
    bgClass: 'bg-purple-100 dark:bg-purple-900/30',
    tier: 'MONTHLY',
    cashBonus: 200000,
    xpBonus: 40
  },
  COMPANY_PILLAR: {
    name: 'The Global Elite',
    description: 'Oxirgi 3 oy davomida K/D reytingi eng yuqori bo\'lgan xodim.',
    condition: "chorakda kamida 100 ta fura",
    icon: '👑',
    image: companyPillarImg,
    color: 'text-amber-600',
    bgClass: 'bg-amber-100 dark:bg-amber-900/30',
    tier: 'QUARTERLY',
    cashBonus: 1500000,
    xpBonus: 300
  },
  PROBLEM_SOLVER: {
    name: 'Clutch Master',
    description: 'Oxirgi 3 oyda eng ko\'p sheriklarining xatosini topgan xodim.',
    condition: "chorakda kamida 100 ta fura va admin tasdiqlagan 5 ta xato",
    icon: '🧠',
    image: problemSolverImg,
    color: 'text-rose-500',
    bgClass: 'bg-rose-100 dark:bg-rose-900/30',
    tier: 'QUARTERLY',
    cashBonus: 1000000,
    xpBonus: 200
  },
  YEAR_STAR: {
    name: 'HLTV #1 Player',
    description: "Yil davomida eng ko'p XP to'plagan xodim.",
    condition: "1-maydan 31-dekabrgacha yig'ilgan XP",
    icon: '🌟',
    image: yearStarImg,
    color: 'text-yellow-400',
    bgClass: 'bg-gradient-to-r from-yellow-300 to-amber-500',
    tier: 'YEARLY',
    cashBonus: 10000000,
    xpBonus: 1000
  }
};

/** One line of advice from the day's figures, by fixed rules. No AI call, nothing sent anywhere. */
import type { Goal } from '@/lib/nutrition';

export type TipFacts = {
  /** The hour in India, 0 to 23. */
  hour: number;
  meals: number;
  /** Eaten over target; null without a plan, or while a meal of today has no figure. */
  protein: number | null;
  fibre: number | null;
  kcal: number | null;
  water: number | null;
  /** Minutes of workout today. */
  workout: number;
  goal: Goal | null;
  /** Days since the last weight; null if none was ever logged. */
  weighedDaysAgo: number | null;
};

type Rule = [(facts: TipFacts) => boolean, string];

const below = (value: number | null, limit: number) => value !== null && value < limit;

/** In order: the first that fits is said. */
export const TIPS: Rule[] = [
  [(f) => f.meals === 0 && f.hour >= 11, 'Aaj abhi tak khana log nahi hua. Jo khaya, ek line mein likh do.'],
  [(f) => f.hour >= 17 && below(f.protein, 0.6), 'Protein kam hai. Raat mein ande, paneer, chana, dal ya chicken le lo.'],
  [(f) => f.hour >= 12 && below(f.protein, 0.35), 'Protein peeche hai. Khane mein dahi ya ek katori dal jod lo.'],
  [(f) => f.kcal !== null && f.kcal > 1.1, 'Aaj target se upar ho. Raat ka khana halka rakho: salad, soup ya dal.'],
  [(f) => f.hour >= 17 && f.kcal !== null && f.kcal >= 0.9, 'Calories target ke paas hain. Ab meetha taal sako to achha.'],
  [(f) => f.hour >= 20 && f.meals > 0 && below(f.kcal, 0.5), 'Aaj kaafi kam khaya hai. Ek poori thali zaroor lo.'],
  [(f) => f.hour >= 14 && below(f.water, 0.4), 'Paani peeche hai. Abhi ek glass pi lo.'],
  [(f) => f.hour >= 18 && below(f.water, 0.75), 'Paani thoda baaki hai. Sone se pehle aaraam se pi lo.'],
  [(f) => f.hour >= 15 && below(f.fibre, 0.5), 'Fibre kam hai: ek phal, salad ya bhuna chana le lo.'],
  [(f) => f.workout >= 30, 'Workout ho gaya. Ab protein aur paani dono le lo.'],
  [(f) => f.hour >= 18 && f.workout === 0, 'Aaj workout nahi likha. Khane ke baad thodi der tehel lo.'],
  [(f) => f.hour < 11 && f.goal === 'lose', 'Subah protein se shuru karo: ande, moong chilla ya dahi.'],
  [(f) => f.hour >= 16 && f.goal === 'gain' && below(f.kcal, 0.6), 'Wazan badhana hai to shaam ko kela-doodh ya mungfali jod lo.'],
  [(f) => f.weighedDaysAgo === null || f.weighedDaysAgo > 7, 'Is hafte wazan nahi likha. Kal subah khali pet naap lo.'],
  [(f) => f.hour < 11, 'Naashta mat chhodo. Poha, upma ya dahi-paratha, sab chalega.'],
];

export const STEADY_TIP = 'Sab theek chal raha hai. Aise hi likhte raho.';

export const suggestionLine = (facts: TipFacts) => TIPS.find(([fits]) => fits(facts))?.[1] ?? STEADY_TIP;

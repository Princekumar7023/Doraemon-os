/** The app's own lines of encouragement, one per situation per day. No AI and no quota. */
import type { Situation } from './logic';

export const LINES = {
  allDone: [
    'Aaj ka hisaab poora. Chain se baitho.',
    'Sab tick ho gaye, din apna raha.',
    'Aaj tumne khud se kiya vaada nibhaya.',
    'Poora din set. Kal ke liye bhi thodi energy rakhna.',
    'List khali, dil halka.',
    'Aaj ka kaam aaj hi, bilkul sahi.',
    'Yahi chhote din milkar badi aadat bante hain.',
    'Sab ho gaya. Ab aaram kamaya hua hai.',
    'Aaj ka din tumhare naam raha.',
    'Ek aur poora din jama ho gaya.',
  ],
  broken: [
    'Ek din chhoota, safar nahi. Aaj se phir.',
    'Koi baat nahi, wapas aana hi asli jeet hai.',
    'Streak tooti hai, himmat nahi. Ek tick se shuru.',
    'Kal jo hua so hua, aaj khali panna hai.',
    'Dheere se hi sahi, aaj phir pakad lo.',
    'Gap aa jaata hai. Bas lamba mat hone do.',
    'Nayi ginti bhi ek se hi shuru hoti hai.',
    'Khud pe naraz mat ho, bas aaj wala kar lo.',
    'Raasta wahi hai, jahan chhoda tha wahin se chalo.',
    'Aaj ka chhota sa kadam kal ko aasaan kar dega.',
  ],
  milestone3: [
    'Teen din lagataar, aadat ki neev pad gayi.',
    'Teen ho gaye. Shuruaat pakki lag rahi hai.',
    'Tisra din bhi nibha, ab rukna mat.',
    'Teen din ka silsila ban gaya, badhiya.',
  ],
  milestone7: [
    'Poora hafta bina chhode. Kamaal.',
    'Saat din seedhe, ab yeh tumhara routine hai.',
    'Ek hafta poora, khud ko shabashi do.',
    'Saat mein se saat. Saaf hisaab.',
  ],
  milestone21: [
    'Ikkees din. Ab aadat tumhe khud yaad dilayegi.',
    'Teen hafte lagataar, yeh mazaak nahi.',
    'Ikkees din ki mehnat ab dikhne lagi hai.',
    'Teen hafte nibha diye, aage aasaan hai.',
  ],
  milestone30: [
    'Poora mahina. Tum wahi ho jo karte rehte ho.',
    'Tees din seedhe, bahut bada padaav hai.',
    'Ek mahine ka silsila, garv karne layak.',
    'Tees tick ek line mein. Lajawaab.',
  ],
  milestone100: [
    'Sau din. Yeh ab pehchaan ban gayi hai.',
    'Sau din lagataar, bahut kam log yahan tak aate hain.',
    'Teen ank ka streak. Sach mein shandaar.',
    'Sau baar khud ko chuna tumne.',
  ],
  nudge: [
    'Pehla tick sabse bhari hota hai, abhi laga do.',
    'Bas paanch minute do, baaki apne aap hoga.',
    'Aaj ka khaata abhi khali hai.',
    'Sabse aasaan wali se shuru karo.',
    'Streak intezaar mein hai, ek tick de do.',
    'Mann na ho tab bhi thoda sa kar lo.',
    'Abhi waqt hai, raat pe mat chhodo.',
    'Chhota shuru karo, par aaj hi.',
    'Ek kaam uthao, din chal padega.',
    'Kal ka tum aaj wale tick ka shukriya karega.',
  ],
  ordinary: [
    'Achha chal raha hai, thoda aur.',
    'Aadha raasta bhi raasta hai, poora kar lo.',
    'Jo ho gaya woh pakka, baaki bhi ho jayega.',
    'Ek ek tick se hi baat banti hai.',
    'Raftaar theek hai, bas rukna nahi.',
    'Aaj ki ginti shuru ho chuki hai.',
    'Jo bacha hai, woh zyada bada nahi.',
    'Dheema chalega, band nahi.',
    'Aaj bhi haazir ho, yahi badi baat hai.',
    'Thoda sa aur, phir din poora.',
  ],
} as const;

export type LineBank = keyof typeof LINES;

export const bankOf = (situation: Situation): LineBank =>
  situation.kind === 'milestone' ? `milestone${situation.reached}` : situation.kind;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The same line all day, and another the next: banks are walked in order, one step per India date,
 * and no line sits in two banks.
 */
export function pickLine(situation: Situation, today: string): string {
  const lines = LINES[bankOf(situation)];
  return lines[Math.floor(Date.parse(`${today}T00:00:00Z`) / DAY_MS) % lines.length];
}

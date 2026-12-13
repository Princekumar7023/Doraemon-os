/** One icon for each expense category, and for the whole-month budget. */
import {
  BusIcon,
  DotsThreeIcon,
  FilmSlateIcon,
  ForkKnifeIcon,
  GraduationCapIcon,
  HeartbeatIcon,
  HouseLineIcon,
  PiggyBankIcon,
  ReceiptIcon,
  ShoppingBagIcon,
  WalletIcon,
  type Icon,
} from '@/components/ui/icons';

const ICONS: Record<string, Icon> = {
  Overall: WalletIcon,
  Food: ForkKnifeIcon,
  Transport: BusIcon,
  Bills: ReceiptIcon,
  Shopping: ShoppingBagIcon,
  Health: HeartbeatIcon,
  Education: GraduationCapIcon,
  Entertainment: FilmSlateIcon,
  Rent: HouseLineIcon,
  Savings: PiggyBankIcon,
  Other: DotsThreeIcon,
};

export const categoryIcon = (category: string): Icon => ICONS[category] ?? DotsThreeIcon;

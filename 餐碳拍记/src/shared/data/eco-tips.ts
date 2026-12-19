/**
 * 可持续饮食小贴士（今天页数据卡后展示，每天轮换一条）
 *
 * 口径：语气贴心友好、给出**今天就能做的小行动**，不说教；
 * 每条控制在两句话以内，长文案在卡片里自然换行。
 */

import {
  Flame,
  Leaf,
  Milk,
  Package,
  Recycle,
  ShoppingBag,
  ShoppingBasket,
  Sun,
  Utensils,
  Wheat,
  type LucideIcon,
} from 'lucide-react'

export interface EcoTip {
  icon: LucideIcon
  text: string
}

export const ECO_TIPS: readonly EcoTip[] = [
  {
    icon: ShoppingBasket,
    text: '逛菜市场时优先看看本地农户的摊位——运输和冷藏的碳排放降下来了，菜也更新鲜。',
  },
  {
    icon: Leaf,
    text: '这周挑一顿试试无肉餐，用豆腐、豆类代替肉。畜牧业是食物碳排放里最大的一块，一顿也是贡献。',
  },
  {
    icon: Utensils,
    text: '备餐时少做一点点、剩菜好好利用。被浪费的食物，碳排放也跟着白费了。',
  },
  {
    icon: Wheat,
    text: '跟着节气吃东西：当季的蔬菜水果少大棚、少长途，价钱通常也更可爱。',
  },
  {
    icon: Milk,
    text: '早餐把一杯牛奶换成豆奶试试？小小一次替换，累积一年的差别很可观。',
  },
  {
    icon: Package,
    text: '买食材时尽量选简易包装的，少一层塑料，生产和焚烧的碳排放都少一点。',
  },
  {
    icon: Recycle,
    text: '果皮菜叶别急着扔，攒起来做堆肥——它们回到土里，比进垃圾场温暖得多。',
  },
  {
    icon: Flame,
    text: '做饭多用电、集中批量做，少开一次长时间的小火慢炖，燃气省下的都是碳。',
  },
  {
    icon: ShoppingBag,
    text: '出门买菜带上布袋和餐盒，一次性包装能少一个是一个。',
  },
  {
    icon: Sun,
    text: '试试自己发一次豆芽、种一盆香葱？亲手种的食物，连心情都会低碳起来。',
  },
] as const

/** 当天贴士：按日期稳定轮换（同一天进 App 看到的都是同一条） */
export function ecoTipOfDay(dateISO: string): EcoTip {
  let hash = 0
  for (const char of dateISO) {
    hash = (hash * 31 + char.charCodeAt(0)) % 9973
  }
  return ECO_TIPS[hash % ECO_TIPS.length]
}

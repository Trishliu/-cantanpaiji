/**
 * 食材全生命周期碳排放因子库（本地数据，随 App 走，无需联网）
 *
 * 口径：**全生命周期**（life cycle assessment, LCA）—— 每 kg 可食食材从生产、加工、
 * 包装、运输、零售到家庭烹饪与损耗的合计 CO₂ 当量（kg CO₂e/kg），不含餐具与外卖包装。
 *
 * 取值综合自公开研究，按常见中位数量级取整：
 *  - Poore & Nemecek (2018), *Science*：全球食物系统 LCA 数据库（牛肉 ~60、奶酪 ~13–21、
 *    咖啡 ~17、巧克力 ~19 量级均出自该研究的汇总区间）；
 *  - Our World in Data（基于同一研究的食物碳排放条目）；
 *  - 中国食物生命周期口径的公开资料（米饭 ~3–4、猪肉 ~7–12、鸡肉 ~6–10 量级）。
 *
 * **这是研究员可校准的本地文件**：因子按自己的研究口径改这里的数值即可，全局生效；
 * 应用内所有计算（每餐小计 / 日汇总 / 周月统计）都从这里读，没有任何地方写死因子。
 */

export type FoodCategoryId =
  | 'staple'
  | 'meat'
  | 'seafood'
  | 'egg'
  | 'bean'
  | 'dairy'
  | 'vegetable'
  | 'fruit'
  | 'snack'
  | 'condiment'

export interface FoodCategory {
  id: FoodCategoryId
  name: string
}

export interface FoodItem {
  id: string
  name: string
  category: FoodCategoryId
  /** 全生命周期排放因子：kg CO₂e / kg 食材 */
  factor: number
  /** 常见单份克重（g），用于添加食材时的默认值 */
  defaultGrams: number
}

export const FOOD_CATEGORIES: readonly FoodCategory[] = [
  { id: 'staple', name: '主食谷物' },
  { id: 'meat', name: '肉禽' },
  { id: 'seafood', name: '水产' },
  { id: 'egg', name: '蛋' },
  { id: 'bean', name: '豆制品' },
  { id: 'dairy', name: '奶制品' },
  { id: 'vegetable', name: '蔬菜' },
  { id: 'fruit', name: '水果' },
  { id: 'snack', name: '零食饮料' },
  { id: 'condiment', name: '油盐调味' },
] as const

export const FOOD_ITEMS: readonly FoodItem[] = [
  // ---- 主食谷物 ----
  { id: 'rice', name: '米饭（大米）', category: 'staple', factor: 3.2, defaultGrams: 150 },
  { id: 'noodle', name: '面条', category: 'staple', factor: 1.6, defaultGrams: 120 },
  { id: 'flour', name: '馒头 / 面粉制品', category: 'staple', factor: 1.6, defaultGrams: 100 },
  { id: 'bread', name: '面包', category: 'staple', factor: 1.5, defaultGrams: 80 },
  { id: 'oat', name: '燕麦', category: 'staple', factor: 1.6, defaultGrams: 50 },
  { id: 'sweetPotato', name: '红薯 / 紫薯', category: 'staple', factor: 0.4, defaultGrams: 150 },
  { id: 'corn', name: '玉米', category: 'staple', factor: 0.6, defaultGrams: 150 },
  { id: 'riceNoodle', name: '米粉 / 米线', category: 'staple', factor: 2.8, defaultGrams: 150 },
  { id: 'congee', name: '白粥', category: 'staple', factor: 1.2, defaultGrams: 300 },
  { id: 'taro', name: '芋头', category: 'staple', factor: 0.5, defaultGrams: 120 },
  { id: 'yam', name: '山药', category: 'staple', factor: 0.6, defaultGrams: 100 },
  { id: 'niangao', name: '年糕', category: 'staple', factor: 2.2, defaultGrams: 100 },

  // ---- 肉禽 ----
  { id: 'beef', name: '牛肉', category: 'meat', factor: 60.0, defaultGrams: 100 },
  { id: 'pork', name: '猪肉', category: 'meat', factor: 7.6, defaultGrams: 100 },
  { id: 'lamb', name: '羊肉', category: 'meat', factor: 24.0, defaultGrams: 80 },
  { id: 'chicken', name: '鸡肉', category: 'meat', factor: 6.1, defaultGrams: 100 },
  { id: 'duck', name: '鸭肉', category: 'meat', factor: 5.5, defaultGrams: 100 },
  { id: 'sausage', name: '香肠 / 火腿肠', category: 'meat', factor: 8.5, defaultGrams: 50 },
  { id: 'bacon', name: '培根', category: 'meat', factor: 12.0, defaultGrams: 30 },
  { id: 'meatball', name: '肉丸 / 速冻肉制品', category: 'meat', factor: 8.0, defaultGrams: 80 },
  { id: 'chickenBreast', name: '鸡胸肉', category: 'meat', factor: 5.0, defaultGrams: 100 },
  { id: 'chickenWing', name: '鸡翅', category: 'meat', factor: 7.0, defaultGrams: 80 },
  { id: 'chickenLeg', name: '鸡腿肉', category: 'meat', factor: 6.5, defaultGrams: 100 },
  { id: 'beefBrisket', name: '牛腩', category: 'meat', factor: 55.0, defaultGrams: 100 },
  { id: 'porkBelly', name: '五花肉', category: 'meat', factor: 12.0, defaultGrams: 80 },
  { id: 'porkRib', name: '排骨（猪）', category: 'meat', factor: 9.0, defaultGrams: 100 },
  { id: 'lambRoll', name: '羊肉卷', category: 'meat', factor: 30.0, defaultGrams: 80 },

  // ---- 水产 ----
  { id: 'fish', name: '鱼类（平均）', category: 'seafood', factor: 3.4, defaultGrams: 120 },
  { id: 'shrimp', name: '虾', category: 'seafood', factor: 11.0, defaultGrams: 80 },
  { id: 'shellfish', name: '贝类 / 蛤蜊', category: 'seafood', factor: 5.0, defaultGrams: 80 },
  { id: 'crab', name: '蟹', category: 'seafood', factor: 6.0, defaultGrams: 100 },
  { id: 'squid', name: '鱿鱼', category: 'seafood', factor: 4.0, defaultGrams: 80 },
  { id: 'seaweed', name: '紫菜 / 海带', category: 'seafood', factor: 1.5, defaultGrams: 15 },
  { id: 'salmon', name: '三文鱼', category: 'seafood', factor: 6.0, defaultGrams: 100 },
  { id: 'hairtail', name: '带鱼', category: 'seafood', factor: 4.5, defaultGrams: 100 },

  // ---- 蛋 ----
  { id: 'egg', name: '鸡蛋', category: 'egg', factor: 3.8, defaultGrams: 50 },
  { id: 'quailEgg', name: '鹌鹑蛋', category: 'egg', factor: 3.8, defaultGrams: 30 },
  { id: 'saltedEgg', name: '咸鸭蛋', category: 'egg', factor: 5.0, defaultGrams: 50 },

  // ---- 豆制品 ----
  { id: 'tofu', name: '豆腐', category: 'bean', factor: 2.0, defaultGrams: 150 },
  { id: 'driedTofu', name: '豆干', category: 'bean', factor: 2.4, defaultGrams: 80 },
  { id: 'soyMilk', name: '豆浆', category: 'bean', factor: 1.0, defaultGrams: 250 },
  { id: 'fuzhu', name: '腐竹', category: 'bean', factor: 4.0, defaultGrams: 30 },
  { id: 'edamame', name: '毛豆', category: 'bean', factor: 0.9, defaultGrams: 100 },

  // ---- 奶制品 ----
  { id: 'milk', name: '牛奶', category: 'dairy', factor: 2.8, defaultGrams: 250 },
  { id: 'yogurt', name: '酸奶', category: 'dairy', factor: 2.6, defaultGrams: 150 },
  { id: 'cheese', name: '奶酪', category: 'dairy', factor: 13.0, defaultGrams: 30 },
  { id: 'cream', name: '淡奶油', category: 'dairy', factor: 7.0, defaultGrams: 30 },

  // ---- 蔬菜 ----
  { id: 'leafyGreen', name: '叶菜（青菜 / 菠菜等）', category: 'vegetable', factor: 0.6, defaultGrams: 100 },
  { id: 'tomato', name: '番茄', category: 'vegetable', factor: 1.4, defaultGrams: 100 },
  { id: 'cucumber', name: '黄瓜', category: 'vegetable', factor: 0.6, defaultGrams: 100 },
  { id: 'broccoli', name: '西兰花', category: 'vegetable', factor: 0.8, defaultGrams: 100 },
  { id: 'potato', name: '土豆', category: 'vegetable', factor: 0.5, defaultGrams: 120 },
  { id: 'eggplant', name: '茄子', category: 'vegetable', factor: 0.8, defaultGrams: 120 },
  { id: 'mushroom', name: '菌菇', category: 'vegetable', factor: 1.2, defaultGrams: 80 },
  { id: 'scallion', name: '葱', category: 'vegetable', factor: 0.6, defaultGrams: 10 },
  { id: 'ginger', name: '姜', category: 'vegetable', factor: 0.8, defaultGrams: 5 },
  { id: 'garlic', name: '蒜', category: 'vegetable', factor: 1.0, defaultGrams: 10 },
  { id: 'cilantro', name: '香菜', category: 'vegetable', factor: 0.6, defaultGrams: 10 },
  { id: 'chive', name: '韭菜', category: 'vegetable', factor: 0.7, defaultGrams: 60 },
  { id: 'onion', name: '洋葱', category: 'vegetable', factor: 0.5, defaultGrams: 60 },
  { id: 'cabbage', name: '白菜 / 娃娃菜', category: 'vegetable', factor: 0.4, defaultGrams: 100 },
  { id: 'lettuce', name: '生菜', category: 'vegetable', factor: 0.5, defaultGrams: 60 },
  { id: 'radish', name: '萝卜', category: 'vegetable', factor: 0.4, defaultGrams: 100 },
  { id: 'beanSprout', name: '豆芽', category: 'vegetable', factor: 0.6, defaultGrams: 80 },
  { id: 'pepper', name: '青椒', category: 'vegetable', factor: 1.0, defaultGrams: 50 },
  { id: 'pumpkin', name: '南瓜', category: 'vegetable', factor: 0.5, defaultGrams: 120 },
  { id: 'winterMelon', name: '冬瓜', category: 'vegetable', factor: 0.4, defaultGrams: 120 },
  { id: 'loofah', name: '丝瓜', category: 'vegetable', factor: 0.6, defaultGrams: 120 },
  { id: 'lotusRoot', name: '莲藕', category: 'vegetable', factor: 0.8, defaultGrams: 100 },
  { id: 'purpleCabbage', name: '紫甘蓝', category: 'vegetable', factor: 0.5, defaultGrams: 60 },
  { id: 'cherryTomato', name: '圣女果', category: 'vegetable', factor: 1.6, defaultGrams: 80 },

  // ---- 水果 ----
  { id: 'apple', name: '苹果', category: 'fruit', factor: 0.4, defaultGrams: 150 },
  { id: 'banana', name: '香蕉', category: 'fruit', factor: 0.8, defaultGrams: 120 },
  { id: 'citrus', name: '柑橘 / 橙子', category: 'fruit', factor: 0.5, defaultGrams: 150 },
  { id: 'berries', name: '浆果（草莓 / 蓝莓）', category: 'fruit', factor: 1.2, defaultGrams: 80 },
  { id: 'watermelon', name: '西瓜', category: 'fruit', factor: 0.5, defaultGrams: 300 },
  { id: 'grape', name: '葡萄', category: 'fruit', factor: 0.9, defaultGrams: 120 },
  { id: 'pear', name: '梨', category: 'fruit', factor: 0.5, defaultGrams: 150 },
  { id: 'peach', name: '桃 / 油桃', category: 'fruit', factor: 0.6, defaultGrams: 150 },
  { id: 'mango', name: '芒果', category: 'fruit', factor: 1.4, defaultGrams: 150 },
  { id: 'kiwi', name: '猕猴桃', category: 'fruit', factor: 1.2, defaultGrams: 100 },

  // ---- 零食饮料 ----
  { id: 'chocolate', name: '巧克力', category: 'snack', factor: 16.0, defaultGrams: 30 },
  { id: 'chips', name: '薯片', category: 'snack', factor: 3.5, defaultGrams: 50 },
  { id: 'cookie', name: '饼干 / 糕点', category: 'snack', factor: 2.5, defaultGrams: 50 },
  { id: 'cola', name: '碳酸饮料', category: 'snack', factor: 0.4, defaultGrams: 330 },
  { id: 'juice', name: '果汁', category: 'snack', factor: 1.2, defaultGrams: 250 },
  { id: 'coffee', name: '咖啡（豆）', category: 'snack', factor: 11.0, defaultGrams: 15 },
  { id: 'beer', name: '啤酒', category: 'snack', factor: 1.1, defaultGrams: 330 },
  { id: 'iceCream', name: '冰淇淋', category: 'snack', factor: 2.4, defaultGrams: 100 },
  { id: 'nuts', name: '混合坚果', category: 'snack', factor: 2.4, defaultGrams: 30 },
  { id: 'cake', name: '蛋糕', category: 'snack', factor: 4.2, defaultGrams: 100 },
  { id: 'milkTea', name: '奶茶', category: 'snack', factor: 2.6, defaultGrams: 400 },
  { id: 'instantNoodle', name: '方便面', category: 'snack', factor: 5.0, defaultGrams: 100 },

  // ---- 油盐调味 ----
  { id: 'vegOil', name: '植物油', category: 'condiment', factor: 4.0, defaultGrams: 15 },
  { id: 'butter', name: '黄油', category: 'condiment', factor: 12.0, defaultGrams: 10 },
  { id: 'sugar', name: '糖', category: 'condiment', factor: 2.0, defaultGrams: 10 },
  { id: 'soySauce', name: '酱油 / 咸味调料', category: 'condiment', factor: 1.8, defaultGrams: 15 },
  { id: 'honey', name: '蜂蜜', category: 'condiment', factor: 2.0, defaultGrams: 15 },
  { id: 'vinegar', name: '醋', category: 'condiment', factor: 0.9, defaultGrams: 10 },
  { id: 'salt', name: '盐', category: 'condiment', factor: 0.2, defaultGrams: 3 },
  { id: 'chiliPowder', name: '辣椒粉 / 干辣椒', category: 'condiment', factor: 2.0, defaultGrams: 5 },
  { id: 'spice', name: '香辛料（八角 / 花椒等）', category: 'condiment', factor: 3.0, defaultGrams: 3 },
  { id: 'ketchup', name: '番茄酱', category: 'condiment', factor: 2.2, defaultGrams: 20 },
  { id: 'sesame', name: '芝麻', category: 'condiment', factor: 3.0, defaultGrams: 5 },
] as const

const ITEM_BY_ID = new Map(FOOD_ITEMS.map((item) => [item.id, item]))

export function getFoodItem(id: string): FoodItem | undefined {
  return ITEM_BY_ID.get(id)
}

/** 按名称搜索（支持别名包含匹配，大小写不敏感） */
export function searchFoodItems(keyword: string): FoodItem[] {
  const kw = keyword.trim().toLowerCase()
  if (!kw) return []
  return FOOD_ITEMS.filter(
    (item) => item.name.toLowerCase().includes(kw) || item.id.toLowerCase().includes(kw),
  )
}

/**
 * 把识别服务返回的食材名匹配到本地因子库。
 * 匹配顺序：完全相等 → 互相包含 → 关键词包含；匹配不上返回 undefined（按"未收录"处理）。
 */
export function matchFoodItem(rawName: string): FoodItem | undefined {
  const name = rawName.trim().toLowerCase()
  if (!name) return undefined
  const exact = FOOD_ITEMS.find((item) => item.name.toLowerCase() === name)
  if (exact) return exact
  const contained = FOOD_ITEMS.find(
    (item) => item.name.toLowerCase().includes(name) || name.includes(item.name.toLowerCase()),
  )
  if (contained) return contained
  return FOOD_ITEMS.find((item) => item.name.toLowerCase().split(/[\s/（）()·、]/).some((part) => part.length >= 2 && name.includes(part)))
}

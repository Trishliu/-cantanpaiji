/**
 * 本地数据层：IndexedDB（餐食记录 + 拍照草稿）
 *
 * 为什么用 IndexedDB 而不是 localStorage：每条记录带两张压缩图（全图 + 缩略图），
 * localStorage 只有约 5MB 且是同步 API；IndexedDB 可直接存 Blob、容量大、异步不卡界面。
 * 数据只落本机，不联网、不上传（产品口径：照片与碳排放数据均保存在本机）。
 */

const DB_NAME = 'carbon-meal'
const DB_VERSION = 3
const STORE_MEALS = 'meals'
const STORE_DRAFTS = 'drafts'
const STORE_FOOD_REPORTS = 'foodReports'

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export const MEAL_TYPES: readonly { id: MealType; name: string }[] = [
  { id: 'breakfast', name: '早餐' },
  { id: 'lunch', name: '午餐' },
  { id: 'dinner', name: '晚餐' },
  { id: 'snack', name: '加餐' },
] as const

export function mealTypeName(type: MealType): string {
  return MEAL_TYPES.find((t) => t.id === type)?.name ?? '加餐'
}

/** 按当前时间推断餐别：新建草稿时的默认值，用户可在分析页改 */
export function guessMealType(): MealType {
  const hour = new Date().getHours()
  if (hour < 10) return 'breakfast'
  if (hour < 14) return 'lunch'
  if (hour < 20) return 'dinner'
  return 'snack'
}

/** 一条食材明细：冗余存 name / factor，因子库日后更新也不影响历史记录 */
export interface MealItem {
  foodId: string
  name: string
  grams: number
  factor: number
}

export interface Meal {
  id: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  mealType: MealType
  createdAt: number
  items: MealItem[]
  photo: Blob
  thumb: Blob
  /** 识别来源：manual = 食材库手动确认；ai = 识别服务候选后确认 */
  recognizedBy: 'manual' | 'ai'
  /** 记录所属账号（登录后保存时写入；未登录的旧记录没有该字段） */
  userId?: string
}

/** 拍照后的草稿：照片 + 分析中的食材/餐别。未保存前都落库，刷新、去登录再回来都不丢 */
export interface MealDraft {
  id: string
  createdAt: number
  photo: Blob
  thumb: Blob
  items: MealItem[]
  mealType: MealType
}

let dbPromise: Promise<IDBDatabase> | undefined

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_MEALS)) {
          const meals = db.createObjectStore(STORE_MEALS, { keyPath: 'id' })
          meals.createIndex('by_date', 'date', { unique: false })
        }
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(STORE_FOOD_REPORTS)) {
          db.createObjectStore(STORE_FOOD_REPORTS, { keyPath: 'id' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('IndexedDB 打开失败'))
    })
  }
  return dbPromise
}

/** 在单个 objectStore 上执行一个 Request，Promise 化（所有操作都是单 store） */
function runReq<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(storeName, mode)
        const request = fn(transaction.objectStore(storeName))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('IndexedDB 操作失败'))
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 事务中止'))
      }),
  )
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/* ------------------------------- 草稿 ------------------------------- */

export async function createDraft(input: {
  photo: Blob
  thumb: Blob
  mealType?: MealType
}): Promise<MealDraft> {
  const draft: MealDraft = {
    id: newId('draft'),
    createdAt: Date.now(),
    items: [],
    mealType: guessMealType(),
    ...input,
  }
  await runReq(STORE_DRAFTS, 'readwrite', (store) => store.put(draft))
  return draft
}

export async function getDraft(id: string): Promise<MealDraft | undefined> {
  return runReq(STORE_DRAFTS, 'readonly', (store) => store.get(id))
}

/** 更新草稿的分析中状态（食材明细 / 餐别），供去登录再回来时恢复 */
export async function updateDraft(
  id: string,
  patch: Partial<Pick<MealDraft, 'items' | 'mealType'>>,
): Promise<void> {
  const draft = await getDraft(id)
  if (!draft) return
  await runReq(STORE_DRAFTS, 'readwrite', (store) => store.put({ ...draft, ...patch }))
}

export async function deleteDraft(id: string): Promise<void> {
  await runReq(STORE_DRAFTS, 'readwrite', (store) => store.delete(id))
}

/* ------------------------------- 餐食 ------------------------------- */

export interface SaveMealInput {
  date: string
  mealType: MealType
  items: MealItem[]
  photo: Blob
  thumb: Blob
  recognizedBy: 'manual' | 'ai'
  userId?: string
}

export async function saveMeal(input: SaveMealInput): Promise<Meal> {
  const meal: Meal = { id: newId('meal'), createdAt: Date.now(), ...input }
  await runReq(STORE_MEALS, 'readwrite', (store) => store.put(meal))
  return meal
}

export async function getMeal(id: string): Promise<Meal | undefined> {
  return runReq(STORE_MEALS, 'readonly', (store) => store.get(id))
}

export async function listMeals(): Promise<Meal[]> {
  const meals = await runReq(STORE_MEALS, 'readonly', (store) => store.getAll())
  return meals.sort((a, b) => b.createdAt - a.createdAt)
}

export async function listMealsByDate(date: string): Promise<Meal[]> {
  const meals = await runReq(STORE_MEALS, 'readonly', (store) =>
    store.index('by_date').getAll(date),
  )
  return meals.sort((a, b) => a.createdAt - b.createdAt)
}

export async function deleteMeal(id: string): Promise<void> {
  await runReq(STORE_MEALS, 'readwrite', (store) => store.delete(id))
}

/* --------------------------- 未收录食材上报 --------------------------- */

/**
 * 用户上报的「因子库里没有的食材」（如葱）。本 App 没有云端后台，
 * 上报存在本机：用户在统计页查看、复制清单发给开发者，由开发者补进因子库。
 * 上报时可选择「同时加入本餐」——以自定义食材形式记入，因子为 0（不计碳排放，
 *  UI 标注「未收录」），不阻塞记录。
 */
export interface FoodReport {
  id: string
  name: string
  category?: string
  note?: string
  createdAt: number
}

export async function saveFoodReport(input: { name: string; category?: string; note?: string }): Promise<FoodReport> {
  const report: FoodReport = { id: newId('food'), createdAt: Date.now(), ...input }
  await runReq(STORE_FOOD_REPORTS, 'readwrite', (store) => store.put(report))
  return report
}

export async function listFoodReports(): Promise<FoodReport[]> {
  const reports = await runReq(STORE_FOOD_REPORTS, 'readonly', (store) => store.getAll())
  return reports.sort((a, b) => b.createdAt - a.createdAt)
}

export async function deleteFoodReport(id: string): Promise<void> {
  await runReq(STORE_FOOD_REPORTS, 'readwrite', (store) => store.delete(id))
}

export async function clearFoodReports(): Promise<void> {
  await runReq(STORE_FOOD_REPORTS, 'readwrite', (store) => store.clear())
}

// src/modules/menu.js
// 菜单数据层：加载 data/menu.json（带缓存兜底），并按分类 / 当前时间整理品项状态。
import clock from '../core/clock.js';
import { fetchWithCache } from '../core/cache.js';
import { itemState } from '../core/rules.js';

let memo = null;

/** 加载菜单（优先网络，失败时用快照；都没有则抛错，由界面显示 moduleFail） */
function inlineMenu() {
  if (typeof document === 'undefined') return null;
  const node = document.getElementById('menu-data');
  if (!node) return null;
  try {
    return JSON.parse(node.textContent);
  } catch {
    return null;
  }
}

export async function loadMenu() {
  if (memo) return memo;
  const inline = inlineMenu();
  if (inline) {
    memo = inline;
    return memo;
  }
  const url = new URL('../../data/menu.json', import.meta.url);
  const res = await fetchWithCache(url, { name: 'menu' });
  if (!res.data) throw new Error('menu.json 无法加载，且没有可用快照');
  memo = res.data;
  return memo;
}

/** 分类按 order 排序 */
export function sortedCategories(menu) {
  return [...((menu && menu.categories) || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** 按 id 找品项 */
export function itemById(menu, id) {
  return ((menu && menu.items) || []).find((it) => it.id === id) || null;
}

/** 某分类（'all' 为全部）此刻可显示的品项 + 状态 */
export function itemsIn(menu, categoryId = 'all', date = clock.now()) {
  return ((menu && menu.items) || [])
    .filter((it) => !it.hidden && (categoryId === 'all' || it.category === categoryId))
    .map((item) => ({ item, state: itemState(item, date) }));
}

/** 语言 -> 分类名 / 品项名的取值小工具 */
export function localizedName(obj, lang = 'zh') {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] || obj.zh || obj.en || obj.it || '';
}

const menuModule = { loadMenu, sortedCategories, itemById, itemsIn, localizedName };
export default menuModule;

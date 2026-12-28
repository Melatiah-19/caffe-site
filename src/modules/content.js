// src/modules/content.js
// 故事与活动数据加载：同样走 fetchWithCache，断网时退回快照。
import { fetchWithCache } from '../core/cache.js';

export async function loadStories() {
  const url = new URL('../../data/stories.json', import.meta.url);
  const res = await fetchWithCache(url, { name: 'stories' });
  return res.data || null;
}

export async function loadEvents() {
  const url = new URL('../../data/events.json', import.meta.url);
  const res = await fetchWithCache(url, { name: 'events' });
  return res.data || null;
}

const content = { loadStories, loadEvents };
export default content;

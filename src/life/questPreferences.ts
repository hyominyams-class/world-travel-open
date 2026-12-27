const KEY = 'seoul.life.ui.v1';
export function loadQuestVisibility(storage: Pick<Storage, 'getItem'> | null): boolean {
  try { const value = JSON.parse(storage?.getItem(KEY) ?? 'null'); return typeof value?.questOpen === 'boolean' ? value.questOpen : true; } catch { return true; }
}
export function saveQuestVisibility(questOpen: boolean, storage: Pick<Storage, 'setItem'> | null): boolean {
  try { if (!storage) return false; storage.setItem(KEY, JSON.stringify({ questOpen })); return true; } catch { return false; }
}

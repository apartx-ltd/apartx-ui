import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** Рабочая вкладка. Список держит хост, `value` в нём уникален. */
export interface WorkTab {
  value: string;
  label: string;
  icon?: IconDefinition;
  /** Не задан — вкладка временная: хост может заменить её следующей. */
  pinned?: boolean;
  /** Есть несохранённая правка. */
  dirty?: boolean;
}

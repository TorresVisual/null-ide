import { StateStore, openState } from './fileStore';

/** What null-tools remembers between runs. Kept in files, not in the memento VS Code offers: see `fileStore.ts`. */
export const toolsState = (context: Parameters<typeof openState>[0]): StateStore => openState(context, 'null-tools');

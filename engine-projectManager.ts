import { createBlankDocument, store, uid } from './state-studioStore';
import type { ArtworkDocument } from './types';

const DB_NAME = 'VoidTextureStudioDB';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';
const AUTOSAVE_KEY = 'autosave_active_doc';
const SETTINGS_KEY = 'settings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGetAllProjects(db: IDBDatabase): Promise<ArtworkDocument[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      const items = (req.result as ArtworkDocument[]) || [];
      items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbPutProject(db: IDBDatabase, doc: ArtworkDocument): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(JSON.parse(JSON.stringify(doc)));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDeleteProject(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbSetMeta(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value: JSON.parse(JSON.stringify(value)) });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetMeta<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
    req.onerror = () => reject(req.error);
  });
}

class ProjectManager {
  private db: IDBDatabase | null = null;

  async init() {
    try {
      this.db = await openDatabase();
      const projects = await idbGetAllProjects(this.db);
      store.savedProjects = projects;

      const settings = await idbGetMeta<{ lang?: unknown; customPalettes?: unknown }>(this.db, SETTINGS_KEY);
      store.hydrateSettings(settings);

      const autosaved = await idbGetMeta<ArtworkDocument>(this.db, AUTOSAVE_KEY);
      if (autosaved && autosaved.id && Array.isArray(autosaved.layers)) {
        store.loadDocument(autosaved);
      }
    } catch {
      // IndexedDB is unavailable (e.g. some private modes): the app keeps
      // working in memory only for this session.
      this.db = null;
    }

    store.setSettingsHook((settings) => {
      if (!this.db) return;
      void idbSetMeta(this.db, SETTINGS_KEY, settings).catch(() => {});
    });
    store.setAutosaveHook((doc) => {
      void this.autosave(doc);
    });
    store.emit();
  }

  async autosave(doc: ArtworkDocument) {
    if (this.db) {
      try {
        await idbSetMeta(this.db, AUTOSAVE_KEY, doc);
        const existingIdx = store.savedProjects.findIndex((p) => p.id === doc.id);
        if (existingIdx >= 0) {
          await idbPutProject(this.db, doc);
          store.savedProjects[existingIdx] = JSON.parse(JSON.stringify(doc));
        }
      } catch {
        // ignore
      }
    }
  }

  async saveActiveProject(): Promise<void> {
    const doc: ArtworkDocument = JSON.parse(JSON.stringify(store.doc));
    doc.updatedAt = Date.now();
    if (this.db) {
      await idbPutProject(this.db, doc);
      store.savedProjects = await idbGetAllProjects(this.db);
    } else {
      const idx = store.savedProjects.findIndex((p) => p.id === doc.id);
      if (idx >= 0) store.savedProjects[idx] = doc;
      else store.savedProjects.unshift(doc);
    }
    await this.autosave(doc);
    store.emit();
  }

  async createNewProject(name?: string): Promise<void> {
    const doc = createBlankDocument(name || 'Untitled Relief');
    store.loadDocument(doc, 'studio');
    await this.saveActiveProject();
  }

  async renameActiveProject(newName: string): Promise<void> {
    const trimmed = newName.trim();
    if (!trimmed) return;
    store.mutateDoc((d) => {
      d.name = trimmed;
    }, false);
    await this.saveActiveProject();
  }

  async duplicateProject(id: string): Promise<void> {
    const source = store.savedProjects.find((p) => p.id === id) ?? store.doc;
    const copy: ArtworkDocument = JSON.parse(JSON.stringify(source));
    copy.id = uid('proj');
    copy.name = `${source.name} (Copy)`;
    copy.createdAt = Date.now();
    copy.updatedAt = Date.now();
    if (this.db) {
      await idbPutProject(this.db, copy);
      store.savedProjects = await idbGetAllProjects(this.db);
    } else {
      store.savedProjects.unshift(copy);
    }
    store.loadDocument(copy, 'studio');
  }

  async openProject(id: string): Promise<void> {
    const found = store.savedProjects.find((p) => p.id === id);
    if (!found) return;
    store.loadDocument(found, 'studio');
    await this.autosave(found);
  }

  async deleteProject(id: string): Promise<void> {
    if (this.db) {
      await idbDeleteProject(this.db, id);
      store.savedProjects = await idbGetAllProjects(this.db);
    } else {
      store.savedProjects = store.savedProjects.filter((p) => p.id !== id);
    }
    store.emit();
  }
}

export const projectManager = new ProjectManager();

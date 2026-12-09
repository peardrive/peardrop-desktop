/**
 * Files the user has picked/dropped but not shared yet (Send modal, state B).
 */
import { create } from 'zustand'
import type { ShareSource } from '@shared/transfer'

interface StagedState {
  files: ShareSource[]
  /** What the user typed as the share's name (2+ items only); '' = default. */
  name: string
  loading: boolean
  setName(name: string): void
  setFiles(files: ShareSource[]): void
  addFiles(files: ShareSource[]): void
  removeAt(index: number): void
  clear(): void
  setLoading(on: boolean): void
}

export const useStagedFilesStore = create<StagedState>((set, get) => ({
  files: [],
  name: '',
  loading: false,
  setName: (name) => set({ name }),
  setFiles: (files) => set({ files }),
  addFiles(files) {
    // Newest on top, so what was just dropped is the first thing in the list.
    // Same path twice adds nothing.
    const seen = new Set(get().files.map((f) => f.path))
    const fresh = files.filter((f) => !seen.has(f.path))
    if (fresh.length) set({ files: [...fresh, ...get().files] })
  },
  removeAt: (index) => set({ files: get().files.filter((_, i) => i !== index) }),
  clear: () => set({ files: [], name: '' }),
  setLoading: (loading) => set({ loading })
}))

export const stagedStore = () => useStagedFilesStore.getState()

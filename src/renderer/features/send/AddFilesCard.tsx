/**
 * AddFilesCard — the big "Add Files" hero in the Send modal: click to open
 * the native picker, or drop files/folders on it. `compact` renders the
 * slim "Add more" variant shown above a staged list.
 *
 * @example <AddFilesCard />
 */
import { pickFiles, stageFiles } from '../../controllers/share'
import { useFileDrop } from '../../hooks/useFileDrop'
import { cn } from '../../lib/cn'
import { useStagedFilesStore } from '../../stores/staged-files-store'
import { Icon } from '../../components/ui/Icon'
import { Spinner } from '../../components/ui/Spinner'

export function AddFilesCard({ compact }: { compact?: boolean }) {
  const loading = useStagedFilesStore((s) => s.loading)
  const { isOver, bind } = useFileDrop((files) => void stageFiles(files))
  return (
    <button
      type="button"
      {...bind}
      onClick={() => void pickFiles()}
      className={cn(
        'flex w-full items-center rounded-lg border-2 border-dashed text-left transition-colors',
        compact ? 'gap-3 px-4 py-3' : 'gap-4 px-4 py-5',
        isOver ? 'border-primary bg-primary/15' : 'border-primary/30 bg-primary/[0.07] hover:border-primary/60 hover:bg-primary/10'
      )}
    >
      <span className={cn('flex shrink-0 items-center justify-center rounded-lg bg-fg/10 text-fg', compact ? 'h-9 w-9' : 'h-11 w-11')}>
        {loading ? <Spinner className="h-5 w-5 text-primary" /> : <Icon name={compact ? 'plus' : 'folder-outline'} className={compact ? 'h-4 w-4' : 'h-6 w-6'} />}
      </span>
      <span className="min-w-0">
        <span className={cn('block font-bold text-fg', compact ? 'text-[12px]' : 'text-[15px]')}>{compact ? 'Add more files' : 'Add Files'}</span>
        <span className={cn('block text-muted', compact ? 'text-[11px]' : 'mt-0.5 text-[12px]')}>
          {isOver ? 'Drop to add' : 'Drag and drop here or click to browse'}
        </span>
      </span>
    </button>
  )
}

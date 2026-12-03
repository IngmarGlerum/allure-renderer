import { useRef, useState } from 'react'

export function DropZone({ onFile, loading, error }: { onFile: (f: File) => void; loading?: string; error?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  return (
    <div className="landing">
      <div
        className={`dropzone ${over ? 'over' : ''}`}
        onDragEnter={() => setOver(true)}
        onDragLeave={() => setOver(false)}
        onDrop={() => setOver(false)}
        onClick={() => !loading && input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      >
        <img src="./favicon.svg" alt="" width={64} height={64} className={loading ? 'spin' : ''} />
        <h1>Allure Report Viewer</h1>
        {loading ? (
          <p>Opening {loading}…</p>
        ) : (
          <>
            <p>
              Drop an Allure report <strong>.zip</strong> here, or click to choose a file.
            </p>
            <p className="muted small">
              For example the artifact downloaded from your CI, containing an <code>allure-report/</code> folder with{' '}
              <code>data/</code>, <code>widgets/</code> and <code>index.html</code>. Single-file HTML reports work too.
            </p>
          </>
        )}
        {error && <p className="error">{error}</p>}
        <input
          ref={input}
          type="file"
          accept=".zip,.html,application/zip"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onFile(f)
            e.target.value = ''
          }}
        />
      </div>
      <p className="muted small privacy">Everything is processed locally in your browser. Nothing is uploaded.</p>
    </div>
  )
}

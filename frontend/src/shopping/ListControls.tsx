import { useId, useRef, useState, type FormEvent } from 'react'
import { ClipboardList, Plus, X } from 'lucide-react'
import { api, type ShoppingList } from '../demo'
import './list-controls.css'

export function NewShoppingList({ onCreated, disabled = false }: {
  onCreated: (list: ShoppingList) => void
  disabled?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const id = useId()
  const [name, setName] = useState('')
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const trimmedName = name.trim()
  const missingName = !trimmedName && (touched || name.length > 0)

  function open() {
    setName('')
    setTouched(false)
    setError('')
    dialog.current?.showModal()
    nameInput.current?.focus()
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || disabled) return
    if (!trimmedName) {
      setTouched(true)
      nameInput.current?.focus()
      return
    }
    setSaving(true)
    setError('')
    try {
      const list = await api<ShoppingList>('/api/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmedName }),
      })
      dialog.current?.close()
      onCreated(list)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not create your list. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button type="button" className="secondary new-list-trigger" aria-haspopup="dialog" disabled={disabled} onClick={open}>
        <Plus size={15} aria-hidden="true" /> New list
      </button>
      <dialog ref={dialog} className="new-list-dialog" aria-labelledby={`${id}-title`}
        onCancel={event => { if (saving) event.preventDefault() }}
        onClick={event => {
          if (!saving && event.target === event.currentTarget) dialog.current?.close()
        }}>
        <form className="new-list-form" noValidate onSubmit={create} aria-busy={saving}>
          <div className="new-list-top">
            <span className="new-list-icon"><ClipboardList size={23} aria-hidden="true" /></span>
            <button type="button" className="new-list-close" aria-label="Close new list dialog" disabled={saving}
              onClick={() => dialog.current?.close()}><X size={19} aria-hidden="true" /></button>
          </div>
          <h2 className="new-list-title" id={`${id}-title`}>New shopping list</h2>
          <label className="new-list-label" htmlFor={`${id}-name`}>List name</label>
          <input ref={nameInput} id={`${id}-name`} className="new-list-name" type="text" required maxLength={120}
            placeholder="e.g. Friday lunch prep" autoComplete="off" value={name} disabled={saving}
            aria-invalid={missingName || undefined} aria-describedby={missingName ? `${id}-validation` : undefined}
            onBlur={() => setTouched(true)}
            onChange={event => { setName(event.target.value); setError('') }} />
          {missingName && <p className="new-list-error" id={`${id}-validation`}>Enter a name for your list.</p>}
          {error && <p className="new-list-error" role="alert">{error}</p>}
          <div className="new-list-actions">
            <button type="button" className="secondary" disabled={saving} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" className="primary" disabled={!trimmedName || saving || disabled}>
              {saving ? 'Creating…' : 'Create list'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}

export function ListDeliveryDate({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return <label className="field">Delivery date<input type="date" value={value}
    onChange={event => onChange(event.target.value)} /></label>
}

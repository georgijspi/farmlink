import { useState, type FormEvent } from 'react'
import { api, type ShoppingList } from '../demo'

export function NewShoppingList({ onCreated }: { onCreated: (list: ShoppingList) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function create(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const list = await api<ShoppingList>('/api/lists', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      })
      setOpen(false)
      setName('')
      onCreated(list)
    } catch (failure) {
      setError((failure as Error).message)
    } finally { setSaving(false) }
  }
  if (!open) return <button className="secondary" type="button" onClick={() => setOpen(true)}>New list</button>
  return <form onSubmit={create}><fieldset disabled={saving}>
    <label className="field">List name<input autoFocus required maxLength={120} value={name}
      onChange={event => setName(event.target.value)} /></label>
    <button className="secondary" disabled={!name.trim()}>Create list</button>
    <button className="secondary" type="button" onClick={() => { setOpen(false); setError('') }}>Cancel</button>
    {error && <p role="alert" className="feedback error">{error}</p>}
  </fieldset></form>
}

export function ListDeliveryDate({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return <label className="field">Delivery date<input type="date" value={value}
    onChange={event => onChange(event.target.value)} /></label>
}

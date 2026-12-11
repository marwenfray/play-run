import { field, optionLabel } from './styles'

/**
 * A text field that applies on Enter or when focus leaves, so typing does not
 * relist on every key. A rejected value snaps back to what is really in use.
 */
export function CommitInput(props: {
  label: string
  value: string
  className?: string
  placeholder?: string
  onCommit(text: string): Promise<void>
  current(): string
}) {
  const commit = async (input: HTMLInputElement) => {
    const text = input.value.trim()
    if (text === props.value) return
    await props.onCommit(text)
    input.value = props.current()
  }

  return (
    <label className={`flex flex-col gap-1 ${props.className ?? ''}`}>
      <span className={optionLabel}>{props.label}</span>
      <input
        // Remounts when the value changes from outside, such as picking a preset.
        key={props.value}
        className={field}
        defaultValue={props.value}
        placeholder={props.placeholder}
        spellCheck={false}
        onBlur={(e) => void commit(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void commit(e.currentTarget)
        }}
      />
    </label>
  )
}

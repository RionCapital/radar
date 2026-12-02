import React, { useLayoutEffect, useRef, useState } from 'react'

// ─── A money field that reads like money ─────────────────────────────────────
// 1000 typed in shows as 1,000. Whole dollars only — a decimal is rounded on
// the way out, because none of the figures in a submission are carried to
// cents and a stray ".5" in a servicing calculation is noise.
//
// Three things make this harder than it looks, and all three are handled here:
//
//   · THE CARET. Inserting a comma moves every character after it along, so
//     naively re-rendering drops the caret to the end and you can't edit the
//     middle of a number. The caret is restored by counting DIGITS either
//     side of it rather than characters, which is comma-position independent.
//   · THE HALF-TYPED NUMBER. While the field has focus it keeps its own draft
//     string, so "1000." survives long enough for the "5" to be typed. A
//     controlled numeric value would round-trip through Number() and throw
//     the trailing dot away mid-keystroke.
//   · REMOUNTING. This is declared at module scope and used as a component;
//     it is never redeclared inside a render body, which is what caused the
//     caret to jump out of these fields before RR27.06.91.
//
// It is deliberately NOT used for rates, percentages, years or counts —
// 6.25% and a 7.5-year term have to keep their decimals, and a thousands
// separator on a year reads as nonsense.

const AU = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 0 })

// Everything that isn't a digit, a leading minus or a single dot comes out.
export function cleanNumeric(s) {
  let v = String(s ?? '').replace(/[^\d.-]/g, '')
  const neg = v.startsWith('-')
  v = v.replace(/-/g, '')
  const parts = v.split('.')
  v = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : parts[0]
  return (neg ? '-' : '') + v
}

// Groups the whole-dollar part and leaves anything after the dot alone, so a
// number stays readable while it is still being typed.
export function formatNumeric(s) {
  const v = cleanNumeric(s)
  if (v === '' || v === '-' || v === '.') return v
  const neg = v.startsWith('-')
  const body = neg ? v.slice(1) : v
  const [whole, frac] = body.split('.')
  const grouped = whole === '' ? '' : AU.format(BigInt(whole || '0'))
  return `${neg ? '-' : ''}${grouped}${frac !== undefined ? `.${frac}` : ''}`
}

// What gets stored. Whole dollars — 1000.4 → 1000, 1000.5 → 1001.
export function commitValue(s) {
  const v = cleanNumeric(s)
  if (v === '' || v === '-' || v === '.') return ''
  const num = Number(v)
  return Number.isFinite(num) ? Math.round(num) : ''
}

// The caret is measured in characters that AREN'T the separator we insert.
// Counting digits alone loses the decimal point: after typing "1000." the
// caret would be restored before the dot, and the next digit would land in
// the wrong place — "1000.6" became "10,006.".
const sigLen = s => String(s).replace(/,/g, '').length

export default function MoneyInput({
  value, onCommit, style, align = 'right', placeholder, disabled, id, title,
  // Pulled out and discarded on purpose: this field drives its own change,
  // focus and blur handling, and a spread-in handler would silently replace
  // it and break the formatting. Callers pass onCommit.
  onChange: _ignoredOnChange, onBlur: _ignoredOnBlur, onFocus: _ignoredOnFocus, type: _ignoredType,
  ...rest
}) {
  const ref = useRef(null)
  const caretRef = useRef(null)
  const [draft, setDraft] = useState(null)   // non-null only while focused

  const shown = draft !== null
    ? draft
    : (value === '' || value === null || value === undefined ? '' : formatNumeric(String(value)))

  // Put the caret back where the person had it, measured in digits rather
  // than characters so an inserted comma doesn't shift it.
  useLayoutEffect(() => {
    const want = caretRef.current
    if (want === null || want === undefined || !ref.current) return
    caretRef.current = null
    const el = ref.current
    const text = el.value
    let i = 0
    let seen = 0
    while (i < text.length && seen < want) {
      if (text[i] !== ',') seen++
      i++
    }
    // Sit after any comma the caret has just landed on, so the next keystroke
    // reads as the person intends.
    try { el.setSelectionRange(i, i) } catch {}
  })

  function handleChange(ev) {
    const el = ev.target
    const raw = el.value
    const caret = el.selectionStart ?? raw.length
    caretRef.current = sigLen(raw.slice(0, caret))
    const next = formatNumeric(raw)
    setDraft(next)
    // The parent is given a number as it is typed, so every total on the page
    // keeps up; the rounding to whole dollars happens when the field is left.
    const v = cleanNumeric(next)
    onCommit(v === '' || v === '-' || v === '.' ? '' : Number(v))
  }

  function handleBlur() {
    const committed = commitValue(draft === null ? shown : draft)
    setDraft(null)
    onCommit(committed)
  }

  return (
    <input
      ref={ref}
      id={id}
      title={title}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      disabled={disabled}
      placeholder={placeholder}
      value={shown}
      onFocus={() => setDraft(shown)}
      onChange={handleChange}
      onBlur={handleBlur}
      style={{ textAlign: align, ...style }}
      {...rest}
    />
  )
}

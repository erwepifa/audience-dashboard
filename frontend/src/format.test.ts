import { describe, expect, it } from 'vitest'
import { createFormat } from './format'

const fr = createFormat('fr')
const en = createFormat('en')
// Les espaces fines dépendent de la langue : on les ramène à une espace simple pour comparer.
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('affichage', () => {
  it('distingue une valeur indéfinie d’un vrai zéro', () => {
    expect(fr.percent(null)).toBe('—')
    expect(fr.duration(null)).toBe('—')
    expect(fr.metric(null, 'bounce_pct')).toBe('—')
    expect(plain(fr.percent(0))).toBe('0,0 %')
    expect(fr.duration(0)).toBe('0 min 00 s')
    expect(fr.metric(0, 'visitors')).toBe('0')
  })

  it('arrondit selon la langue', () => {
    expect(plain(fr.percent(66.6667))).toBe('66,7 %')
    expect(en.percent(66.6667)).toBe('66.7%')
    expect(plain(fr.number(1258032))).toBe('1 258 032')
    expect(plain(fr.short(1_990_000))).toBe('1,99 M')
    expect(fr.duration(119.6)).toBe('2 min 00 s')
  })

  it('n’écrit le mois et l’année communs qu’une fois', () => {
    expect(plain(fr.range('2026-12-01', '2026-12-30'))).toBe('1 – 30 déc. 2026')
    expect(plain(fr.range('2026-10-02', '2026-12-30'))).toBe('2 oct. – 30 déc. 2026')
    expect(plain(fr.range('2025-12-29', '2026-01-04'))).toBe('29 déc. 2025 – 4 janv. 2026')
    expect(plain(fr.range('2026-12-24', '2026-12-24', false))).toBe('24 déc.')
  })
})

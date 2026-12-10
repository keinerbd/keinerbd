import { describe, expect, it } from 'vitest'
import { formatoDvValido, formatoRucValido, validarDV } from './ruc'

describe('ruc', () => {
  it('valida formato de RUC', () => {
    expect(formatoRucValido('155-123-4567')).toBe(true)
    expect(formatoRucValido('  ')).toBe(false)
    expect(formatoRucValido('12 34')).toBe(false)
  })
  it('valida formato de DV', () => {
    expect(formatoDvValido('12')).toBe(true)
    expect(formatoDvValido('abc')).toBe(false)
  })
  it('no verifica el DV hasta confirmar la regla oficial', () => {
    expect(validarDV('155-123-4567', '12')).toBeNull()
  })
})

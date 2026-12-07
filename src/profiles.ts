export interface InstrumentProfile {
  id: string
  label: string
  tuningId: string
  minFreq: number
  maxFreq: number
}

export const PROFILES: InstrumentProfile[] = [
  { id: 'guitar', label: 'Guitar', tuningId: 'standard', minFreq: 60, maxFreq: 2100 },
  { id: 'bass', label: 'Bass', tuningId: 'bass', minFreq: 36, maxFreq: 660 },
  { id: 'ukulele', label: 'Ukulele', tuningId: 'ukulele', minFreq: 130, maxFreq: 1400 },
]

export function profileById(id: string): InstrumentProfile {
  return PROFILES.find(p => p.id === id) ?? PROFILES[0]
}

export interface ScaleDef {
  id: string
  label: string
  steps: number[]
}

export const SCALES: ScaleDef[] = [
  { id: 'major', label: 'major', steps: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', label: 'minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'minor-pent', label: 'min pent', steps: [0, 3, 5, 7, 10] },
  { id: 'major-pent', label: 'maj pent', steps: [0, 2, 4, 7, 9] },
  { id: 'blues', label: 'blues', steps: [0, 3, 5, 6, 7, 10] },
]

export function scaleById(id: string): ScaleDef {
  return SCALES.find(s => s.id === id) ?? SCALES[0]
}

export function scalePitchClasses(root: number, scale: ScaleDef): number[] {
  return scale.steps.map(s => ((root + s) % 12 + 12) % 12)
}

export function inScale(pitchClass: number, pitchClasses: number[]): boolean {
  return pitchClasses.includes(((pitchClass % 12) + 12) % 12)
}

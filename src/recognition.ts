import type { AnalysisFrame } from './audio/pipeline'
import type { ChordMatch } from './dsp/chords'
import { freqToMidiFloat, midiToFreq } from './dsp/notes'

// Display persistence only: exercise scoring and guided tuning still receive
// the original analysis frames. Times are milliseconds, independent of chunk size.
export class RecognitionFilter {
  private pitch = 0
  private midi: number | undefined
  private pitchHistory: number[] = []
  private pitchCandidate: number | undefined
  private pitchSince = 0
  private pitchSeen = -Infinity
  private chords: ChordMatch[] = []
  private chordCandidate = ''
  private chordSince = 0
  private chordSeen = -Infinity
  private chordPeak = 0

  reset(): void {
    this.pitch = 0
    this.midi = undefined
    this.pitchHistory = []
    this.pitchCandidate = undefined
    this.pitchSeen = -Infinity
    this.chords = []
    this.chordCandidate = ''
    this.chordSeen = -Infinity
    this.chordPeak = 0
  }

  update(frame: AnalysisFrame, now: number): AnalysisFrame {
    this.updatePitch(frame, now)
    this.updateChords(frame, now)
    return { ...frame, pitch: this.pitch, pitchMidi: this.midi, chords: this.chords.map(chord => ({ ...chord })) }
  }

  private updatePitch(frame: AnalysisFrame, now: number): void {
    if (now - this.pitchSeen > 700) {
      this.pitch = 0
      this.midi = undefined
      this.pitchHistory = []
    }
    if (!Number.isFinite(frame.pitch) || frame.pitch <= 0 || frame.pitchProbability < 0.7 || frame.rms < 0.008) {
      this.pitchCandidate = undefined
      return
    }
    const midi = Math.round(freqToMidiFloat(frame.pitch))
    // Hysteresis around semitone boundaries prevents E/F or B/C flickering.
    if (this.midi !== undefined && Math.abs(1200 * Math.log2(frame.pitch / midiToFreq(this.midi))) <= 65) {
      this.pitchCandidate = undefined
      this.pitchSeen = now
      this.pitchHistory.push(frame.pitch)
      if (this.pitchHistory.length > 3) this.pitchHistory.shift()
      const sorted = [...this.pitchHistory].sort((a, b) => a - b)
      const median = sorted[Math.floor(sorted.length / 2)]
      this.pitch = Math.exp(0.65 * Math.log(this.pitch) + 0.35 * Math.log(median))
      return
    }
    if (this.pitchCandidate !== midi) {
      this.pitchCandidate = midi
      this.pitchSince = now
    }
    // Two normal hops to acquire; three to replace an already held note.
    if (now - this.pitchSince >= (this.midi === undefined ? 120 : 250)) {
      this.midi = midi
      this.pitch = frame.pitch
      this.pitchHistory = [frame.pitch]
      this.pitchSeen = now
      this.pitchCandidate = undefined
    }
  }

  private updateChords(frame: AnalysisFrame, now: number): void {
    if (now - this.chordSeen > 1200) {
      this.chords = []
      this.chordPeak = 0
    }
    const best = frame.chords[0]
    const held = this.chords[0]
    if (frame.rms < 0.008 || !best || best.score < 0.82) {
      this.chordCandidate = ''
      return
    }
    const support = held && frame.chords.find(chord => chord.name === held.name)
    if (held && support && (best.name === held.name || best.score - support.score < 0.08)) {
      this.chordSeen = now
      this.chordPeak = Math.max(this.chordPeak, frame.rms)
      this.chords[0] = { ...held, score: held.score * 0.8 + support.score * 0.2 }
      this.chordCandidate = ''
      return
    }
    // Do not turn fading string harmonics into a new chord. A fresh, quieter
    // strum can be acquired after the old result's short release hold expires.
    if ((held && frame.rms < this.chordPeak * 0.4) || best.score - (frame.chords[1]?.score ?? 0) < 0.04) {
      this.chordCandidate = ''
      return
    }
    if (this.chordCandidate !== best.name) {
      this.chordCandidate = best.name
      this.chordSince = now
    }
    if (now - this.chordSince >= (held ? 500 : 250)) {
      this.chords = frame.chords.map(chord => ({ ...chord }))
      this.chordSeen = now
      this.chordPeak = frame.rms
      this.chordCandidate = ''
    }
  }
}

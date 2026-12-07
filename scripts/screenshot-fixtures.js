// Appended to main.ts only by the dedicated screenshot Vite server. This code
// runs inside the real app module, with the real SDK, DSP and screen renderers.
void (async () => {
  await bridge.audioControl(false)
  const captureAnalysis = frequencies => {
    let analysis = null
    let time = 0
    const filter = new RecognitionFilter()
    const analyzer = new AudioPipeline(frame => { analysis = filter.update(frame, time += 128) })
    const samples = new Int16Array(16000)
    for (let i = 0; i < samples.length; i++) {
      let sample = 0
      for (const frequency of frequencies) {
        for (let harmonic = 1; harmonic <= 3; harmonic++) {
          sample += Math.sin(2 * Math.PI * frequency * harmonic * i / 16000) * [1, 0.4, 0.15][harmonic - 1]
        }
      }
      samples[i] = Math.round(sample * 7500 / frequencies.length)
    }
    const pcm = new Uint8Array(samples.buffer)
    for (let offset = 0; offset < pcm.length; offset += 960) {
      analyzer.pushPcm(pcm.subarray(offset, offset + 960))
    }
    if (!analysis) throw new Error('Screenshot demo audio produced no analysis')
    return analysis
  }

  const captureExercise = () => {
    exercise.configure({ durationSec: 60, chords: ['Am'], showDiagram: true })
    exercise.start(Date.now() - 12000)
    const chord = captureAnalysis([220, 261.6256, 329.6276])
    if (chord.chords[0]?.name !== 'Am') throw new Error('Demo audio did not produce the intended Am chord')
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < 2; i++) exercise.onFrame(chord)
      for (let i = 0; i < 3; i++) exercise.onFrame({ chroma: new Float64Array(12) })
    }
    exercise.setBest(9)
    if (exercise.snapshot(Date.now()).score !== 4) throw new Error('Demo exercise did not score four recognised chords')
    lastFrame = chord
  }

  let lastCommand = 0
  let busy = false
  window.setInterval(async () => {
    if (busy) return
    busy = true
    let command
    try {
      command = await fetch('/__screenshots/command').then(response => response.json())
      if (!command || command.id <= lastCommand) return
      lastCommand = command.id
      metronome.stop()
      exercise.stop()
      state.tuningId = 'standard'
      state.guided = false
      state.stringIndex = 0
      lastFrame = null

      switch (command.name) {
        case 'tuner-ok':
        case 'tuner-flat': {
          state.setMode('tuner')
          const cents = command.name === 'tuner-flat' ? -18 : 0
          lastFrame = captureAnalysis([82.406889 * 2 ** (cents / 1200)])
          break
        }
        case 'chords':
          state.setMode('chords')
          lastFrame = captureAnalysis([220, 261.6256, 329.6276])
          break
        case 'library':
        case 'library-f':
          state.setMode('library')
          state.libraryIndex = command.name === 'library-f' ? 8 : 4
          break
        case 'exercise':
        case 'exercise-done':
          state.setMode('exercise')
          captureExercise()
          if (command.name === 'exercise-done') exercise.stop()
          break
        case 'scales':
        case 'scales-major':
        case 'scales-bass':
          state.setMode('scales')
          state.scaleRoot = command.name === 'scales-major' ? 0 : 9
          state.scaleId = command.name === 'scales-major' ? 'major' : 'minor-pent'
          if (command.name === 'scales-bass') state.tuningId = 'bass'
          lastFrame = captureAnalysis([220])
          break
        case 'metronome':
          state.setMode('metronome')
          metronome.configure({ bpm: 92, signature: '4/4', click: false })
          metronome.start(Date.now())
          metronome.tick(Date.now())
          break
        default:
          throw new Error(`Unknown screenshot: ${command.name}`)
      }

      await sendTextNow(currentScreen())
      if (!lastRender) throw new Error('The glasses display rejected the screenshot frame')
      await fetch('/__screenshots/ready', {
        method: 'POST', body: JSON.stringify({ id: command.id, content: currentScreen() }),
      })
    } catch (error) {
      if (command) await fetch('/__screenshots/ready', {
        method: 'POST', body: JSON.stringify({ id: command.id, error: String(error) }),
      })
      console.error('Screenshot fixture failed:', error)
    } finally {
      busy = false
    }
  }, 100)
})()

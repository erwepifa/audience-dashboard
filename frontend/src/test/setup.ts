import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom ne dessine pas : ECharts est remplacé par une instance muette, qui garde la dernière option reçue.
vi.mock('../charts/echarts', () => ({
  echarts: {
    init: vi.fn(() => ({
      setOption: vi.fn(),
      resize: vi.fn(),
      dispose: vi.fn(),
      on: vi.fn(),
      dispatchAction: vi.fn(),
    })),
    graphic: { LinearGradient: vi.fn() },
  },
}))

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)
window.matchMedia = ((query: string) => ({ matches: false, media: query })) as typeof window.matchMedia

// Fenêtres natives : jsdom n'en connaît que l'attribut `open`.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

afterEach(cleanup)

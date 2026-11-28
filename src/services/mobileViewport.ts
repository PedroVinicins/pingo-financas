import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface KeyboardViewportMetrics {
  height: number
  offsetTop: number
  keyboardHeight: number
}

export function calculateKeyboardViewport(
  layoutHeight: number,
  viewport?: Pick<VisualViewport, 'height' | 'offsetTop'> | null,
): KeyboardViewportMetrics {
  if (!viewport) return { height: layoutHeight, offsetTop: 0, keyboardHeight: 0 }
  const height = Math.max(1, Math.round(viewport.height))
  const offsetTop = Math.max(0, Math.round(viewport.offsetTop))
  return {
    height,
    offsetTop,
    keyboardHeight: Math.max(0, Math.round(layoutHeight - viewport.height - viewport.offsetTop)),
  }
}

function revealFocusedControl(target: EventTarget | null) {
  if (!(target instanceof HTMLElement) || !target.matches('input, textarea, select, [contenteditable="true"]')) return
  const panel = target.closest<HTMLElement>('.pingo-modal-panel')
  if (!panel) return

  const scroller = target.closest<HTMLElement>('.pingo-modal-body') ?? panel
  const controlBounds = target.getBoundingClientRect()
  const scrollerBounds = scroller.getBoundingClientRect()
  const inset = 16
  const topOverflow = scrollerBounds.top + inset - controlBounds.top
  const bottomOverflow = controlBounds.bottom - (scrollerBounds.bottom - inset)
  const delta = topOverflow > 0 ? -topOverflow : bottomOverflow > 0 ? bottomOverflow : 0
  if (delta === 0) return

  scroller.scrollBy({
    top: delta,
    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
}

/**
 * Mantém uma única referência de viewport para todos os bottom sheets. O
 * Android WebView nem sempre atualiza `dvh` enquanto o teclado está aberto;
 * `visualViewport` é a medida que acompanha a área realmente visível.
 */
export function installMobileModalViewportSync() {
  const root = document.documentElement
  const update = () => {
    const metrics = calculateKeyboardViewport(window.innerHeight, window.visualViewport)
    root.style.setProperty('--pingo-modal-viewport-top', `${metrics.offsetTop}px`)
    root.style.setProperty('--pingo-modal-viewport-height', `${metrics.height}px`)
  }
  const keepFocusedFieldVisible = (event: FocusEvent) => {
    if (!window.matchMedia('(max-width: 639px)').matches) return
    window.setTimeout(() => revealFocusedControl(event.target), 180)
  }

  update()
  window.addEventListener('resize', update)
  window.visualViewport?.addEventListener('resize', update)
  window.visualViewport?.addEventListener('scroll', update)
  document.addEventListener('focusin', keepFocusedFieldVisible)
  return () => {
    window.removeEventListener('resize', update)
    window.visualViewport?.removeEventListener('resize', update)
    window.visualViewport?.removeEventListener('scroll', update)
    document.removeEventListener('focusin', keepFocusedFieldVisible)
  }
}

export function useKeyboardAwareModal() {
  const overlayStyle = ref<Record<string, string>>({})
  const contentStyle = ref<Record<string, string>>({})

  function updateViewport() {
    const metrics = calculateKeyboardViewport(window.innerHeight, window.visualViewport)
    overlayStyle.value = {
      top: `${metrics.offsetTop}px`,
      bottom: 'auto',
      height: `${metrics.height}px`,
    }
    contentStyle.value = { maxHeight: `${Math.max(0, metrics.height - 12)}px` }
  }

  function keepFocusedFieldVisible(event: FocusEvent) {
    window.setTimeout(() => revealFocusedControl(event.target), 180)
  }

  onMounted(() => {
    updateViewport()
    window.addEventListener('resize', updateViewport)
    window.visualViewport?.addEventListener('resize', updateViewport)
    window.visualViewport?.addEventListener('scroll', updateViewport)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('resize', updateViewport)
    window.visualViewport?.removeEventListener('resize', updateViewport)
    window.visualViewport?.removeEventListener('scroll', updateViewport)
  })

  return { overlayStyle, contentStyle, keepFocusedFieldVisible }
}

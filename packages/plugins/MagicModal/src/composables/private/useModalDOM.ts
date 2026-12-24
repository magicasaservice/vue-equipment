import { shallowRef } from 'vue'
import { unrefElement, useScrollLock } from '@vueuse/core'
import { useFocusTrap } from '@vueuse/integrations/useFocusTrap'
import { defu } from 'defu'
import { useScrollLockPadding } from '@maas/vue-equipment/composables/useScrollLockPadding'

import type { MaybeElementRef } from '@vueuse/core'

import type { MagicModalOptions } from '../../types/index'

export type useModalDOMArgs = Pick<
  MagicModalOptions,
  'scrollLock' | 'focusTrap'
> & {
  focusTarget: MaybeElementRef
}

const defaultOptions = {
  focusTrap: false,
  focusTarget: undefined,
}

const scrollLock =
  typeof window !== 'undefined'
    ? useScrollLock(document?.documentElement)
    : shallowRef(false)

const { add, remove } = useScrollLockPadding({
  exclude: /magic-modal(-backdrop)?/,
})

export function useModalDOM(args?: useModalDOMArgs) {
  // Private state
  const mappedOptions = defu(args, defaultOptions)

  const focusTrap = mappedOptions.focusTarget
    ? useFocusTrap(mappedOptions.focusTarget, {
        // Escape may be disabled as a close key, the trap has to outlast it
        escapeDeactivates: false,
        // focus-trap throws without a fallback if nothing inside is focusable
        fallbackFocus: getFallbackFocus,
        ...(typeof mappedOptions.focusTrap === 'object'
          ? mappedOptions.focusTrap
          : {}),
      })
    : undefined

  // Private functions
  function getFallbackFocus() {
    const element = unrefElement(mappedOptions.focusTarget)
    return element instanceof HTMLElement ? element : document.body
  }

  // Public functions
  function trapFocus() {
    // The modal can unmount right after entering, before the trap activates
    if (focusTrap && unrefElement(mappedOptions.focusTarget)) {
      focusTrap.activate()
    }
  }

  function releaseFocus() {
    if (focusTrap) {
      focusTrap.deactivate()
    }
  }

  function lockScroll(padding?: boolean) {
    if (padding) {
      add()
    }
    scrollLock.value = true
  }

  function unlockScroll(padding?: boolean) {
    scrollLock.value = false
    if (padding) {
      remove()
    }
  }

  return {
    trapFocus,
    releaseFocus,
    lockScroll,
    unlockScroll,
  }
}

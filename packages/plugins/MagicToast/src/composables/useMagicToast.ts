import { computed, nextTick, toValue } from 'vue'
import { useMagicError } from '@maas/vue-equipment/plugins/MagicError'
import { useToastTimeout } from './private/useToastTimeout'
import { useToastState } from './private/useToastState'
import { useToastView } from './private/useToastView'
import { loadAsyncComponent } from '../utils/loadAsyncComponent'

import type { MaybeRef } from 'vue'

import type { MagicToastAddOptions, ToastView } from '../types'

export interface AddArgs {
  component: ToastView['component']
  props?: ToastView['props']
  slots?: ToastView['slots']
  options?: MagicToastAddOptions
  id?: string
}

interface StartTimeoutArgs {
  view: ToastView
  duration?: number
}

export function useMagicToast(id: MaybeRef<string>) {
  // Private state
  const { logWarning } = useMagicError({
    prefix: 'MagicToast',
    source: 'useMagicToast',
  })

  const { initializeState } = useToastState(toValue(id))
  const state = initializeState()

  const { initializeView, deleteView, getView } = useToastView(id)

  // Public state
  const toasts = computed(() => state.views.visible)
  const count = computed(() => toasts.value?.length)
  const hidden = computed(() => state.views.hidden?.length)

  // Private functions
  function mapTransition(transition: unknown) {
    const mappedTransition = transition ?? ''

    // A bare handler such as @click="clear" passes the event as the name
    if (typeof mappedTransition !== 'string') {
      logWarning(
        `The transition name passed to clear(), hide() or show() (${String(transition)}) needs to be a string and is ignored`
      )

      return ''
    }

    return mappedTransition
  }

  function startTimeout(args: StartTimeoutArgs) {
    const { view, duration } = args
    const mappedDuration = duration ?? state.options.duration

    // Remove after timeout
    if (mappedDuration > 0) {
      view.timeout = useToastTimeout(() => deleteView(view.id), {
        delay: mappedDuration,
        // The view might have been hidden or removed while it was loading
        immediate: !!getView(view.id),
      })
    }
  }

  // Public functions
  function add(args: AddArgs) {
    // Adding a toast while the stack is hidden reveals everything again,
    // rather than silently queuing the new toast out of view.
    if (state.views.hidden.length > 0) {
      state.views.visible = state.views.hidden
      state.views.hidden = []
      state.views.visible.forEach((view) => {
        view.timeout?.play()
      })
    }

    const { id, component, props, slots, options } = args
    const request = loadAsyncComponent(component)
    const view = initializeView({
      id,
      component,
      props,
      slots,
      options,
      loading: !!request,
    })

    if (request) {
      void request.then(() => {
        view.loading = false
        startTimeout({ view, duration: options?.duration })
      })
    } else {
      startTimeout({ view, duration: options?.duration })
    }

    return view.id
  }

  function remove(id: string) {
    deleteView(id)
  }

  async function clear(transition?: string) {
    const mappedTransition = mapTransition(transition)

    // Nothing to clear
    if (state.views.visible.length === 0 && state.views.hidden.length === 0) {
      return
    }

    state.override.leave = mappedTransition

    // Clear, including any toasts currently hidden via hide()
    state.views.visible = []
    state.views.hidden = []
    await nextTick()

    state.override.leave = undefined
  }

  async function hide(transition?: string) {
    const mappedTransition = mapTransition(transition)

    // Nothing to hide, or already hidden
    if (state.views.visible.length === 0) {
      return
    }

    state.override.leave = mappedTransition

    // Pause timeouts while hidden
    state.views.visible.forEach((view) => {
      view.timeout?.pause()
    })

    // Stash views so they can be restored via show()
    state.views.hidden = state.views.visible
    state.views.visible = []
    await nextTick()

    state.override.leave = undefined
  }

  async function show(transition?: string) {
    const mappedTransition = mapTransition(transition)

    // Nothing hidden to restore
    if (state.views.hidden.length === 0) {
      return
    }

    state.override.enter = mappedTransition

    // Restore stashed views
    state.views.visible = state.views.hidden
    state.views.hidden = []
    await nextTick()

    // Resume timeouts
    state.views.visible.forEach((view) => {
      view.timeout?.play()
    })

    state.override.enter = undefined
  }

  function expand() {
    state.expanded = true
  }

  function collapse() {
    state.expanded = false
  }

  return {
    toasts,
    count,
    hidden,
    add,
    remove,
    clear,
    hide,
    show,
    expand,
    collapse,
  }
}

export type UseMagicToastReturn = ReturnType<typeof useMagicToast>

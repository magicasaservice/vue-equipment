import { describe, it, expect, vi } from 'vitest'
import { page } from 'vitest/browser'
import { defineComponent, nextTick, onBeforeUnmount, ref } from 'vue'
import MagicToastProvider from '../src/components/MagicToastProvider.vue'
import { useMagicToast } from '../src/composables/useMagicToast'
import { useMagicEmitter } from '../../MagicEmitter'
import { mountWithApp } from '../../tests/utils'
import { ToastId, TestId } from './enums'

const SimpleToast = defineComponent({
  template: '<div class="toast-content" style="height: 50px;">Toast</div>',
})

const options = { transition: 'custom-toast' }

// Vue puts the transition classes on a view before it calls the enter and
// leave hooks, so the name in use is read off the view as each event fires.
function useTransitionProbe(toastId: ToastId) {
  const emitter = useMagicEmitter()
  const enterClasses = ref('')
  const leaveClasses = ref('')

  function readClasses(position: 'first' | 'last') {
    const views = document.querySelectorAll(
      `.magic-toast-provider[data-id="${toastId}"] .magic-toast-view`
    )
    const view = position === 'first' ? views[0] : views[views.length - 1]

    return view?.className ?? ''
  }

  function onEnter(payload: unknown) {
    if (payload === toastId) {
      enterClasses.value = readClasses('last')
    }
  }

  function onLeave(payload: unknown) {
    if (payload === toastId) {
      leaveClasses.value = readClasses('first')
    }
  }

  emitter.on('enter', onEnter)
  emitter.on('leave', onLeave)

  onBeforeUnmount(() => {
    emitter.off('enter', onEnter)
    emitter.off('leave', onLeave)
  })

  return { enterClasses, leaveClasses }
}

function createTransitionWrapper(toastId: ToastId) {
  return defineComponent({
    components: { MagicToastProvider },
    setup() {
      const api = useMagicToast(toastId)
      const probe = useTransitionProbe(toastId)

      function addToast() {
        api.add({ component: SimpleToast })
      }

      function swap() {
        api.hide()
        api.show()
      }

      function hideNamed() {
        api.hide('other-toast')
      }

      function replace() {
        api.clear('other-toast')
        addToast()
      }

      return { ...api, ...probe, options, addToast, swap, hideNamed, replace }
    },
    template: `
      <div>
        <button data-test-id="${TestId.AddBtn}" @click="addToast">Add</button>
        <button data-test-id="${TestId.SwapBtn}" @click="swap">Swap</button>
        <button data-test-id="${TestId.HideBtn}" @click="hideNamed">Hide</button>
        <button data-test-id="${TestId.ShowBtn}" @click="show()">Show</button>
        <button data-test-id="${TestId.ReplaceBtn}" @click="replace">Replace</button>
        <span data-test-id="${TestId.Count}">{{ count }}</span>
        <span data-test-id="${TestId.EnterClasses}">{{ enterClasses }}</span>
        <span data-test-id="${TestId.LeaveClasses}">{{ leaveClasses }}</span>
        <MagicToastProvider id="${toastId}" :options="options" />
      </div>
    `,
  })
}

function createEarlyClearWrapper(toastId: ToastId) {
  return defineComponent({
    components: { MagicToastProvider },
    setup() {
      const api = useMagicToast(toastId)
      const probe = useTransitionProbe(toastId)

      function addToast() {
        api.add({ component: SimpleToast })
      }

      // Runs during setup, before the provider below has set its options
      addToast()
      api.clear()

      return { ...api, ...probe, options, addToast }
    },
    template: `
      <div>
        <button data-test-id="${TestId.AddBtn}" @click="addToast">Add</button>
        <span data-test-id="${TestId.EnterClasses}">{{ enterClasses }}</span>
        <MagicToastProvider id="${toastId}" :options="options" />
      </div>
    `,
  })
}

function createEarlyHideWrapper(toastId: ToastId) {
  return defineComponent({
    components: { MagicToastProvider },
    setup() {
      const api = useMagicToast(toastId)
      const probe = useTransitionProbe(toastId)

      function addToast() {
        api.add({ component: SimpleToast })
      }

      // Runs during setup, before the provider below has set its options
      addToast()
      api.hide()

      return { ...api, ...probe, options, addToast }
    },
    template: `
      <div>
        <button data-test-id="${TestId.AddBtn}" @click="addToast">Add</button>
        <span data-test-id="${TestId.Count}">{{ count }}</span>
        <span data-test-id="${TestId.EnterClasses}">{{ enterClasses }}</span>
        <MagicToastProvider id="${toastId}" :options="options" />
      </div>
    `,
  })
}

function createBareHandlerWrapper(toastId: ToastId) {
  return defineComponent({
    components: { MagicToastProvider },
    setup() {
      const api = useMagicToast(toastId)
      const probe = useTransitionProbe(toastId)

      function addToast() {
        api.add({ component: SimpleToast })
      }

      return { ...api, ...probe, options, addToast }
    },
    // Bound without parentheses, so each call receives the click event
    template: `
      <div>
        <button data-test-id="${TestId.AddBtn}" @click="addToast">Add</button>
        <button data-test-id="${TestId.ClearBtn}" @click="clear">Clear</button>
        <button data-test-id="${TestId.HideBtn}" @click="hide">Hide</button>
        <button data-test-id="${TestId.ShowBtn}" @click="show">Show</button>
        <span data-test-id="${TestId.Count}">{{ count }}</span>
        <span data-test-id="${TestId.EnterClasses}">{{ enterClasses }}</span>
        <span data-test-id="${TestId.LeaveClasses}">{{ leaveClasses }}</span>
        <MagicToastProvider id="${toastId}" :options="options" />
      </div>
    `,
  })
}

function click(container: HTMLElement, id: TestId) {
  const button = container.querySelector<HTMLElement>(`[data-test-id="${id}"]`)
  button?.click()
}

function transitionWarnings(calls: Array<Array<unknown>>) {
  return calls.filter((call) =>
    call.some(
      (arg) => typeof arg === 'string' && arg.includes('transition name')
    )
  )
}

describe('MagicToast - Transition', () => {
  describe('calls before the provider', () => {
    it('clear() before the provider is set up keeps the configured name', async () => {
      const { container, unmount } = mountWithApp(
        createEarlyClearWrapper(ToastId.TransitionEarlyClear)
      )

      try {
        await nextTick()

        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')
      } finally {
        unmount()
      }
    })

    it('hide() before the provider is set up keeps the configured name', async () => {
      const { container, unmount } = mountWithApp(
        createEarlyHideWrapper(ToastId.TransitionEarlyHide)
      )

      try {
        await nextTick()

        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('0')

        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('2')
        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')
      } finally {
        unmount()
      }
    })
  })

  describe('overlapping calls', () => {
    it('hide() and show() in one tick keep the configured name', async () => {
      const { container, unmount } = mountWithApp(
        createTransitionWrapper(ToastId.TransitionSameTick)
      )

      try {
        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')

        click(container, TestId.SwapBtn)
        await nextTick()
        await nextTick()

        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('2')
        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')
      } finally {
        unmount()
      }
    })

    it('add() in the same tick as clear(transition) enters with the configured name', async () => {
      const { container, unmount } = mountWithApp(
        createTransitionWrapper(ToastId.TransitionSameTickAdd)
      )

      try {
        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')

        click(container, TestId.ReplaceBtn)

        await expect
          .element(page.getByTestId(TestId.LeaveClasses))
          .toHaveTextContent('other-toast-leave-active')
        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')
      } finally {
        unmount()
      }
    })
  })

  describe('calls during a leave', () => {
    it('show() while hide() is still leaving keeps the toasts', async () => {
      const { container, unmount } = mountWithApp(
        createTransitionWrapper(ToastId.TransitionLeaveShow)
      )

      try {
        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')

        click(container, TestId.HideBtn)
        await nextTick()
        click(container, TestId.ShowBtn)

        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('1')
        await expect
          .poll(
            () =>
              document.querySelectorAll(
                `.magic-toast-provider[data-id="${ToastId.TransitionLeaveShow}"] .magic-toast-view`
              ).length
          )
          .toBe(1)
      } finally {
        unmount()
      }
    })
  })

  describe('named calls', () => {
    it('hide(transition) plays the given name, then hands back the configured one', async () => {
      const { container, unmount } = mountWithApp(
        createTransitionWrapper(ToastId.TransitionNamed)
      )

      try {
        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')

        click(container, TestId.HideBtn)

        await expect
          .element(page.getByTestId(TestId.LeaveClasses))
          .toHaveTextContent('other-toast-leave-active')

        // Let the leave finish before the stack comes back
        await expect
          .poll(() =>
            document.querySelector(
              `.magic-toast-provider[data-id="${ToastId.TransitionNamed}"] .magic-toast-view`
            )
          )
          .toBeNull()

        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('2')
        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')
      } finally {
        unmount()
      }
    })
  })

  describe('names that are not strings', () => {
    it('clear bound without parentheses warns and leaves without a name', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { container, unmount } = mountWithApp(
        createBareHandlerWrapper(ToastId.TransitionBareClear)
      )

      try {
        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')

        click(container, TestId.ClearBtn)

        expect(transitionWarnings(warnSpy.mock.calls).length).toBe(1)
        await expect
          .element(page.getByTestId(TestId.LeaveClasses))
          .toHaveTextContent(/ -leave-active/)
        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('0')
      } finally {
        warnSpy.mockRestore()
        unmount()
      }
    })

    it('hide and show bound without parentheses warn and move the stack without a name', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { container, unmount } = mountWithApp(
        createBareHandlerWrapper(ToastId.TransitionBareHideShow)
      )

      try {
        click(container, TestId.AddBtn)

        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent('custom-toast-enter-active')

        click(container, TestId.HideBtn)

        expect(transitionWarnings(warnSpy.mock.calls).length).toBe(1)
        await expect
          .element(page.getByTestId(TestId.LeaveClasses))
          .toHaveTextContent(/ -leave-active/)

        // Let the leave finish before the stack comes back
        await expect
          .poll(() =>
            document.querySelector(
              `.magic-toast-provider[data-id="${ToastId.TransitionBareHideShow}"] .magic-toast-view`
            )
          )
          .toBeNull()

        click(container, TestId.ShowBtn)

        expect(transitionWarnings(warnSpy.mock.calls).length).toBe(2)
        await expect
          .element(page.getByTestId(TestId.EnterClasses))
          .toHaveTextContent(/ -enter-active/)
        await expect
          .element(page.getByTestId(TestId.Count))
          .toHaveTextContent('1')
      } finally {
        warnSpy.mockRestore()
        unmount()
      }
    })
  })
})

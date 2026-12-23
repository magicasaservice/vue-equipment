import { afterEach, describe, it, expect } from 'vitest'
import { page } from 'vitest/browser'
import {
  defineAsyncComponent,
  defineComponent,
  onBeforeUnmount,
  ref,
} from 'vue'
import MagicToastProvider from '../src/components/MagicToastProvider.vue'
import { useMagicToast } from '../src/composables/useMagicToast'
import { useMagicEmitter } from '../../MagicEmitter'
import { mountWithApp } from '../../tests/utils'
import { ToastId, TestId } from './enums'

import type { Component } from 'vue'

import type { MagicToastOptions } from '../src/types'

const LoadedToast = defineComponent({
  template: '<div style="height: 50px;">Loaded</div>',
})

const SyncToast = defineComponent({
  template: '<div style="height: 50px;">Sync</div>',
})

const ErrorToast = defineComponent({
  template: '<div style="height: 50px;">Failed</div>',
})

function createWrapper(toastId: ToastId, options: MagicToastOptions = {}) {
  return defineComponent({
    components: { MagicToastProvider },
    setup() {
      const api = useMagicToast(toastId)
      const emitter = useMagicEmitter()
      const enteredWith = ref('')

      let load: (component: Component) => void = () => {}
      let fail: (error: Error) => void = () => {}

      const AsyncToast = defineAsyncComponent({
        loader: () =>
          new Promise<Component>((resolve, reject) => {
            load = resolve
            fail = reject
          }),
        errorComponent: ErrorToast,
      })

      function onEnter(payload: unknown) {
        if (payload === toastId) {
          enteredWith.value = getViews(toastId)
            .map((view) => view.textContent)
            .join(',')
        }
      }

      emitter.on('enter', onEnter)
      onBeforeUnmount(() => emitter.off('enter', onEnter))

      return {
        options,
        enteredWith,
        count: api.count,
        addAsync: () => api.add({ component: AsyncToast, id: 'async' }),
        addAnother: () => api.add({ component: AsyncToast }),
        addSync: () => api.add({ component: SyncToast }),
        load: () => load(LoadedToast),
        fail: () => fail(new Error('Not found')),
        remove: () => api.remove('async'),
        clear: () => api.clear(),
        hide: () => api.hide(),
        show: () => api.show(),
      }
    },
    template: `
      <div>
        <button data-test-id="${TestId.AddBtn}" @click="addAsync">Add</button>
        <button data-test-id="${TestId.Add2}" @click="addAnother">Add another</button>
        <button data-test-id="${TestId.AddSyncBtn}" @click="addSync">Add sync</button>
        <button data-test-id="${TestId.LoadBtn}" @click="load">Load</button>
        <button data-test-id="${TestId.FailBtn}" @click="fail">Fail</button>
        <button data-test-id="${TestId.RemoveBtn}" @click="remove">Remove</button>
        <button data-test-id="${TestId.ClearBtn}" @click="clear">Clear</button>
        <button data-test-id="${TestId.HideBtn}" @click="hide">Hide</button>
        <button data-test-id="${TestId.ShowBtn}" @click="show">Show</button>
        <span data-test-id="${TestId.Count}">{{ count }}</span>
        <span data-test-id="${TestId.EnteredWith}">{{ enteredWith }}</span>
        <MagicToastProvider id="${toastId}" :options="options" />
      </div>
    `,
  })
}

let unmount: (() => void) | undefined

function mount(toastId: ToastId, options?: MagicToastOptions) {
  unmount = mountWithApp(createWrapper(toastId, options)).unmount
}

afterEach(() => unmount?.())

function getViews(toastId: ToastId) {
  return [
    ...document.querySelectorAll<HTMLElement>(
      `.magic-toast-provider[data-id="${toastId}"] .magic-toast-view`
    ),
  ]
}

async function click(testId: TestId) {
  await page.getByTestId(testId).click()
}

function wait(duration: number) {
  return new Promise((resolve) => setTimeout(resolve, duration))
}

describe('MagicToast - Async components', () => {
  describe('entering', () => {
    it('toast enters together with its content once the component is loaded', async () => {
      mount(ToastId.AsyncEnter)

      await click(TestId.AddBtn)
      await wait(50)

      await expect
        .element(page.getByTestId(TestId.Count))
        .toHaveTextContent('1')
      expect(getViews(ToastId.AsyncEnter).length).toBe(0)

      await click(TestId.LoadBtn)

      await expect
        .element(page.getByTestId(TestId.EnteredWith))
        .toHaveTextContent('Loaded')
    })

    it('toast enters at once when the component is already loaded', async () => {
      mount(ToastId.AsyncLoaded)

      await click(TestId.AddBtn)
      await click(TestId.LoadBtn)
      await click(TestId.Add2)

      await expect
        .element(page.getByTestId(TestId.EnteredWith))
        .toHaveTextContent('Loaded,Loaded')
    })

    it('toast shows the error component when the component fails to load', async () => {
      mount(ToastId.AsyncError)

      await click(TestId.AddBtn)
      await click(TestId.FailBtn)
      await wait(50)

      expect(getViews(ToastId.AsyncError)[0]?.textContent).toBe('Failed')
    })
  })

  describe('duration', () => {
    it('duration starts when the toast enters', async () => {
      mount(ToastId.AsyncDuration, { duration: 400 })

      await click(TestId.AddBtn)
      await wait(500)
      await click(TestId.LoadBtn)
      await wait(100)

      expect(getViews(ToastId.AsyncDuration).length).toBe(1)

      await wait(700)

      expect(getViews(ToastId.AsyncDuration).length).toBe(0)
    })

    it('duration starts with show() when the toast was hidden while loading', async () => {
      mount(ToastId.AsyncHide, { duration: 400 })

      await click(TestId.AddBtn)
      await click(TestId.HideBtn)
      await click(TestId.LoadBtn)
      await wait(500)

      expect(getViews(ToastId.AsyncHide).length).toBe(0)

      await click(TestId.ShowBtn)
      await wait(100)

      expect(getViews(ToastId.AsyncHide).length).toBe(1)

      await wait(700)

      expect(getViews(ToastId.AsyncHide).length).toBe(0)
    })
  })

  describe('removing', () => {
    it('toast removed while loading never enters', async () => {
      mount(ToastId.AsyncRemove)

      await click(TestId.AddBtn)
      await click(TestId.RemoveBtn)
      await click(TestId.LoadBtn)
      await wait(50)

      await expect
        .element(page.getByTestId(TestId.EnteredWith))
        .toHaveTextContent('')
      expect(getViews(ToastId.AsyncRemove).length).toBe(0)
    })

    it('clear() also discards a toast that is loading', async () => {
      mount(ToastId.AsyncClear)

      await click(TestId.AddBtn)
      await click(TestId.ClearBtn)
      await click(TestId.LoadBtn)
      await wait(50)

      await expect
        .element(page.getByTestId(TestId.Count))
        .toHaveTextContent('0')
      expect(getViews(ToastId.AsyncClear).length).toBe(0)
    })
  })

  describe('stack', () => {
    it('toast that is loading does not push the others back', async () => {
      mount(ToastId.AsyncStack)

      await click(TestId.AddSyncBtn)
      await click(TestId.AddBtn)
      await wait(50)

      const [front] = getViews(ToastId.AsyncStack)
      expect(front?.style.getPropertyValue('--mt-index')).toBe('0')

      await click(TestId.LoadBtn)
      await wait(50)

      expect(front?.style.getPropertyValue('--mt-index')).toBe('1')
      expect(front?.style.getPropertyValue('--mt-offset')).toBe('62px')
    })

    it('newer toast takes the place of one that is still loading', async () => {
      mount(ToastId.AsyncMax, { layout: { max: 1 } })

      await click(TestId.AddBtn)
      await click(TestId.AddSyncBtn)
      await click(TestId.LoadBtn)
      await wait(300)

      const views = getViews(ToastId.AsyncMax)
      expect(views.map((view) => view.textContent).join(',')).toBe('Sync')
    })
  })
})

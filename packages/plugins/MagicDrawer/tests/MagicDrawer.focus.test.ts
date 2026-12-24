import { describe, it, expect, afterEach, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, nextTick, onBeforeUnmount, ref } from 'vue'
import MagicDrawerProvider from '../src/components/MagicDrawerProvider.vue'
import MagicDrawerTrigger from '../src/components/MagicDrawerTrigger.vue'
import MagicDrawerTeleport from '../src/components/MagicDrawerTeleport.vue'
import MagicDrawerBackdrop from '../src/components/MagicDrawerBackdrop.vue'
import MagicDrawerContent from '../src/components/MagicDrawerContent.vue'
import { useMagicDrawer } from '../src/composables/useMagicDrawer'
import { useMagicEmitter } from '../../MagicEmitter/src/composables/useMagicEmitter'
import { mountWithApp } from '../../tests/utils'
import { DrawerId, TestId } from './enums'

import type { Component } from 'vue'

function createDrawer(id: DrawerId, options: Record<string, unknown> = {}) {
  return defineComponent({
    components: {
      MagicDrawerProvider,
      MagicDrawerTrigger,
      MagicDrawerTeleport,
      MagicDrawerBackdrop,
      MagicDrawerContent,
    },
    setup() {
      const { isActive, close } = useMagicDrawer(id)
      return { isActive, close }
    },
    template: `
      <MagicDrawerProvider id="${id}" :options="options">
        <span data-test-id="${TestId.IsActive}">{{ isActive }}</span>
        <MagicDrawerTrigger>
          <button data-test-id="${TestId.Trigger}">Open</button>
        </MagicDrawerTrigger>
        <button data-test-id="${TestId.Outside}">Outside</button>
        <MagicDrawerTeleport>
          <MagicDrawerBackdrop />
          <MagicDrawerContent>
            <div style="width: 300px; height: 200px;">
              <button data-test-id="${TestId.First}">First</button>
              <button data-test-id="${TestId.CloseBtn}" @click="close">Close</button>
              <button data-test-id="${TestId.Last}">Last</button>
            </div>
          </MagicDrawerContent>
        </MagicDrawerTeleport>
      </MagicDrawerProvider>
    `,
    data() {
      return { options }
    },
  })
}

function createEmptyDrawer(id: DrawerId) {
  return defineComponent({
    components: {
      MagicDrawerProvider,
      MagicDrawerTrigger,
      MagicDrawerTeleport,
      MagicDrawerBackdrop,
      MagicDrawerContent,
    },
    template: `
      <MagicDrawerProvider id="${id}">
        <MagicDrawerTrigger>
          <button data-test-id="${TestId.Trigger}">Open</button>
        </MagicDrawerTrigger>
        <button data-test-id="${TestId.Outside}">Outside</button>
        <MagicDrawerTeleport>
          <MagicDrawerBackdrop />
          <MagicDrawerContent>
            <div style="width: 300px; height: 200px;">Content</div>
          </MagicDrawerContent>
        </MagicDrawerTeleport>
      </MagicDrawerProvider>
    `,
  })
}

function createUnmountingDrawer(id: DrawerId) {
  const Drawer = createDrawer(id)

  return defineComponent({
    components: { Drawer },
    setup() {
      const isMounted = ref(true)
      const emitter = useMagicEmitter()

      function unmount(payload: unknown) {
        if (payload === id) {
          isMounted.value = false
        }
      }

      emitter.on('afterEnter', unmount)
      onBeforeUnmount(() => emitter.off('afterEnter', unmount))

      return { isMounted }
    },
    template: `
      <div>
        <Drawer v-if="isMounted" />
        <button data-test-id="${TestId.PageFirst}">First on page</button>
        <button data-test-id="${TestId.PageLast}">Last on page</button>
      </div>
    `,
  })
}

let unmount: (() => void) | undefined

async function open(component: Component) {
  unmount = mountWithApp(component).unmount
  await page.getByTestId(TestId.Trigger).click()
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 600))
}

describe('MagicDrawer - Focus', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
  })

  describe('trap', () => {
    it('Tab cycles through the drawer without leaving it', async () => {
      await open(createDrawer(DrawerId.FocusTab))

      for (const id of [
        TestId.First,
        TestId.CloseBtn,
        TestId.Last,
        TestId.First,
      ]) {
        await userEvent.keyboard('{Tab}')
        await expect.element(page.getByTestId(id)).toHaveFocus()
      }

      await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
      await expect.element(page.getByTestId(TestId.Last)).toHaveFocus()
    })

    it('Escape keeps the trap when it does not close the drawer', async () => {
      await open(
        createDrawer(DrawerId.FocusEscape, { keyListener: { close: false } })
      )

      await userEvent.keyboard('{Escape}')
      await userEvent.keyboard('{Tab}')
      await expect.element(page.getByTestId(TestId.First)).toHaveFocus()
    })

    it('drawer without focusable content takes the focus itself', async () => {
      const onRejection = vi.fn()
      window.addEventListener('unhandledrejection', onRejection)

      try {
        await open(createEmptyDrawer(DrawerId.FocusEmpty))
        await userEvent.keyboard('{Tab}')

        expect(document.activeElement).toBe(
          document.querySelector('.magic-drawer-content')
        )
        expect(onRejection).not.toHaveBeenCalled()
      } finally {
        window.removeEventListener('unhandledrejection', onRejection)
      }
    })

    it('unmounting right after entering leaves no trap behind', async () => {
      await open(createUnmountingDrawer(DrawerId.FocusUnmount))
      expect(document.querySelector('.magic-drawer-content')).toBeNull()

      await page.getByTestId(TestId.PageFirst).click()
      await userEvent.keyboard('{Tab}')
      await expect.element(page.getByTestId(TestId.PageLast)).toHaveFocus()
    })
  })

  describe('focusTrap', () => {
    it('default options leave the focus where it is on open', async () => {
      await open(createDrawer(DrawerId.FocusDefault))
      await expect.element(page.getByTestId(TestId.Trigger)).toHaveFocus()
    })

    it('focusTrap: false lets Tab leave the drawer', async () => {
      await open(createDrawer(DrawerId.FocusDisabled, { focusTrap: false }))

      await userEvent.keyboard('{Tab}')
      await expect.element(page.getByTestId(TestId.Outside)).toHaveFocus()
    })

    it('focusTrap: true focuses the first element and returns to the trigger', async () => {
      await open(createDrawer(DrawerId.FocusTrue, { focusTrap: true }))
      await expect.element(page.getByTestId(TestId.First)).toHaveFocus()

      await userEvent.keyboard('{Escape}')
      await expect.element(page.getByTestId(TestId.Trigger)).toHaveFocus()
    })
  })

  describe('focusTrap.initialFocus', () => {
    it('focuses the given element on open', async () => {
      await open(
        createDrawer(DrawerId.FocusInitial, {
          focusTrap: { initialFocus: `[data-test-id="${TestId.Last}"]` },
        })
      )
      await expect.element(page.getByTestId(TestId.Last)).toHaveFocus()
    })
  })

  describe('focusTrap.setReturnFocus', () => {
    it('focuses the given element after closing', async () => {
      await open(
        createDrawer(DrawerId.FocusReturn, {
          focusTrap: { setReturnFocus: `[data-test-id="${TestId.Outside}"]` },
        })
      )

      await page.getByTestId(TestId.CloseBtn).click()
      await expect.element(page.getByTestId(TestId.Outside)).toHaveFocus()
    })
  })
})

import { describe, it, expect, afterEach, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, nextTick, onBeforeUnmount, ref } from 'vue'
import MagicModalProvider from '../src/components/MagicModalProvider.vue'
import MagicModalTrigger from '../src/components/MagicModalTrigger.vue'
import MagicModalTeleport from '../src/components/MagicModalTeleport.vue'
import MagicModalBackdrop from '../src/components/MagicModalBackdrop.vue'
import MagicModalContent from '../src/components/MagicModalContent.vue'
import { useMagicModal } from '../src/composables/useMagicModal'
import { useMagicEmitter } from '../../MagicEmitter/src/composables/useMagicEmitter'
import { mountWithApp } from '../../tests/utils'
import { ModalId, TestId } from './enums'

import type { Component } from 'vue'

function createModal(id: ModalId, options: Record<string, unknown> = {}) {
  return defineComponent({
    components: {
      MagicModalProvider,
      MagicModalTrigger,
      MagicModalTeleport,
      MagicModalBackdrop,
      MagicModalContent,
    },
    setup() {
      const { isActive, close } = useMagicModal(id)
      return { isActive, close }
    },
    template: `
      <MagicModalProvider id="${id}" :options="options">
        <span data-test-id="${TestId.IsActive}">{{ isActive }}</span>
        <MagicModalTrigger>
          <button data-test-id="${TestId.Trigger}">Open</button>
        </MagicModalTrigger>
        <button data-test-id="${TestId.Outside}">Outside</button>
        <MagicModalTeleport>
          <MagicModalBackdrop />
          <MagicModalContent>
            <div style="width: 300px; height: 200px;">
              <button data-test-id="${TestId.First}">First</button>
              <button data-test-id="${TestId.CloseBtn}" @click="close">Close</button>
              <button data-test-id="${TestId.Last}">Last</button>
            </div>
          </MagicModalContent>
        </MagicModalTeleport>
      </MagicModalProvider>
    `,
    data() {
      return { options }
    },
  })
}

function createEmptyModal(id: ModalId) {
  return defineComponent({
    components: {
      MagicModalProvider,
      MagicModalTrigger,
      MagicModalTeleport,
      MagicModalBackdrop,
      MagicModalContent,
    },
    template: `
      <MagicModalProvider id="${id}">
        <MagicModalTrigger>
          <button data-test-id="${TestId.Trigger}">Open</button>
        </MagicModalTrigger>
        <button data-test-id="${TestId.Outside}">Outside</button>
        <MagicModalTeleport>
          <MagicModalBackdrop />
          <MagicModalContent>
            <div style="width: 300px; height: 200px;">Content</div>
          </MagicModalContent>
        </MagicModalTeleport>
      </MagicModalProvider>
    `,
  })
}

function createUnmountingModal(id: ModalId) {
  const Modal = createModal(id)

  return defineComponent({
    components: { Modal },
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
        <Modal v-if="isMounted" />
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
  await new Promise((r) => setTimeout(r, 350))
}

describe('MagicModal - Focus', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
  })

  describe('trap', () => {
    it('Tab cycles through the modal without leaving it', async () => {
      await open(createModal(ModalId.FocusTab))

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

    it('Escape keeps the trap when it does not close the modal', async () => {
      await open(
        createModal(ModalId.FocusEscape, { keyListener: { close: false } })
      )

      await userEvent.keyboard('{Escape}')
      await userEvent.keyboard('{Tab}')
      await expect.element(page.getByTestId(TestId.First)).toHaveFocus()
    })

    it('modal without focusable content takes the focus itself', async () => {
      const onRejection = vi.fn()
      window.addEventListener('unhandledrejection', onRejection)

      try {
        await open(createEmptyModal(ModalId.FocusEmpty))
        await userEvent.keyboard('{Tab}')

        expect(document.activeElement).toBe(
          document.querySelector('.magic-modal-content__inner')
        )
        expect(onRejection).not.toHaveBeenCalled()
      } finally {
        window.removeEventListener('unhandledrejection', onRejection)
      }
    })

    it('unmounting right after entering leaves no trap behind', async () => {
      await open(createUnmountingModal(ModalId.FocusUnmount))
      expect(document.querySelector('.magic-modal-content')).toBeNull()

      await page.getByTestId(TestId.PageFirst).click()
      await userEvent.keyboard('{Tab}')
      await expect.element(page.getByTestId(TestId.PageLast)).toHaveFocus()
    })
  })

  describe('focusTrap', () => {
    it('default options leave the focus where it is on open', async () => {
      await open(createModal(ModalId.FocusDefault))
      await expect.element(page.getByTestId(TestId.Trigger)).toHaveFocus()
    })

    it('focusTrap: false lets Tab leave the modal', async () => {
      await open(createModal(ModalId.FocusDisabled, { focusTrap: false }))

      await userEvent.keyboard('{Tab}')
      await expect.element(page.getByTestId(TestId.Outside)).toHaveFocus()
    })

    it('focusTrap: true focuses the first element and returns to the trigger', async () => {
      await open(createModal(ModalId.FocusTrue, { focusTrap: true }))
      await expect.element(page.getByTestId(TestId.First)).toHaveFocus()

      await userEvent.keyboard('{Escape}')
      await expect.element(page.getByTestId(TestId.Trigger)).toHaveFocus()
    })
  })

  describe('focusTrap.initialFocus', () => {
    it('focuses the given element on open', async () => {
      await open(
        createModal(ModalId.FocusInitial, {
          focusTrap: { initialFocus: `[data-test-id="${TestId.Last}"]` },
        })
      )
      await expect.element(page.getByTestId(TestId.Last)).toHaveFocus()
    })
  })

  describe('focusTrap.setReturnFocus', () => {
    it('focuses the given element after closing', async () => {
      await open(
        createModal(ModalId.FocusReturn, {
          focusTrap: { setReturnFocus: `[data-test-id="${TestId.Outside}"]` },
        })
      )

      await page.getByTestId(TestId.CloseBtn).click()
      await expect.element(page.getByTestId(TestId.Outside)).toHaveFocus()
    })
  })
})

import { describe, it, expect } from 'vitest'
import { render } from 'vitest-browser-vue'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, nextTick } from 'vue'
import MagicCommandProvider from '../src/components/MagicCommandProvider.vue'
import MagicCommandModal from '../src/components/MagicCommandModal.vue'
import MagicCommandRenderer from '../src/components/MagicCommandRenderer.vue'
import MagicCommandView from '../src/components/MagicCommandView.vue'
import MagicCommandContent from '../src/components/MagicCommandContent.vue'
import MagicCommandItem from '../src/components/MagicCommandItem.vue'
import MagicModalProvider from '../../MagicModal/src/components/MagicModalProvider.vue'
import MagicModalTeleport from '../../MagicModal/src/components/MagicModalTeleport.vue'
import MagicModalBackdrop from '../../MagicModal/src/components/MagicModalBackdrop.vue'
import MagicModalContent from '../../MagicModal/src/components/MagicModalContent.vue'
import { useMagicCommand } from '../src/composables/useMagicCommand'
import { CommandId, ViewId, ItemId, TestId } from './enums'

// Globals
const gc = {
  global: {
    components: {
      MagicCommandProvider,
      MagicCommandModal,
      MagicCommandRenderer,
      MagicCommandView,
      MagicCommandContent,
      MagicCommandItem,
      MagicModalProvider,
      MagicModalTeleport,
      MagicModalBackdrop,
      MagicModalContent,
    },
    // The trap activates in a transition hook, which the default stub never calls
    stubs: { transition: false },
  },
}

function createCommand(commandId: CommandId) {
  return defineComponent({
    setup() {
      const { open } = useMagicCommand(commandId)
      return { open }
    },
    template: `
      <div>
        <button data-test-id="${TestId.Open}" @click="open()">Open</button>
        <button>Outside</button>
        <MagicCommandProvider id="${commandId}">
          <MagicCommandModal>
            <div style="width: 300px; height: 200px;">
              <MagicCommandRenderer />
            </div>
          </MagicCommandModal>
          <MagicCommandView id="${ViewId.V0}" :initial="true">
            <MagicCommandContent>
              <MagicCommandItem id="${ItemId.First}">
                <button data-test-id="${TestId.FocusFirst}">First</button>
              </MagicCommandItem>
              <MagicCommandItem id="${ItemId.Second}">
                <button data-test-id="${TestId.FocusLast}">Last</button>
              </MagicCommandItem>
            </MagicCommandContent>
          </MagicCommandView>
        </MagicCommandProvider>
      </div>
    `,
  })
}

async function open(screen: ReturnType<typeof render>) {
  await screen.getByTestId(TestId.Open).click()
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 350))
}

describe('MagicCommand - Focus', () => {
  describe('modal', () => {
    it('Tab cycles through the command without leaving it', async () => {
      const screen = render(createCommand(CommandId.ModalFocus), gc)
      await open(screen)

      for (const id of [
        TestId.FocusFirst,
        TestId.FocusLast,
        TestId.FocusFirst,
      ]) {
        await userEvent.keyboard('{Tab}')
        await expect.element(page.getByTestId(id)).toHaveFocus()
      }
    })
  })
})

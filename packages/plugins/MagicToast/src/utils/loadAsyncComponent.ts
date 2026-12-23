interface AsyncComponent {
  __asyncLoader: () => Promise<unknown>
  __asyncResolved?: unknown
}

function isAsyncComponent(component: object): component is AsyncComponent {
  return '__asyncLoader' in component
}

/**
 * Loads a component created with `defineAsyncComponent`. Returns `undefined`
 * when there is nothing to wait for.
 */
export function loadAsyncComponent(component: object) {
  if (!isAsyncComponent(component) || component.__asyncResolved) {
    return undefined
  }

  // Vue handles the error itself once it renders the component
  return component.__asyncLoader().catch(() => undefined)
}

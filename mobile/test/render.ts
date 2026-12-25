import { act, type ReactElement } from 'react';

/** Runs hooks and effects of components that draw nothing (native parts are mocked), so no DOM library is needed. */
const node = (extra = {}): any => ({
  nodeType: 1,
  tagName: 'DIV',
  namespaceURI: 'http://www.w3.org/1999/xhtml',
  addEventListener() {},
  removeEventListener() {},
  setAttribute() {},
  style: {},
  textContent: '',
  ...extra,
});

export async function mount(element: ReactElement): Promise<() => Promise<void>> {
  const g = globalThis as any;
  const document = node({ nodeType: 9, activeElement: null, defaultView: g });
  document.documentElement = node({ ownerDocument: document });
  document.createElement = () => node({ ownerDocument: document });
  g.window ??= g;
  g.document ??= document;
  g.HTMLIFrameElement ??= class {};
  g.IS_REACT_ACT_ENVIRONMENT = true;
  // @ts-expect-error react-dom has no types here and only this test helper uses it
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(node({ ownerDocument: g.document }));
  await act(async () => root.render(element));
  return () => act(async () => root.unmount());
}

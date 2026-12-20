// Fail immediately if a required control is absent or has changed element type.
export function byId(id: string): HTMLElement;
export function byId<T extends Element>(id: string, type: { new (): T }): T;
export function byId(id: string, type: { new (): Element } = HTMLElement): Element {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error('Élément absent ou incompatible · #' + id);
  return element;
}

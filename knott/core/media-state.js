// Progressive enhancement for content images. No image is hidden while loading.
const selector = 'img[loading="lazy"],img.knot-image,img[data-knott-field],img[data-knott-image],.knot-field img';
const attribute = 'data-knott-image-state';
const mounted = new WeakMap();
export function imageState(image) {
  if (!image.getAttribute('src') && !image.getAttribute('srcset') && !image.currentSrc) return 'missing';
  if (!image.complete) return 'pending';
  return image.naturalWidth > 0 ? 'loaded' : 'error';
}
export function mountImageStates(root = globalThis.document, { Observer = globalThis.MutationObserver } = {}) {
  if (!root?.querySelectorAll || !root.addEventListener) return () => {};
  if (mounted.has(root)) return mounted.get(root);
  const eligible = image => image?.matches?.(selector) && image.getAttribute('data-knott-image') !== 'off';
  const update = image => {
    if (!eligible(image)) { image?.removeAttribute?.(attribute); return; }
    const state = imageState(image);
    if (image.getAttribute(attribute) !== state) image.setAttribute(attribute, state);
  };
  const scan = node => {
    if (node?.matches?.('img')) update(node);
    for (const image of node?.querySelectorAll?.(selector) || []) update(image);
  };
  const event = e => { if (e.target?.matches?.('img')) update(e.target); };
  root.addEventListener('load', event, true);
  root.addEventListener('error', event, true);
  const observer = Observer ? new Observer(records => {
    for (const record of records) {
      if (record.type === 'attributes') update(record.target);
      else for (const node of record.addedNodes || []) scan(node);
    }
  }) : null;
  observer?.observe(root, {subtree:true, childList:true, attributes:true, attributeFilter:['src','srcset','loading','data-knott-image']});
  scan(root);
  const dispose = () => { observer?.disconnect(); root.removeEventListener('load',event,true); root.removeEventListener('error',event,true); mounted.delete(root); };
  mounted.set(root, dispose);
  return dispose;
}
if (typeof document !== 'undefined') mountImageStates(document);

/**
 * Lazy-loads html-to-image only when a user clicks "Download receipt".
 * Keeps the main storefront bundle smaller.
 */
export async function exportReceiptElementToPng(
  element: HTMLElement,
  fileName: string,
): Promise<void> {
  const { toPng } = await import('html-to-image')
  const dataUrl = await toPng(element, {
    pixelRatio: 2,
    cacheBust: true,
    backgroundColor: '#FBF3E0',
  })
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
}

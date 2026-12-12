/** HEIC/HEIF are the same family; browsers other than Safari cannot render them in <img>. */
const HEIF_FAMILY = ["image/heic", "image/heif"] as const;
const BROWSER_IMAGES = ["image/jpeg", "image/png"] as const;

export function isHeifFamily(mime: string): boolean {
  return (HEIF_FAMILY as readonly string[]).includes(mime);
}

/** True when the original can be shown inline with <img>; everything else is offered as a link. */
export function isInlineImage(mime: string): boolean {
  return (BROWSER_IMAGES as readonly string[]).includes(mime);
}

/** Import image: the file picker, the picture's size in pixels as the browser reads it, and the core's `image_add`. */
import type { CoreClient, MeshData } from "./client.ts";
import { toBase64 } from "./filesave.ts";

export const IMAGE_ACCEPT = ".png,.jpg,.jpeg,.webp,.gif,.bmp";

async function pixelSize(file: File): Promise<[number, number]> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  } catch {
    throw new Error("The browser cannot read that file as a picture");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Ask the core to add the picked file as an image on the plane `placement` describes (`{plane, offset}` or `{face}`, as for a datum plane). */
export async function addImage(core: CoreClient, file: File, placement: Record<string, unknown>): Promise<MeshData> {
  const px = await pixelSize(file);
  const data = toBase64(new Uint8Array(await file.arrayBuffer()));
  const name = file.name.replace(/\.[^.]*$/, "");
  return core.request<MeshData>("image_add", { data, px, name, ...placement });
}

/** Open the file picker on a hidden input; resolves with the chosen file, or null when the picker is closed without one. */
export function chooseImage(input: HTMLInputElement): Promise<File | null> {
  return new Promise((resolve) => {
    input.value = "";
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}

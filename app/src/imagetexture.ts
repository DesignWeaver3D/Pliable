/** Turns the bytes of an imported picture (base64 from the core's `image_data`) into a texture; a photo larger than the page keeps is drawn from a reduced copy. */
import * as THREE from "three";
import { textureSize } from "./imagemath.ts";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp" };

export async function loadTexture(data: string, ext: string): Promise<THREE.Texture> {
  const image = new Image();
  image.src = `data:${MIME[ext] ?? "image/png"};base64,${data}`;
  await image.decode();
  const [w, h] = textureSize([image.naturalWidth, image.naturalHeight]);
  let source: CanvasImageSource = image;
  if (w !== image.naturalWidth || h !== image.naturalHeight) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(image, 0, 0, w, h);
    source = canvas;
  }
  const texture = new THREE.Texture(source as HTMLImageElement);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

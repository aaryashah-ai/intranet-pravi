const LARGE = 2.5 * 1024 * 1024;
const LONGEST_SIDE = 2400;

/** Phone photos are often larger than a document may be. Makes them smaller here; everything else stays as it is. */
export async function shrink(file: File): Promise<File> {
  if (file.size <= LARGE || !/^image\/(jpeg|png)$/.test(file.type)) return file;
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file; // the server says what is wrong with it
  }
}

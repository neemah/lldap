/** Reads a picture as base64, after checking that it's really a JPEG: LDAP has no other format. */
export async function readJpeg(file: File): Promise<string> {
  const start = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  const isJpeg = start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
  if (!isJpeg) throw new Error("Choose a JPEG picture");
  try {
    (await createImageBitmap(file)).close();
  } catch {
    throw new Error("This picture is damaged");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

export async function hashFileContent(file: Blob): Promise<string> {
  const { keccak256 } = await import("ethers");
  return keccak256(new Uint8Array(await file.arrayBuffer()));
}

export async function hashJson(value: unknown): Promise<string> {
  const { keccak256, toUtf8Bytes } = await import("ethers");
  return keccak256(toUtf8Bytes(JSON.stringify(value)));
}

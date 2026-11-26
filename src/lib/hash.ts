const HEX = "0123456789abcdef";

export function pseudoHex(length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += HEX[Math.floor(Math.random() * 16)];
  return out;
}

export function pseudoHash(): string {
  return `0x${pseudoHex(64)}`;
}

export function pseudoIpfsHash(): string {
  return `bafybeig${pseudoHex(52)}`;
}

// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, keccak256, sha256, toBytes, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import { ENCODING, LOCATOR_KIND, chainManifestId, contentStoreAbiForTests, fetchFile, splitChunks, type ChainManifest } from "./helpers/exports.js";
import { instance } from "./helpers/instance.js";
import { mockChain } from "./helpers/mockChain.js";

describe("a file stored as base64 text", () => {
  for (const size of [3_000_000, 5_000_000]) {
    for (const source of ["onchain", "arweave"]) {
      it(`of ${size} bytes is returned from ${source}`, async () => {
        const media = new Uint8Array(size).fill(7);
        const stored = toBytes(Buffer.from(media).toString("base64"));
        const chunks = splitChunks(stored);
        const manifest: ChainManifest = {
          chunkHashes: chunks.map((chunk) => keccak256(chunk)),
          length: BigInt(stored.length),
          encoding: ENCODING.BASE64,
          mimeType: "image/png",
          sha256: sha256(media),
          digestKind: 0,
        };
        const client = mockChain({
          chainId: instance.chainId,
          contracts: {
            [instance.addresses.contentStore]: {
              abi: contentStoreAbiForTests,
              functions: {
                fileInfo: () => ({ ...manifest, sha256Hash: manifest.sha256, chunkCount: BigInt(chunks.length) }),
                chunkHash: (_id: Hex, index: bigint) => manifest.chunkHashes[Number(index)],
                isComplete: () => source === "onchain",
                readChunk: (_id: Hex, index: bigint) => bytesToHex(chunks[Number(index)] ?? new Uint8Array()),
              },
            },
          },
        });
        // The gateway serves the stored form.
        const file = await fetchFile(client, instance, chainManifestId(manifest), {
          locators: [{ kind: LOCATOR_KIND.ARWEAVE, uri: `ar://${"a".repeat(43)}` }],
          fetch: () => Promise.resolve(new Response(stored as BodyInit)),
        });
        expect(file.source).toBe(source);
        expect(sha256(file.bytes)).toBe(manifest.sha256);
      }, 60_000);
    }
  }
});

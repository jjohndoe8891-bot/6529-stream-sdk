// SPDX-License-Identifier: Apache-2.0
import { zeroAddress, type Hex } from "viem";
import { describe, expect, it } from "vitest";

import { mediaHash, openRecord, type StreamClients } from "./helpers/exports.js";
import { instance } from "./helpers/instance.js";
import { minedRpc } from "./helpers/mined.js";
import { mockChain } from "./helpers/mockChain.js";
import { chainOnlyWallet } from "./helpers/wallet.js";
import { mockWork } from "./helpers/work.js";
import { streamWorkFacts6529Abi } from "../src/generated/abis/StreamWorkFacts6529.js";

const hash = (byte: string): Hex => `0x${byte.repeat(32)}`;
const OPENED = hash("01");
const COMPLETED = hash("02");

/** A record whose files are all stored. The user approves every transaction, or declines `markOnChainComplete`. */
function publish(options: { opened: boolean; declines: boolean }) {
  const state = { opened: options.opened, onChainComplete: false };
  const facts = instance.addresses.workFacts;
  const work = mockWork().item;
  const media = [{ fileId: work.contentHash, sha256Hash: work.contentHash, role: 0 }];
  const item = { ...work, mediaHash: mediaHash(instance.protocol, media) };
  const clients: StreamClients = {
    public: mockChain({
      chainId: instance.chainId,
      pollingInterval: 20,
      contracts: {
        [facts]: {
          abi: streamWorkFacts6529Abi,
          functions: {
            factsOf: () => ({
              recordFileId: hash("31"),
              licenseTextFileId: hash("32"),
              renderer: zeroAddress,
              opened: state.opened,
              finalized: false,
              onChainComplete: state.onChainComplete,
              licenseLocked: false,
              repinLocked: false,
              rendererCodeHash: hash("00"),
              licenseId: "CC0-1.0",
              media: [],
            }),
            open: () => undefined,
            markOnChainComplete: () => undefined,
          },
        },
      },
      rpc: minedRpc({ to: facts }),
    }),
    wallet: chainOnlyWallet(instance.chainId),
    sendTransaction: (request) => {
      if (request.functionName === "open") {
        state.opened = true;
        return Promise.resolve(OPENED);
      }
      if (options.declines) return Promise.reject(Object.assign(new Error("User rejected the request."), { code: 4001 }));
      state.onChainComplete = true;
      return Promise.resolve(COMPLETED);
    },
  };
  return openRecord(clients, instance, { tokenId: 1n, item, media });
}

describe("openRecord, two transactions", () => {
  it("returns both hashes when the user approves both", async () => {
    expect(await publish({ opened: false, declines: false })).toMatchObject({ opened: { hash: OPENED }, completed: { hash: COMPLETED }, onChainComplete: true });
  });

  it("throws the refusal itself when nothing was mined before it", async () => {
    await expect(publish({ opened: true, declines: true })).rejects.toMatchObject({ code: 4001 });
  });

  it("keeps the hash of the mined open when the user declines markOnChainComplete", async () => {
    await expect(publish({ opened: false, declines: true })).rejects.toMatchObject({
      code: "ACTION_INCOMPLETE",
      action: "openRecord",
      transactions: [OPENED],
      failedStep: "markOnChainComplete",
    });
  });
});

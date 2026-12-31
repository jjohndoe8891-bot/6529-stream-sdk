// SPDX-License-Identifier: Apache-2.0
import { createWalletClient, custom, publicActions, type Address } from "viem";
import { describe, expect, it } from "vitest";

import { bidEdition, describeError, placeBid, raiseEditionBid, releaseFromVault, settleSale, type StreamClients } from "./helpers/exports.js";
import { instance } from "./helpers/instance.js";
import { testAccount } from "./helpers/wallet.js";

/** One client as `public` and `wallet`, on mainnet: no contract at the instance's addresses, so every call answers "0x". */
function onMainnet(): StreamClients {
  const client = createWalletClient({
    account: testAccount.address,
    transport: custom({
      request: ({ method }: { method: string }) => {
        if (method === "eth_chainId") return Promise.resolve("0x1");
        if (method === "eth_call") return Promise.resolve("0x");
        return Promise.reject(new Error(`asked ${method}`));
      },
    }),
  }).extend(publicActions);
  return { public: client, wallet: client };
}

const auction: Address = instance.addresses.editionAuction;
const actions: Record<string, (clients: StreamClients) => Promise<unknown>> = {
  settleSale: (clients) => settleSale(clients, instance, { tokenId: 1n }),
  placeBid: (clients) => placeBid(clients, instance, { tokenId: 1n, amount: 1n }),
  bidEdition: (clients) => bidEdition(clients, instance, { auction, saleId: 1n, step: 0, quantity: 1 }),
  raiseEditionBid: (clients) => raiseEditionBid(clients, instance, { auction, saleId: 1n, bidId: 1n, newStep: 1 }),
  "releaseFromVault for an artist payee": (clients) =>
    releaseFromVault(clients, instance, { payees: [{ artistId: 1n, account: "0x0000000000000000000000000000000000000000", share: 100_000 }], index: 0 }),
};

describe("one client for reading and signing, switched to another chain", () => {
  for (const [name, act] of Object.entries(actions)) {
    it(`${name} answers WRONG_CHAIN`, async () => {
      const error: unknown = await act(onMainnet()).then(
        () => null,
        (caught: unknown) => caught
      );
      expect(`${describeError(error).code}: ${String(error).split("\n")[0]}`).toMatch(/^WRONG_CHAIN: /);
    });
  }
});
